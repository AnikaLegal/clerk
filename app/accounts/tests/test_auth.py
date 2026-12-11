"""
Test authentication
"""

import pytest
from django.contrib.messages import get_messages
from django.contrib.sessions.backends.db import SessionStore
from django.urls import reverse
from social_core.backends.google import GoogleOAuth2
from social_django.models import UserSocialAuth
from social_django.utils import load_strategy

from core.factories import UserFactory


@pytest.mark.django_db
def test_logout(client):
    """
    Ensure URLs return the correct status code.
    """
    user = UserFactory()
    client.force_login(user)
    assert user.is_authenticated
    resp = client.get(reverse("logout"))
    # Redirects back to login page
    assert resp.status_code == 302
    assert resp.url == reverse("login")
    # Sets session ID to empty string
    resp.cookies["sessionid"].value == ""


@pytest.mark.parametrize(
    "email, allowed",
    [
        ("jane.doe@anikalegal.org.au", True),
        ("Jane.Doe@AnikaLegal.org.au", True),
        ("jane.doe@anikalegal.com", False),
        ("jane.doe@gmail.com", False),
    ],
)
def test_google_login_allowed_domains(email, allowed):
    backend = GoogleOAuth2(load_strategy())
    assert backend.auth_allowed(response={}, details={"email": email}) is allowed


@pytest.mark.django_db
def test_google_callback_without_session_state_redirects_to_login(client):
    resp = client.get(
        reverse("social:complete", args=["google-oauth2"]),
        {"state": "stale", "code": "code"},
    )
    assert resp.status_code == 302
    assert resp.url == reverse("login")
    assert [str(m) for m in get_messages(resp.wsgi_request)] == [
        "Your login session expired. Please log in again."
    ]


@pytest.mark.django_db
def test_google_login_keeps_email_keyed_association(rf):
    # Google links made before Clerk keyed them by Google's account ID still
    # hold the email as their uid, so a login must find the same user.
    user = UserFactory(email="jane.doe@anikalegal.org.au", is_active=True)
    UserSocialAuth.objects.create(
        user=user, provider="google-oauth2", uid=user.email, id_key="email"
    )
    request = rf.get("/")
    request.session = SessionStore()
    strategy = load_strategy(request)
    backend = GoogleOAuth2(strategy)
    response = {
        "sub": "112233445566778899",
        "email": user.email,
        "email_verified": True,
        "given_name": user.first_name,
        "family_name": user.last_name,
    }

    authenticated = backend.authenticate(
        request, response=response, backend=backend, strategy=strategy
    )

    assert authenticated == user
    assert UserSocialAuth.objects.filter(user=user).count() == 1


@pytest.mark.django_db
@pytest.mark.parametrize("login_url", ["/accounts/login/?next=/clerk/", "/cms/admin/login/"])
def test_login_pages_start_google_login_with_a_post(client, login_url):
    begin_url = reverse("social:begin", args=["google-oauth2"])
    page = client.get(login_url).content.decode()
    assert f'method="post" action="{begin_url}"' in page

    resp = client.post(begin_url, {"next": "/clerk/"})

    assert resp.status_code == 302
    assert resp.url.startswith("https://accounts.google.com/")
    assert client.session["next"] == "/clerk/"
