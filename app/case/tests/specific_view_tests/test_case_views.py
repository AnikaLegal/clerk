from unittest.mock import patch

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.reverse import reverse

from accounts.models import User
from case.middleware import annotate_group_access
from core import factories
from core.models import Issue, IssueNote
from core.models.issue import CaseStage
from core.models.service import ServiceCategory


@pytest.mark.django_db
def test_case_list_view__with_no_access(user_client, user: User):
    """
    Logged in, but otherwise unauthorized, users can fetch cases but no results
    """
    factories.IssueFactory()  # There's an issue but the user can't see it
    annotate_group_access(user)
    url = reverse("case-api-list")
    response = user_client.get(url)
    assert response.status_code == 200
    assert response.json() == {
        "current": 1,
        "item_count": 0,
        "next": None,
        "page_count": 1,
        "prev": None,
        "results": [],
    }


@pytest.mark.django_db
def test_case_list_view__as_paralegal_with_no_access(
    paralegal_user_client,
):
    """
    Paralegal users can fetch cases but no results because they're not assigned
    """
    factories.IssueFactory()  # There's an issue but the user can't see it
    url = reverse("case-api-list")
    response = paralegal_user_client.get(url)
    assert response.status_code == 200
    assert response.json() == {
        "current": 1,
        "item_count": 0,
        "next": None,
        "page_count": 1,
        "prev": None,
        "results": [],
    }


@pytest.mark.django_db
def test_case_list_view__as_paralegal_with_access(
    paralegal_user_client,
    paralegal_user,
):
    """
    Paralegal users can fetch cases and see results when they're assigned
    """
    issue_a = factories.IssueFactory(paralegal=paralegal_user)
    factories.IssueFactory()  # There's an issue but the user can't see it

    url = reverse("case-api-list")
    response = paralegal_user_client.get(url)
    assert response.status_code == 200
    resp_data = response.json()

    assert resp_data["current"] == 1
    assert resp_data["item_count"] == 1
    assert resp_data["page_count"] == 1
    assert resp_data["next"] is None
    assert resp_data["prev"] is None
    results = resp_data["results"]
    assert len(results) == 1
    assert results[0]["id"] == str(issue_a.pk)


@pytest.mark.django_db
def test_case_list_view__as_coordinator(
    coordinator_user_client,
    coordinator_user,
):
    """
    Coordinator users can fetch cases and see results
    """
    issue_a = factories.IssueFactory(paralegal=coordinator_user)
    issue_b = factories.IssueFactory()

    url = reverse("case-api-list")
    response = coordinator_user_client.get(url)
    assert response.status_code == 200
    resp_data = response.json()

    assert resp_data["current"] == 1
    assert resp_data["item_count"] == 2
    assert resp_data["page_count"] == 1
    assert resp_data["next"] is None
    assert resp_data["prev"] is None
    results = resp_data["results"]
    assert len(results) == 2
    assert set(r["id"] for r in results) == {str(issue_a.pk), str(issue_b.pk)}


@pytest.mark.django_db
def test_case_list_view__search(superuser_client):
    issue_a = factories.IssueFactory(fileref="A12345")
    factories.IssueFactory(fileref="B54321")
    url = reverse("case-api-list")

    # No search results
    response = superuser_client.get(url, {"search": "qwsqwsqwsqws"})
    assert response.status_code == 200
    resp_data = response.json()
    assert resp_data["item_count"] == 0
    results = resp_data["results"]
    assert len(results) == 0

    # One search result
    response = superuser_client.get(url, {"search": "A12345"})
    assert response.status_code == 200
    resp_data = response.json()
    assert resp_data["item_count"] == 1
    results = resp_data["results"]
    assert len(results) == 1
    assert results[0]["id"] == str(issue_a.pk)


@pytest.mark.django_db
def test_case_list_view__support_workers_do_not_add_queries(superuser_client):
    url = reverse("case-api-list")
    factories.IssueFactory(support_worker=factories.PersonFactory())
    with CaptureQueriesContext(connection) as one_case:
        assert superuser_client.get(url).status_code == 200

    for _ in range(3):
        factories.IssueFactory(support_worker=factories.PersonFactory())
    with CaptureQueriesContext(connection) as four_cases:
        assert superuser_client.get(url).status_code == 200

    assert len(four_cases) == len(one_case)


@pytest.mark.django_db
def test_case_list_view__filter_by_person(superuser_client):
    """
    Filtering by person matches cases where they are the support worker, tenancy
    agent or tenancy landlord
    """
    person = factories.PersonFactory()
    as_support_worker = factories.IssueFactory(support_worker=person)
    as_agent = factories.IssueFactory(tenancy__agent=person)
    as_landlord = factories.IssueFactory(tenancy__landlord=person)
    # Other people in those roles don't match
    factories.IssueFactory(support_worker=factories.PersonFactory())

    url = reverse("case-api-list")
    response = superuser_client.get(url, {"person": person.pk})
    assert response.status_code == 200
    resp_data = response.json()
    assert resp_data["item_count"] == 3
    assert set(r["id"] for r in resp_data["results"]) == {
        str(as_support_worker.pk),
        str(as_agent.pk),
        str(as_landlord.pk),
    }


@pytest.mark.django_db
def test_case_list_view__filter_by_unknown_person(superuser_client):
    factories.IssueFactory()
    url = reverse("case-api-list")
    response = superuser_client.get(url, {"person": 999999})
    assert response.status_code == 400


@pytest.mark.django_db
def test_case_list_view__filter_by_person_as_paralegal(
    paralegal_user_client,
    paralegal_user,
):
    """
    Filtering by person doesn't show a paralegal cases they aren't assigned to
    """
    person = factories.PersonFactory()
    matching = factories.IssueFactory(paralegal=paralegal_user, support_worker=person)
    # Assigned to the paralegal but doesn't involve the person
    factories.IssueFactory(paralegal=paralegal_user)
    # Involves the person but isn't assigned to the paralegal
    factories.IssueFactory(support_worker=person)

    url = reverse("case-api-list")
    response = paralegal_user_client.get(url, {"person": person.pk})
    assert response.status_code == 200
    results = response.json()["results"]
    assert [r["id"] for r in results] == [str(matching.pk)]


# TODO: Test permissions and who can see which notes
@pytest.mark.django_db
def test_case_get_view(superuser_client):
    issue = factories.IssueFactory()
    factories.IssueNoteFactory(issue=issue)
    url = reverse("case-api-detail", args=(issue.pk,))
    response = superuser_client.get(url)
    assert response.status_code == 200


@pytest.mark.django_db
def test_case_get_view__as_paralegal(
    user_client,
    user: User,
    paralegal_group,
):
    """
    Paralegal users can fetch a given cases and see results when they're assigned
    """
    user.groups.set([paralegal_group])
    annotate_group_access(user)
    issue = factories.IssueFactory()
    # Should be visible to a paralegal
    issue_note_a = factories.IssueNoteFactory(issue=issue, note_type="PARALEGAL")
    # Should be hidden from to a paralegal
    factories.IssueNoteFactory(issue=issue, note_type="PERFORMANCE")

    # User cannot access the case because they're not assigned.
    url = reverse("case-api-detail", args=(issue.pk,))
    response = user_client.get(url)
    assert response.status_code == 403

    # User can access the case now they're assigned.
    issue.paralegal = user
    issue.save()
    response = user_client.get(url)
    assert response.status_code == 200
    resp_data = response.json()

    assert resp_data["issue"]["id"] == str(issue.pk)
    assert resp_data["tenancy"]["id"] == issue.tenancy.pk
    notes = resp_data["notes"]
    assert len(notes) == 1
    assert notes[0]["id"] == issue_note_a.pk


# TODO: Test permissions
@pytest.mark.django_db
def test_case_update_view(superuser_client):
    issue = factories.IssueFactory(is_open=True)
    url = reverse("case-api-detail", args=(issue.pk,))
    response = superuser_client.patch(url, data={"is_open": False})
    assert response.status_code == 200
    issue.refresh_from_db()
    assert not issue.is_open


@pytest.mark.django_db
def test_case_create_view_permissions(
    user_client,
    user: User,
    paralegal_group,
    coordinator_group,
):
    """
    Paralegal users can't create cases. Coordinator users can create cases.
    """
    url = reverse("case-api-list")
    client = factories.ClientFactory()
    tenancy = factories.TenancyFactory()
    data = {
        "topic": "REPAIRS",
        "client_id": client.pk,
        "tenancy_id": tenancy.pk,
    }

    # Paralegal user.
    user.groups.set([paralegal_group])
    annotate_group_access(user)
    response = user_client.post(url, data=data)
    assert response.status_code == 403

    # Coordinator user.
    user.groups.set([coordinator_group])
    annotate_group_access(user)
    response = user_client.post(url, data=data)
    assert response.status_code == 201


@pytest.mark.django_db
def test_case_create_view__using_id_relations(superuser_client):
    client = factories.ClientFactory()
    tenancy = factories.TenancyFactory()
    data = {
        "topic": "REPAIRS",
        "client_id": client.pk,
        "tenancy_id": tenancy.pk,
    }
    url = reverse("case-api-list")
    response = superuser_client.post(url, data=data)
    assert response.status_code == 201

    issue = Issue.objects.get()
    assert issue.topic == "REPAIRS"
    assert issue.client == client
    assert issue.tenancy == tenancy


@pytest.mark.django_db
def test_case_create_view__using_nested_relations(superuser_client):
    issue_stub = factories.IssueFactory.stub()
    client_stub = factories.ClientFactory.stub()
    tenancy_stub = factories.TenancyFactory.stub()
    data = {
        "topic": issue_stub.topic,
        "client": {
            "first_name": client_stub.first_name,
            "last_name": client_stub.last_name,
            "email": client_stub.email,
        },
        "tenancy": {
            "address": tenancy_stub.address,
            "suburb": tenancy_stub.suburb,
            "postcode": tenancy_stub.postcode,
        },
    }
    url = reverse("case-api-list")
    response = superuser_client.post(url, data=data)
    assert response.status_code == 201

    issue = Issue.objects.get()
    assert issue.topic == issue_stub.topic
    assert issue.client.first_name == client_stub.first_name
    assert issue.client.last_name == client_stub.last_name
    assert issue.client.email == client_stub.email
    assert issue.tenancy.address == tenancy_stub.address
    assert issue.tenancy.suburb == tenancy_stub.suburb
    assert issue.tenancy.postcode == tenancy_stub.postcode


@pytest.mark.django_db
def test_case_update_view__allowed_to_assign_paralegal_with_lawyer(
    superuser_client, paralegal_group, lawyer_group
):
    paralegal = factories.UserFactory()
    paralegal.groups.set([paralegal_group])
    annotate_group_access(paralegal)

    lawyer = factories.UserFactory()
    lawyer.groups.set([lawyer_group])
    annotate_group_access(lawyer)

    issue = factories.IssueFactory(paralegal=None, lawyer=None)
    url = reverse("case-api-detail", args=(issue.pk,))
    data = {
        "lawyer_id": lawyer.pk,
        "paralegal_id": paralegal.pk,
    }
    response = superuser_client.patch(url, data=data)
    assert response.status_code == 200, response.json()

    data = response.json()
    assert data["paralegal"]["id"] == paralegal.pk
    assert data["lawyer"]["id"] == lawyer.pk


@pytest.mark.django_db
def test_case_update_view__prevented_from_assigning_paralegal_without_lawyer(
    superuser_client, paralegal_group
):
    paralegal = factories.UserFactory()
    paralegal.groups.set([paralegal_group])
    annotate_group_access(paralegal)

    issue = factories.IssueFactory(paralegal=None, lawyer=None)
    url = reverse("case-api-detail", args=(issue.pk,))
    data = {
        "paralegal_id": paralegal.pk,
    }
    response = superuser_client.patch(url, data=data)
    assert response.status_code == 400, response.json()


# TODO: Test permissions
@pytest.mark.django_db
def test_case_create_note_view(superuser_client, superuser: User):
    issue = factories.IssueFactory()
    url = reverse("case-api-note", args=(issue.pk,))
    assert IssueNote.objects.count() == 0
    data = {
        "note_type": "PARALEGAL",
        "text": "Lorem ipsum dolor",
    }
    response = superuser_client.post(url, data=data)
    assert response.status_code == 201, response.json()

    note = IssueNote.objects.get()
    assert note.creator == superuser
    assert note.note_type == "PARALEGAL"
    assert note.text == "Lorem ipsum dolor"
    assert note.issue == issue


# TODO: Test permissions
@pytest.mark.django_db
@patch("case.views.case.get_case_folder_info")
def test_case_get_documents_view(mock_get_case_folder_info, superuser_client):
    issue = factories.IssueFactory()
    url = reverse("case-api-docs", args=(issue.pk,))
    sharepoint_url = "https://example.com"
    docs = [
        {
            "name": "Name",
            "url": "https://example.com/blah",
            "id": "12345",
            "size": 99,
            "is_file": True,
        }
    ]
    mock_get_case_folder_info.return_value = docs, sharepoint_url
    superuser_client.get(url)
    mock_get_case_folder_info.assert_called_once_with(issue)


@pytest.mark.django_db
def test_case_update_view__prevented_from_closing_case_with_unfinished_ongoing_service(
    superuser_client,
):
    service = factories.ServiceFactory(
        issue=factories.IssueFactory(stage=CaseStage.UNSTARTED),
        category=ServiceCategory.ONGOING,
        finished_at=None,
    )

    url = reverse("case-api-detail", args=(service.issue.pk,))
    response = superuser_client.patch(url, data={"stage": CaseStage.CLOSED})

    assert response.status_code == 400
    assert Issue.objects.count() == 1
    assert Issue.objects.last().stage == CaseStage.UNSTARTED


@pytest.mark.django_db
def test_case_update_view__allowed_to_close_case_with_finished_ongoing_service(
    superuser_client,
):
    service = factories.ServiceFactory(
        issue=factories.IssueFactory(stage=CaseStage.UNSTARTED),
        category=ServiceCategory.ONGOING,
        finished_at=timezone.now(),
    )

    url = reverse("case-api-detail", args=(service.issue.pk,))
    response = superuser_client.patch(url, data={"stage": CaseStage.CLOSED})

    assert response.status_code == 200
    assert Issue.objects.count() == 1
    assert Issue.objects.last().stage == CaseStage.CLOSED


@pytest.mark.django_db
def test_case_update_view__allowed_to_close_case_with_deleted_unfinished_ongoing_service(
    superuser_client,
):
    """
    Normally we probably wouldn't bother to test this but services are
    soft-deleted (still present in the db but marked as deleted) so it seems
    prudent to test.
    """
    service = factories.ServiceFactory(
        issue=factories.IssueFactory(stage=CaseStage.UNSTARTED),
        category=ServiceCategory.ONGOING,
        finished_at=None,
    )

    # Make sure that we CANNOT close the case with an unfinished service.
    url = reverse("case-api-detail", args=(service.issue.pk,))
    response = superuser_client.patch(url, data={"stage": CaseStage.CLOSED})
    assert response.status_code == 400

    # Now delete the service and try again.
    response = superuser_client.delete(
        reverse("case-api-service-detail", args=(service.issue.pk, service.pk))
    )
    assert response.status_code == 204

    # Make sure that we can now close the case.
    url = reverse("case-api-detail", args=(service.issue.pk,))
    response = superuser_client.patch(url, data={"stage": CaseStage.CLOSED})
    assert response.status_code == 200
    assert Issue.objects.count() == 1
    assert Issue.objects.last().stage == CaseStage.CLOSED


@pytest.mark.django_db
def test_case_update_view__prevented_from_closing_case_with_unreviewed_critical_date(
    superuser_client,
):
    date = factories.IssueDateFactory(
        issue=factories.IssueFactory(stage=CaseStage.UNSTARTED),
        is_reviewed=False,
    )

    url = reverse("case-api-detail", args=(date.issue.pk,))
    response = superuser_client.patch(url, data={"stage": CaseStage.CLOSED})

    assert response.status_code == 400
    assert Issue.objects.count() == 1
    assert Issue.objects.last().stage == CaseStage.UNSTARTED


@pytest.mark.django_db
def test_case_update_view__allowed_to_close_case_with_reviewed_critical_date(
    superuser_client,
):
    date = factories.IssueDateFactory(
        issue=factories.IssueFactory(stage=CaseStage.UNSTARTED),
        is_reviewed=True,
    )

    url = reverse("case-api-detail", args=(date.issue.pk,))
    response = superuser_client.patch(url, data={"stage": CaseStage.CLOSED})

    assert response.status_code == 200
    assert Issue.objects.count() == 1
    assert Issue.objects.last().stage == CaseStage.CLOSED


@pytest.mark.django_db
def test_case_list_view__filter_by_paralegal_group(
    superuser_client, lawyer_group, paralegal_group
):
    lawyer = factories.UserFactory()
    lawyer.groups.set([lawyer_group, paralegal_group])
    paralegal = factories.UserFactory()
    paralegal.groups.set([paralegal_group])
    lawyer_as_paralegal = factories.IssueFactory(paralegal=lawyer)
    # A lawyer supervising a paralegal's case doesn't match
    factories.IssueFactory(paralegal=paralegal, lawyer=lawyer)

    url = reverse("case-api-list")
    response = superuser_client.get(url, {"paralegal_group": "Lawyer"})
    assert response.status_code == 200
    results = response.json()["results"]
    assert [r["id"] for r in results] == [str(lawyer_as_paralegal.pk)]

