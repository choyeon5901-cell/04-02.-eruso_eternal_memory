from types import SimpleNamespace

from app.services.consultation_flow import (
    is_operator_login_id,
    is_operator_user,
    is_real_applicant_member,
    names_match,
    needs_membership,
    phones_match,
    process_step_for,
)


def test_operator_login_ids_are_never_applicants():
    assert is_operator_login_id("dn5901eruso") is True
    assert is_operator_login_id("admin") is True
    assert is_operator_login_id("seoyeon") is False

    operator = SimpleNamespace(
        id=19,
        login_id="dn5901eruso",
        role="user",
        user_type="visitor",
        email="",
    )
    assert is_operator_user(operator) is True
    assert is_real_applicant_member(operator) is False


def test_membership_only_for_memorial_open():
    assert needs_membership("온라인 추모관 개설") is True
    assert needs_membership("키오스크 도입 문의") is False


def test_name_and_phone_match_rules():
    assert names_match("최서연", "최 서연") is True
    assert names_match("최서연", "dn5901") is False
    assert phones_match("010-2960-8688", "01029608688") is True


def test_process_step_invite_when_not_member():
    obj = SimpleNamespace(
        service_type="온라인 추모관 개설",
        user_id=19,
        user_login_id="dn5901eruso",
        status="pending",
    )
    assert process_step_for(obj) == "invite"
    assert process_step_for(obj, user=None) == "invite"
