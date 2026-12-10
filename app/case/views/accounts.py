import logging
from typing import Optional

from django.conf import settings
from django.db.models import Case, Count, F, Max, Q, QuerySet, Value, When
from django.db.models.functions import Concat
from django.http import Http404
from django.urls import reverse
from rest_framework.decorators import action, api_view
from rest_framework.mixins import ListModelMixin, RetrieveModelMixin, UpdateModelMixin
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from accounts.models import CASE_GROUPS_BY_PRIVILEGE, CaseGroups, User
from case.serializers import (
    AccountSearchSerializer,
    AccountSortSerializer,
    IssueSerializer,
    PotentialUserSerializer,
    UserCapacitySerializer,
    UserCreateSerializer,
    UserSerializer,
)
from case.utils.pagination import ClerkPaginator
from case.utils.react import render_react_page
from case.views.auth import (
    AdminOrBetterPermission,
    CoordinatorOrBetterPermission,
    admin_or_better_required,
    coordinator_or_better_required,
)
from core.models.issue import CaseTopic
from google.service import list_directory_users
from microsoft.service import get_user_permissions
from microsoft.tasks import (
    reset_ms_access,
)

logger = logging.getLogger(__name__)

# Accounts in this Google Workspace OU aren't individual people, so they
# shouldn't be invited.
DELEGATED_MAILBOX_OU = "/Delegated mailboxes"


@api_view(["GET"])
@coordinator_or_better_required
def account_list_page_view(request):
    context = {
        "create_url": reverse("account-create"),
        "group_values": CaseGroups.values,
    }
    return render_react_page(request, "Accounts", "accounts-list", context)


@api_view(["GET"])
@coordinator_or_better_required
def account_detail_page_view(request, pk):
    try:
        user = User.objects.get(pk=pk)
    except User.DoesNotExist:
        raise Http404()

    name = user.get_full_name()
    context = {
        "account_id": pk,
    }
    return render_react_page(request, f"User {name}", "account-detail", context)


@api_view(["GET"])
@admin_or_better_required
def account_create_page_view(request):
    context = {
        "accounts_url": reverse("account-list"),
        # Least privileged first: most invites are for paralegals.
        "group_values": list(reversed(CASE_GROUPS_BY_PRIVILEGE)),
        "workspace_domain": settings.GOOGLE_WORKSPACE_DOMAIN,
    }
    return render_react_page(request, "Invite users", "account-create", context)


class AccountPaginator(ClerkPaginator):
    page_size = 20


class AccountApiViewset(
    GenericViewSet, UpdateModelMixin, ListModelMixin, RetrieveModelMixin
):
    serializer_class = UserSerializer
    permission_classes = [CoordinatorOrBetterPermission]
    pagination_class = AccountPaginator

    def get_permissions(self):
        if self.action in ["create"]:
            return [AdminOrBetterPermission()]
        return super().get_permissions()

    def get_queryset(self):
        queryset = User.objects.prefetch_related("groups").all()

        if self.action == "list":
            queryset = self.sort_queryset(queryset)
            queryset = self.search_queryset(queryset)

        return queryset

    def sort_queryset(self, queryset: QuerySet[User]) -> QuerySet[User]:
        serializer = AccountSortSerializer(data=self.request.query_params, partial=True)
        serializer.is_valid(raise_exception=True)
        sort = serializer.validated_data.get("sort", ["-date_joined"])
        return queryset.order_by(*sort)

    def search_queryset(self, queryset: QuerySet[User]) -> QuerySet[User]:
        """
        Filter queryset by search terms in query params
        """
        search_query_serializer = AccountSearchSerializer(
            data=self.request.query_params, partial=True
        )
        search_query_serializer.is_valid(raise_exception=True)
        search_query = search_query_serializer.validated_data

        for key, value in search_query.items():
            if value is not None:
                if key == "name":
                    queryset = queryset.annotate(
                        full_name=Concat("first_name", Value(" "), "last_name")
                    ).filter(full_name__icontains=value)
                elif key == "group":
                    queryset = queryset.filter(groups__name=value)
                else:
                    # Apply basic field filtering
                    queryset = queryset.filter(**{key: value})

        return queryset

    def create(self, request, *args, **kwargs):
        """Create a new user account and set up their Microsoft access asynchronously."""
        serializer = UserCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=201)

    @action(
        detail=True,
        methods=["GET"],
        url_path="perms",
        url_name="perms",
    )
    def get_account_detail_permissions(self, request, pk):
        try:
            user = User.objects.prefetch_related("groups").get(pk=pk)
        except User.DoesNotExist:
            raise Http404()

        perms_data = _load_ms_permissions(user)
        return Response(perms_data)

    @action(
        detail=True,
        methods=["POST"],
        url_path="perms-resync",
        url_name="perms-resync",
    )
    def account_detail_perms_resync_view(self, request, pk):
        try:
            user = User.objects.prefetch_related("groups").get(pk=pk)
        except User.DoesNotExist:
            raise Http404()

        reset_ms_access(user)
        perms_data = _load_ms_permissions(user)

        # TODO: remove user data from response.
        return Response(
            {"account": UserSerializer(user).data, "permissions": perms_data}
        )

    @action(
        detail=False,
        methods=["GET"],
        url_path="potential",
        url_name="potential",
        permission_classes=[AdminOrBetterPermission],
    )
    def account_list_potential_users(self, request):
        # Exclude users that are already in the system.
        existing_emails = set(self.get_queryset().values_list("email", flat=True))
        potential_users = [
            user
            for user in list_directory_users(query="isSuspended=false")
            if not user.get("orgUnitPath", "").startswith(DELEGATED_MAILBOX_OU)
            and user["primaryEmail"].lower() not in existing_emails
        ]
        potential_users.sort(key=lambda u: u["primaryEmail"])

        serializer = PotentialUserSerializer(potential_users, many=True)
        return Response(serializer.data)

    @action(
        detail=False,
        methods=["GET"],
        url_path="capacity",
        url_name="capacity",
    )
    def account_capacity(self, request):
        # A lawyer's case capacity is all lawyer capacity, so lawyers who are
        # also in the Paralegal or Coordinator group are listed as lawyers only.
        users = User.objects.filter(is_active=True).prefetch_related("groups")
        paralegals = users.filter(
            groups__name__in=[CaseGroups.PARALEGAL, CaseGroups.COORDINATOR]
        ).exclude(groups__name=CaseGroups.LAWYER)
        lawyers = users.filter(groups__name=CaseGroups.LAWYER)
        paralegals = _calculate_user_capacity(paralegals, "issue")
        lawyers = _calculate_user_capacity(lawyers, "lawyer_issue")
        return Response(
            {
                "lawyers": UserCapacitySerializer(lawyers, many=True).data,
                "paralegals": UserCapacitySerializer(paralegals, many=True).data,
            }
        )


def _load_ms_permissions(user) -> Optional[dict]:
    try:
        perms = get_user_permissions(user)
    except Exception:
        logger.exception("Failed to load user account permissions from Microsoft")
        return

    return {
        "access_level": perms.access_level,
        "issues_with_access": IssueSerializer(perms.issues_with_access, many=True).data,
        "issues_without_access": IssueSerializer(
            perms.issues_without_access, many=True
        ).data,
    }


def _calculate_user_capacity(user_qs, issue_rel):
    user_qs = (
        user_qs.annotate(
            latest_issue_created_at=Max(f"{issue_rel}__created_at"),
            total_cases=Count(issue_rel, distinct=True),
            open_cases=Count(
                issue_rel, Q(**{f"{issue_rel}__is_open": True}), distinct=True
            ),
            open_repairs=Count(
                issue_rel,
                Q(
                    **{
                        f"{issue_rel}__is_open": True,
                        f"{issue_rel}__topic": CaseTopic.REPAIRS,
                    }
                ),
                distinct=True,
            ),
            open_bonds=Count(
                issue_rel,
                Q(
                    **{
                        f"{issue_rel}__is_open": True,
                        f"{issue_rel}__topic": CaseTopic.BONDS,
                    }
                ),
                distinct=True,
            ),
            open_eviction=Count(
                issue_rel,
                Q(
                    **{
                        f"{issue_rel}__is_open": True,
                    }
                )
                & Q(
                    Q(
                        **{
                            f"{issue_rel}__topic": CaseTopic.EVICTION_ARREARS,
                        }
                    )
                    | Q(
                        **{
                            f"{issue_rel}__topic": CaseTopic.EVICTION_RETALIATORY,
                        }
                    )
                ),
                distinct=True,
            ),
        )
        .annotate(
            capacity=Case(
                When(case_capacity=0, then=-1),
                default=100 * F("open_cases") / F("case_capacity"),
            )
        )
        .order_by("-capacity")
    )
    return user_qs
