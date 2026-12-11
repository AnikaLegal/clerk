from django.conf import settings
from django.contrib.auth.models import Group
from django.db import transaction
from django.urls import reverse
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.validators import UniqueValidator

from accounts.models import User
from case.middleware import annotate_group_access

from .fields import LocalDateField, SlugRelatedTextChoiceField


class PotentialUserSerializer(serializers.Serializer):
    email = serializers.CharField(source="primaryEmail")
    first_name = serializers.CharField(source="name.givenName")
    last_name = serializers.CharField(source="name.familyName")


class UserCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("first_name", "last_name", "email", "groups", "is_intern", "url")
        extra_kwargs = {
            "email": {
                # DRF's default leaves Django's message uncapitalised.
                "validators": [
                    UniqueValidator(
                        queryset=User.objects.all(),
                        message="User with this email address already exists.",
                    )
                ]
            }
        }

    groups = serializers.SlugRelatedField(
        many=True,
        read_only=False,
        slug_field="name",
        queryset=Group.objects.all(),
    )
    url = serializers.SerializerMethodField()

    def get_url(self, obj):
        return reverse("account-detail", args=(obj.pk,))

    def validate_email(self, value: str):
        domain = settings.GOOGLE_WORKSPACE_DOMAIN
        if not value.endswith(f"@{domain}"):
            raise ValidationError(f"Can only invite users with an {domain} email")
        return value

    @transaction.atomic
    def create(self, validated_data):
        validated_data["username"] = validated_data.get("email")
        return super().create(validated_data)


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = (
            "id",
            "first_name",
            "last_name",
            "email",
            "case_capacity",
            "is_intern",
            "is_active",
            "is_superuser",
            # Read only stuff
            "full_name",
            "created_at",
            "groups",
            "url",
            "is_admin_or_better",
            "is_coordinator_or_better",
            "is_lawyer_or_better",
            "is_paralegal_or_better",
            "is_admin",
            "is_coordinator",
            "is_lawyer",
            "is_paralegal",
            "is_ms_account_set_up",
            "ms_account_created_at",
        )
        read_only_fields = ("created_at", "url", "full_name", "is_superuser")

    groups = SlugRelatedTextChoiceField(
        many=True,
        read_only=False,
        slug_field="name",
        queryset=Group.objects.all(),
        required=False,
    )

    email = serializers.EmailField(required=False)
    url = serializers.SerializerMethodField()
    created_at = LocalDateField(source="date_joined")
    full_name = serializers.SerializerMethodField()
    is_admin_or_better = serializers.BooleanField(read_only=True)
    is_coordinator_or_better = serializers.BooleanField(read_only=True)
    is_lawyer_or_better = serializers.BooleanField(read_only=True)
    is_paralegal_or_better = serializers.BooleanField(read_only=True)
    is_admin = serializers.BooleanField(read_only=True)
    is_coordinator = serializers.BooleanField(read_only=True)
    is_lawyer = serializers.BooleanField(read_only=True)
    is_paralegal = serializers.BooleanField(read_only=True)
    is_ms_account_set_up = serializers.SerializerMethodField()
    ms_account_created_at = LocalDateField()

    def to_representation(self, instance):
        if instance:
            annotate_group_access(instance)

        return super().to_representation(instance)

    def update(self, instance, validated_data):
        # Only allow updating groups if the user is an admin.
        if "groups" in validated_data:
            if set(validated_data["groups"]) != set(instance.groups.all()):
                request = self.context.get("request")
                if not request or not request.user.is_admin_or_better:
                    raise PermissionDenied()

        return super().update(instance, validated_data)

    def get_is_ms_account_set_up(self, obj):
        fifteen_minutes_ago = timezone.now() - timezone.timedelta(minutes=15)
        is_set_up = obj.ms_account_created_at and (
            obj.ms_account_created_at < fifteen_minutes_ago
        )
        return bool(is_set_up)

    def get_full_name(self, obj):
        return obj.get_full_name().title()

    def get_url(self, obj):
        return reverse("account-detail", args=(obj.pk,))


class UserCapacitySerializer(UserSerializer):
    class Meta:
        model = User
        fields = (
            *UserSerializer.Meta.fields,
            "latest_issue_created_at",
            "total_cases",
            "open_cases",
            "open_repairs",
            "open_bonds",
            "open_eviction",
            "capacity",
        )

    latest_issue_created_at = LocalDateField()
    total_cases = serializers.IntegerField(read_only=True)
    open_cases = serializers.IntegerField(read_only=True)
    open_repairs = serializers.IntegerField(read_only=True)
    open_bonds = serializers.IntegerField(read_only=True)
    open_eviction = serializers.IntegerField(read_only=True)
    capacity = serializers.IntegerField(read_only=True)
