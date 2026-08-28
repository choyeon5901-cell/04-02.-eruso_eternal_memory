"""
소유자 vs 가족(초대) 계정 권한.

가족(provider=family_invite) 허용:
  - 추모관 열람, 방문록, 헌화
  - 사진갤러리 등록
  - 포인트 충전·사용(사진 등)

소유자 전용:
  - 요금제(구독) 결제·변경
  - 가족/일촌 등록·운영
  - 추모관 개설·본문 편집·제사당 이용권 예약(호스트)
"""
from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.user import User

FAMILY_MEMBER_READONLY_MSG = (
    "가족 계정은 열람·방문록·헌화·사진갤러리·포인트 결제만 가능합니다. "
    "요금제·가족등록·제사당 예약은 추모관 소유자만 할 수 있습니다."
)

FAMILY_MEMBER_DETAIL = {
    "code": "FAMILY_MEMBER_READONLY",
    "message": FAMILY_MEMBER_READONLY_MSG,
}


def is_family_member_user(user: User | None) -> bool:
    if user is None:
        return False
    return (getattr(user, "provider", None) or "").strip() == "family_invite"


def raise_if_family_member(user: User | None) -> None:
    if is_family_member_user(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=FAMILY_MEMBER_DETAIL,
        )


def require_owner_account(db: Session, user_id: int) -> User:
    """요금제·가족운영 등 소유자 전용 API. 가족 계정이면 403."""
    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="사용자를 찾을 수 없습니다.",
        )
    raise_if_family_member(user)
    return user


def is_active_family_of_owner(db: Session, *, owner_user_id: int, member_user_id: int) -> bool:
    """해당 소유자 추모관에 연결된 활성 가족인지."""
    from app.models.family import UserFamilyMember

    if not owner_user_id or not member_user_id:
        return False
    row = (
        db.query(UserFamilyMember)
        .filter(
            UserFamilyMember.owner_user_id == int(owner_user_id),
            UserFamilyMember.member_user_id == int(member_user_id),
            UserFamilyMember.status == "active",
        )
        .first()
    )
    return row is not None
