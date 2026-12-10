import json

import pytest
from django.test import Client
from django.urls import reverse

from core import factories


@pytest.mark.django_db
def test_paralegal_list_page_lists_lawyers_only_under_lawyers(
    client: Client,
    coordinator_user,
    paralegal_group,
    lawyer_group,
    coordinator_group,
):
    paralegal = factories.UserFactory()
    paralegal.groups.set([paralegal_group])
    lawyer_paralegal = factories.UserFactory()
    lawyer_paralegal.groups.set([lawyer_group, paralegal_group])
    lawyer_coordinator = factories.UserFactory()
    lawyer_coordinator.groups.set([lawyer_group, coordinator_group])
    client.force_login(coordinator_user)

    response = client.get(reverse("paralegal-list"))

    assert response.status_code == 200
    context = json.loads(response.context["react_context"])
    assert {u["id"] for u in context["lawyers"]} == {
        lawyer_paralegal.id,
        lawyer_coordinator.id,
    }
    assert {u["id"] for u in context["paralegals"]} == {
        paralegal.id,
        coordinator_user.id,
    }
