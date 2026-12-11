from unittest.mock import patch

import pytest
from rest_framework.reverse import reverse
from rest_framework.test import APIClient

from accounts.models import User
from core.factories import IssueFactory, UserFactory
from core.models.issue import CaseTopic
from microsoft.service import MicrosoftUserPermissions


@pytest.mark.django_db
def test_account_api_create(superuser_client):
    assert User.objects.count() == 1
    url = reverse("account-api-list")
    data = {
        "first_name": "Charlie",
        "last_name": "Brown",
        "email": "charlie.brown@anikalegal.org.au",
        "groups": ["Paralegal"],
    }
    response = superuser_client.post(url, data=data)
    assert response.status_code == 201, response.json()
    assert response.json()["email"] == "charlie.brown@anikalegal.org.au"
    assert User.objects.count() == 2  # superuser + new user
    user = User.objects.get(email="charlie.brown@anikalegal.org.au")
    assert list(user.groups.values_list("name", flat=True)) == ["Paralegal"]
    assert user.is_intern is False
    assert user.case_capacity == 0


@pytest.mark.django_db
def test_account_api_create__intern(superuser_client):
    url = reverse("account-api-list")
    data = {
        "first_name": "Charlie",
        "last_name": "Brown",
        "email": "charlie.brown@anikalegal.org.au",
        "groups": ["Paralegal"],
        "is_intern": True,
    }
    response = superuser_client.post(url, data=data)
    assert response.status_code == 201, response.json()
    assert response.json()["is_intern"] is True
    user = User.objects.get(email="charlie.brown@anikalegal.org.au")
    assert user.is_intern is True


@pytest.mark.django_db
def test_account_api_create__existing_email(superuser_client):
    UserFactory(email="charlie.brown@anikalegal.org.au")
    url = reverse("account-api-list")
    data = {
        "first_name": "Charlie",
        "last_name": "Brown",
        "email": "charlie.brown@anikalegal.org.au",
        "groups": ["Paralegal"],
    }
    response = superuser_client.post(url, data=data)
    assert response.status_code == 400, response.json()
    errors = response.json()["errors"]
    assert [e["detail"] for e in errors] == [
        "User with this email address already exists."
    ]


@pytest.mark.django_db
def test_account_api_create__with_external_email(superuser_client):
    assert User.objects.count() == 1
    url = reverse("account-api-list")
    data = {
        "first_name": "Charlie",
        "last_name": "Brown",
        "email": "charlie.brown@example.com",
        "groups": ["Paralegal"],
    }
    response = superuser_client.post(url, data=data)
    assert response.status_code == 400, response.json()


@pytest.mark.django_db
def test_account_api_list(superuser_client):
    superuser = User.objects.get(is_superuser=True)

    charlie = UserFactory(first_name="Charlie", last_name="Brown")
    sally = UserFactory(first_name="Sally", last_name="Brown")
    lucy = UserFactory(first_name="Lucy", last_name="Van Pelt")
    url = reverse("account-api-list")

    response = superuser_client.get(url)
    assert response.status_code == 200, response.json()
    data = response.json()
    assert len(data["results"]) == 4
    emails = {result["email"] for result in data["results"]}
    assert emails == {charlie.email, sally.email, lucy.email, superuser.email}


@pytest.mark.django_db
def test_account_api_list__name_filter(superuser_client):
    charlie = UserFactory(first_name="Charlie", last_name="Brown")
    sally = UserFactory(first_name="Sally", last_name="Brown")
    lucy = UserFactory(first_name="Lucy", last_name="Van Pelt")
    url = reverse("account-api-list")

    # Make sure we don't match the superuser.
    superuser = User.objects.get(is_superuser=True)
    superuser.first_name = "Peppermint"
    superuser.last_name = "Patty"
    superuser.save()

    response = superuser_client.get(url, {"name": "Charlie"})
    assert response.status_code == 200, response.json()
    data = response.json()
    assert len(data["results"]) == 1
    assert data["results"][0]["email"] == charlie.email

    response = superuser_client.get(url, {"name": "Van Pelt"})
    assert response.status_code == 200, response.json()
    data = response.json()
    assert len(data["results"]) == 1
    assert data["results"][0]["email"] == lucy.email

    response = superuser_client.get(url, {"name": "Brown"})
    assert response.status_code == 200, response.json()
    data = response.json()
    assert len(data["results"]) == 2
    emails = {result["email"] for result in data["results"]}
    assert emails == {charlie.email, sally.email}


@pytest.mark.django_db
def test_account_api_list__group_filter(
    superuser_client, paralegal_group, coordinator_group
):
    paralegal = UserFactory()
    paralegal.groups.add(paralegal_group)

    coordinator = UserFactory()
    coordinator.groups.add(coordinator_group)

    url = reverse("account-api-list")

    response = superuser_client.get(url, {"group": "Paralegal"})
    assert response.status_code == 200, response.json()
    data = response.json()
    assert len(data["results"]) == 1
    assert data["results"][0]["email"] == paralegal.email

    response = superuser_client.get(url, {"group": "Coordinator"})
    assert response.status_code == 200, response.json()
    data = response.json()
    assert len(data["results"]) == 1
    assert data["results"][0]["email"] == coordinator.email


@pytest.mark.django_db
def test_account_api_list__is_active_filter(superuser_client):
    active_user = UserFactory(is_active=True)
    inactive_user = UserFactory(is_active=False)
    url = reverse("account-api-list")

    assert User.objects.filter(is_active=True).count() == 2  # includes superuser
    assert User.objects.filter(is_active=False).count() == 1

    response = superuser_client.get(url, {"is_active": "true"})
    assert response.status_code == 200, response.json()
    data = response.json()
    assert len(data["results"]) == 2, data["results"]
    emails = {result["email"] for result in data["results"]}
    assert active_user.email in emails

    response = superuser_client.get(url, {"is_active": "false"})
    assert response.status_code == 200, response.json()
    data = response.json()
    assert len(data["results"]) == 1, data["results"]
    assert data["results"][0]["email"] == inactive_user.email


@pytest.mark.django_db
def test_account_api_update(
    superuser_client,
):
    user = UserFactory(first_name="Lucy", last_name="Van Pelt")
    url = reverse("account-api-detail", args=(user.pk,))
    data = {
        "first_name": "Charlie",
        "last_name": "Brown",
    }
    response = superuser_client.patch(url, data=data)
    assert response.status_code == 200, response.json()
    user.refresh_from_db()
    assert user.first_name == "Charlie"
    assert user.last_name == "Brown"


@pytest.mark.django_db
@patch("case.views.accounts.get_user_permissions")
def test_account_api_perms(mock_get_user_permissions, superuser_client):
    user = UserFactory()
    url = reverse("account-api-perms", args=(user.pk,))
    mock_get_user_permissions.return_value = MicrosoftUserPermissions(
        access_level="NO_ACCESS",
        issues_with_access=[],
        issues_without_access=[],
    )

    response = superuser_client.get(url)
    assert response.status_code == 200
    assert response.json() == {
        "access_level": "NO_ACCESS",
        "issues_with_access": [],
        "issues_without_access": [],
    }


@pytest.mark.django_db
@patch("case.views.accounts.reset_ms_access")
@patch("case.views.accounts.get_user_permissions")
def test_account_api_perms_resync(
    mock_get_user_permissions, mock_reset_ms_access, superuser_client
):
    user = UserFactory()
    url = reverse("account-api-perms-resync", args=(user.pk,))
    mock_get_user_permissions.return_value = MicrosoftUserPermissions(
        access_level="NO_ACCESS",
        issues_with_access=[],
        issues_without_access=[],
    )
    response = superuser_client.post(url)
    assert response.status_code == 200
    mock_reset_ms_access.assert_called_with(user)
    resp_data = response.json()
    assert resp_data["account"]["id"] == user.pk
    assert resp_data["permissions"] == {
        "access_level": "NO_ACCESS",
        "issues_with_access": [],
        "issues_without_access": [],
    }


@pytest.mark.django_db
@patch("case.views.accounts.list_directory_users")
def test_account_api_list_potential_users__returns_active_users(
    mock_list_directory_users, superuser_client
):
    """Test that potential users endpoint returns active users from Google Directory."""
    mock_list_directory_users.return_value = [
        {
            "primaryEmail": "charlie.brown@example.com",
            "name": {"givenName": "Charlie", "familyName": "Brown"},
            "suspended": False,
        },
        {
            "primaryEmail": "sally.brown@example.com",
            "name": {"givenName": "Sally", "familyName": "Brown"},
            "suspended": False,
        },
    ]

    url = reverse("account-api-potential")
    response = superuser_client.get(url)

    assert response.status_code == 200, response.json()
    data = response.json()
    assert len(data) == 2
    emails = {user["email"] for user in data}
    assert emails == {"charlie.brown@example.com", "sally.brown@example.com"}


@pytest.mark.django_db
@patch("case.views.accounts.list_directory_users")
def test_account_api_list_potential_users__excludes_suspended_users(
    mock_list_directory_users, superuser_client
):
    """Test that Google is asked to leave out suspended users."""
    mock_list_directory_users.return_value = []

    url = reverse("account-api-potential")
    response = superuser_client.get(url)

    assert response.status_code == 200, response.json()
    mock_list_directory_users.assert_called_once_with(query="isSuspended=false")


@pytest.mark.django_db
@patch("case.views.accounts.list_directory_users")
def test_account_api_list_potential_users__excludes_delegated_mailboxes(
    mock_list_directory_users, superuser_client
):
    mock_list_directory_users.return_value = [
        {
            "primaryEmail": "charlie.brown@example.com",
            "name": {"givenName": "Charlie", "familyName": "Brown"},
            "suspended": False,
            "orgUnitPath": "/",
        },
        {
            "primaryEmail": "accounts@example.com",
            "name": {"givenName": "Accounts", "familyName": "Anika"},
            "suspended": False,
            "orgUnitPath": "/Delegated mailboxes",
        },
    ]

    url = reverse("account-api-potential")
    response = superuser_client.get(url)

    assert response.status_code == 200, response.json()
    assert [user["email"] for user in response.json()] == ["charlie.brown@example.com"]


@pytest.mark.django_db
@patch("case.views.accounts.list_directory_users")
def test_account_api_list_potential_users__excludes_existing_users(
    mock_list_directory_users, superuser_client
):
    """Test that users already in the system are excluded from potential users."""
    UserFactory(email="charlie.brown@example.com")

    mock_list_directory_users.return_value = [
        {
            "primaryEmail": "charlie.brown@example.com",
            "name": {"givenName": "Charlie", "familyName": "Brown"},
            "suspended": False,
        },
        {
            "primaryEmail": "sally.brown@example.com",
            "name": {"givenName": "Sally", "familyName": "Brown"},
            "suspended": False,
        },
    ]

    url = reverse("account-api-potential")
    response = superuser_client.get(url)

    assert response.status_code == 200, response.json()
    data = response.json()
    assert len(data) == 1
    assert data[0]["email"] == "sally.brown@example.com"


@pytest.mark.django_db
@pytest.mark.parametrize(
    "user_client_name, expected_status",
    [
        ("user_client", 403),
        ("paralegal_user_client", 403),
        ("lawyer_user_client", 403),
        ("coordinator_user_client", 403),
        ("admin_user_client", 201),
    ],
)
def test_account_api_create_permissions(
    user_client_name: str,
    expected_status: int,
    request,
):
    """
    Test create account API perms for different users.
    """
    client = request.getfixturevalue(user_client_name)
    url = reverse("account-api-list")
    data = {
        "first_name": "Charlie",
        "last_name": "Brown",
        "email": "charlie.brown@anikalegal.org.au",
        "groups": ["Paralegal"],
    }
    response = client.post(url, data=data)
    assert response.status_code == expected_status, response.json()


@pytest.mark.django_db
@pytest.mark.parametrize(
    "user_client_name, expected_status",
    [
        ("user_client", 403),
        ("paralegal_user_client", 403),
        ("lawyer_user_client", 403),
        ("coordinator_user_client", 200),
        ("admin_user_client", 200),
    ],
)
def test_account_api_update_permissions(
    user_client_name: str,
    expected_status: int,
    request,
):
    """
    Test update account API perms for different users.
    """
    user = UserFactory()
    url = reverse("account-api-detail", args=(user.pk,))
    data = {
        "first_name": "Charlie",
        "last_name": "Brown",
    }
    client = request.getfixturevalue(user_client_name)
    response = client.patch(url, data=data)
    assert response.status_code == expected_status, response.json()


@pytest.mark.django_db
@pytest.mark.parametrize(
    "user_client_name, expected_status",
    [
        ("user_client", 403),
        ("paralegal_user_client", 403),
        ("lawyer_user_client", 403),
        ("coordinator_user_client", 403),
        ("admin_user_client", 200),
    ],
)
def test_account_api_update_permissions__groups(
    user_client_name: str,
    expected_status: int,
    request,
):
    """
    Test update account API perms for different users.
    """
    user = UserFactory()
    assert user.groups.count() == 0
    url = reverse("account-api-detail", args=(user.pk,))
    data = {
        "groups": ["Admin"],
    }
    client = request.getfixturevalue(user_client_name)
    response = client.patch(url, data=data)
    assert response.status_code == expected_status, response.json()


@pytest.mark.django_db
@pytest.mark.parametrize(
    "user_client_name, expected_status",
    [
        ("user_client", 403),
        ("paralegal_user_client", 403),
        ("lawyer_user_client", 403),
        ("coordinator_user_client", 403),
        ("admin_user_client", 200),
    ],
)
@patch("case.views.accounts.list_directory_users")
def test_account_api_list_potential_users_permissions(
    mock_list_directory_users,
    user_client_name: str,
    expected_status: int,
    request,
):
    """
    Test list API perms for different users.
    """
    client = request.getfixturevalue(user_client_name)
    url = reverse("account-api-potential")
    response = client.get(url)

    assert response.status_code == expected_status


@pytest.mark.django_db
@pytest.mark.parametrize(
    "user_name, expected_status",
    [
        ("coordinator_user", 403),
        ("admin_user", 200),
    ],
)
def test_account_create_page_permissions(user_name, expected_status, request):
    # The invite page only works for users who can call the create API.
    client = APIClient()
    client.force_login(request.getfixturevalue(user_name))
    response = client.get(reverse("account-create"))
    assert response.status_code == expected_status


@pytest.mark.django_db
def test_account_api_capacity__lists_lawyers_only_under_lawyers(
    coordinator_user_client,
    coordinator_user,
    paralegal_group,
    lawyer_group,
    coordinator_group,
):
    paralegal = UserFactory()
    paralegal.groups.set([paralegal_group])
    lawyer_paralegal = UserFactory()
    lawyer_paralegal.groups.set([lawyer_group, paralegal_group])
    lawyer_coordinator = UserFactory()
    lawyer_coordinator.groups.set([lawyer_group, coordinator_group])

    response = coordinator_user_client.get(reverse("account-api-capacity"))

    assert response.status_code == 200, response.json()
    data = response.json()
    assert {u["id"] for u in data["lawyers"]} == {
        lawyer_paralegal.id,
        lawyer_coordinator.id,
    }
    assert {u["id"] for u in data["paralegals"]} == {
        paralegal.id,
        coordinator_user.id,
    }


@pytest.mark.django_db
def test_account_api_capacity__counts_cases(coordinator_user_client, paralegal_group):
    paralegal = UserFactory(case_capacity=4)
    paralegal.groups.set([paralegal_group])
    IssueFactory(paralegal=paralegal, is_open=True, topic=CaseTopic.REPAIRS)
    IssueFactory(paralegal=paralegal, is_open=True, topic=CaseTopic.EVICTION_ARREARS)
    IssueFactory(paralegal=paralegal, is_open=False, topic=CaseTopic.BONDS)

    response = coordinator_user_client.get(reverse("account-api-capacity"))

    assert response.status_code == 200, response.json()
    data = next(u for u in response.json()["paralegals"] if u["id"] == paralegal.id)
    assert data["total_cases"] == 3
    assert data["open_cases"] == 2
    assert data["open_repairs"] == 1
    assert data["open_bonds"] == 0
    assert data["open_eviction"] == 1
    assert data["capacity"] == 50


@pytest.mark.django_db
@pytest.mark.parametrize(
    "user_client_name, expected_status",
    [
        ("user_client", 403),
        ("paralegal_user_client", 403),
        ("lawyer_user_client", 403),
        ("coordinator_user_client", 200),
        ("admin_user_client", 200),
    ],
)
def test_account_api_capacity_permissions(
    user_client_name: str,
    expected_status: int,
    request,
):
    client = request.getfixturevalue(user_client_name)
    response = client.get(reverse("account-api-capacity"))
    assert response.status_code == expected_status
