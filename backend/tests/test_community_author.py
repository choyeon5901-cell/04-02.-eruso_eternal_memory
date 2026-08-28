from types import SimpleNamespace

from app.api.community import _author_label, _has_password, _is_member


def test_member_author_shows_회():
    fb = SimpleNamespace(user_id=7, guest_password=None)
    assert _is_member(fb) is True
    assert _author_label(fb, "홍길동") == "홍길동(회)"


def test_guest_author_public_is_익명():
    fb = SimpleNamespace(user_id=None, guest_password="hash")
    assert _is_member(fb) is False
    assert _author_label(fb, "손님") == "익명"


def test_guest_author_admin_keeps_name():
    fb = SimpleNamespace(user_id=None)
    assert _author_label(fb, "손님", for_admin=True) == "손님(익명)"


def test_has_password():
    assert _has_password(SimpleNamespace(guest_password="x")) is True
    assert _has_password(SimpleNamespace(guest_password="  ")) is False
    assert _has_password(SimpleNamespace(guest_password=None)) is False
