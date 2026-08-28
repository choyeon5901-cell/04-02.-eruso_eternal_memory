# app/api/funeral_notice.py
"""부고장(장례 안내) API — 상주별 계좌·관리자/내 부고 목록 포함"""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.date_range import apply_dt_range
from app.db import Base, engine, get_db
from app.models.deceased import Deceased
from app.models.funeral_notice import FuneralNotice
from app.models.funeral_notice_mourner import FuneralNoticeMourner
from app.models.memorial_room import MemorialRoom
from app.models.user import User
from app.services.jwt_service import verify_token
from app.services.funeral_notice_parse import parse_funeral_notice_text

Base.metadata.create_all(
    bind=engine,
    tables=[FuneralNotice.__table__, FuneralNoticeMourner.__table__],
)

router = APIRouter(tags=["funeral-notice"])
_bearer = HTTPBearer(auto_error=False)


class MournerPayload(BaseModel):
    id: Optional[int] = None
    name: str = ""
    relation: Optional[str] = None
    bank_name: Optional[str] = None
    account_number: Optional[str] = None
    account_holder: Optional[str] = None
    sort_order: Optional[int] = 0


class FuneralNoticePayload(BaseModel):
    deceased_name: Optional[str] = None
    birth_date: Optional[str] = None
    age_text: Optional[str] = None
    death_date: Optional[str] = None
    death_place: Optional[str] = None
    funeral_hall_name: Optional[str] = None
    funeral_hall_address: Optional[str] = None
    funeral_hall_phone: Optional[str] = None
    parlor_info: Optional[str] = None
    funeral_datetime: Optional[str] = None
    burial_info: Optional[str] = None
    chief_mourners: Optional[str] = None
    notice_message: Optional[str] = None
    contact_name: Optional[str] = None
    contact_phone: Optional[str] = None
    is_published: Optional[bool] = None
    mourners: Optional[List[MournerPayload]] = None
    # 관리자 저장 시 추모관 소유자(나의 부고 노출 대상)
    owner_user_id: Optional[int] = Field(default=None, alias="ownerUserId")
    ownerUserId: Optional[int] = None
    actor_user_id: Optional[int] = Field(default=None, alias="actorUserId")
    actorUserId: Optional[int] = None

    model_config = {"populate_by_name": True}

    def resolved_actor_user_id(self) -> Optional[int]:
        return self.actor_user_id or self.actorUserId

    def resolved_owner_user_id(self) -> Optional[int]:
        return self.owner_user_id or self.ownerUserId


class CreateFuneralNoticePayload(FuneralNoticePayload):
    """신규 부고 — 추모관 ID 없이 정보만으로 등록 (추모관 자동 생성)"""
    room_title: Optional[str] = None  # 미입력 시 故 고인명 기준
    link_room_id: Optional[int] = Field(default=None, alias="linkRoomId")  # 선택: 기존 방 연결
    model_config = {"populate_by_name": True}


class ParseFuneralNoticePayload(BaseModel):
    text: str = Field(..., min_length=5)
    # true면 분석 결과를 관리자 초안으로 즉시 저장 (소유자 지정 가능)
    save_as_draft: bool = Field(default=False, alias="saveAsDraft")
    owner_user_id: Optional[int] = Field(default=None, alias="ownerUserId")
    ownerUserId: Optional[int] = None
    actor_user_id: Optional[int] = Field(default=None, alias="actorUserId")
    actorUserId: Optional[int] = None
    is_published: Optional[bool] = Field(default=False, alias="isPublished")

    model_config = {"populate_by_name": True}

    def resolved_actor_user_id(self) -> Optional[int]:
        return self.actor_user_id or self.actorUserId

    def resolved_owner_user_id(self) -> Optional[int]:
        return self.owner_user_id or self.ownerUserId

def _is_admin(user: User | None) -> bool:
    if not user:
        return False
    role = (getattr(user, "role", None) or "").strip().lower()
    user_type = (getattr(user, "user_type", None) or "").strip().lower()
    return role in ("admin", "staff") or user_type in ("admin", "staff")


def _require_room_editor(db: Session, room_id: int, user_id: int) -> MemorialRoom:
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    user = db.query(User).filter(User.id == user_id).first()
    is_owner = room.owner_user_id is not None and int(room.owner_user_id) == int(user_id)
    if not is_owner and not _is_admin(user):
        raise HTTPException(status_code=403, detail="수정 권한이 없습니다.")
    return room


def _resolve_editor_user_id(
    credentials: Optional[HTTPAuthorizationCredentials],
    actor_user_id: Optional[int],
) -> int:
    if credentials and credentials.credentials:
        payload = verify_token(credentials.credentials, "access")
        try:
            return int(payload["sub"])
        except (KeyError, ValueError):
            raise HTTPException(status_code=401, detail="잘못된 토큰입니다.")
    if actor_user_id is not None:
        try:
            return int(actor_user_id)
        except (TypeError, ValueError):
            pass
    raise HTTPException(
        status_code=401,
        detail="로그인이 필요합니다. 다시 로그인해 주세요.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def _require_admin_user(
    credentials: Optional[HTTPAuthorizationCredentials],
    db: Session,
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(status_code=401, detail="인증이 필요합니다.")
    payload = verify_token(credentials.credentials, "access")
    uid = int(payload["sub"])
    user = db.query(User).filter(User.id == uid).first()
    if not user or not _is_admin(user):
        raise HTTPException(status_code=403, detail="관리자 권한이 필요합니다.")
    return user


def _resolve_owner_user(db: Session, owner_user_id: Optional[int], fallback_user_id: int) -> User:
    """부고 추모관 소유자 — 지정 시 해당 사용자, 없으면 작성자(관리자)."""
    if owner_user_id is not None:
        owner = db.query(User).filter(User.id == int(owner_user_id)).first()
        if not owner:
            raise HTTPException(status_code=404, detail="지정한 소유 사용자를 찾을 수 없습니다.")
        return owner
    owner = db.query(User).filter(User.id == int(fallback_user_id)).first()
    if not owner:
        raise HTTPException(status_code=404, detail="사용자 정보를 찾을 수 없습니다.")
    return owner


def _apply_room_owner(db: Session, room: MemorialRoom, owner: User) -> None:
    room.owner_user_id = owner.id
    if room.deceased_id:
        dec = db.query(Deceased).filter(Deceased.id == room.deceased_id).first()
        if dec and hasattr(dec, "owner_id"):
            dec.owner_id = owner.id


def _owner_display(db: Session, owner_user_id: Optional[int]) -> dict:
    if not owner_user_id:
        return {"owner_user_id": None, "owner_login_id": None, "owner_name": None}
    u = db.query(User).filter(User.id == int(owner_user_id)).first()
    if not u:
        return {"owner_user_id": int(owner_user_id), "owner_login_id": None, "owner_name": None}
    name = u.name
    try:
        from app.services.aes256_crypto import decrypt_text
        name = decrypt_text(u.name) if u.name else None
    except Exception:
        pass
    return {
        "owner_user_id": u.id,
        "owner_login_id": u.login_id,
        "owner_name": name or u.login_id,
    }


def serialize_mourner(m: FuneralNoticeMourner, *, include_account: bool = True) -> dict:
    data = {
        "id": m.id,
        "notice_id": m.notice_id,
        "room_id": m.room_id,
        "name": m.name,
        "relation": m.relation,
        "sort_order": m.sort_order or 0,
    }
    if include_account:
        data.update({
            "bank_name": m.bank_name,
            "account_number": m.account_number,
            "account_holder": m.account_holder,
        })
    return data


def _list_mourners(db: Session, notice_id: int) -> list[FuneralNoticeMourner]:
    return (
        db.query(FuneralNoticeMourner)
        .filter(FuneralNoticeMourner.notice_id == notice_id)
        .order_by(FuneralNoticeMourner.sort_order.asc(), FuneralNoticeMourner.id.asc())
        .all()
    )


def serialize_notice(
    n: FuneralNotice | None,
    db: Session | None = None,
    *,
    include_mourners: bool = True,
    include_accounts: bool = True,
    selected_mourner_id: int | None = None,
) -> dict | None:
    if not n:
        return None
    data = {
        "id": n.id,
        "room_id": n.room_id,
        "deceased_name": n.deceased_name,
        "birth_date": getattr(n, "birth_date", None),
        "age_text": n.age_text,
        "death_date": n.death_date,
        "death_place": n.death_place,
        "funeral_hall_name": n.funeral_hall_name,
        "funeral_hall_address": n.funeral_hall_address,
        "funeral_hall_phone": n.funeral_hall_phone,
        "parlor_info": n.parlor_info,
        "funeral_datetime": n.funeral_datetime,
        "burial_info": n.burial_info,
        "chief_mourners": n.chief_mourners,
        "notice_message": n.notice_message,
        "contact_name": n.contact_name,
        "contact_phone": n.contact_phone,
        "is_published": bool(n.is_published),
        "updated_at": n.updated_at.isoformat() if n.updated_at else None,
        "created_at": n.created_at.isoformat() if n.created_at else None,
    }
    mourners = []
    selected = None
    if include_mourners and db is not None:
        rows = _list_mourners(db, n.id)
        mourners = [serialize_mourner(m, include_account=include_accounts) for m in rows]
        if selected_mourner_id:
            for m in rows:
                if int(m.id) == int(selected_mourner_id):
                    selected = serialize_mourner(m, include_account=True)
                    break
    data["mourners"] = mourners
    data["selected_mourner"] = selected
    return data


def _sync_chief_mourners_text(mourners: list[FuneralNoticeMourner]) -> str:
    lines = []
    for m in mourners:
        label = " ".join(x for x in [m.relation, m.name] if x).strip()
        if label:
            lines.append(label)
    return "\n".join(lines)


def _replace_mourners(
    db: Session,
    notice: FuneralNotice,
    payload: list[MournerPayload] | None,
) -> list[FuneralNoticeMourner]:
    """요청에 mourners가 오면 전체 교체. None이면 기존 유지."""
    if payload is None:
        return _list_mourners(db, notice.id)

    existing = {m.id: m for m in _list_mourners(db, notice.id)}
    keep_ids: set[int] = set()
    result: list[FuneralNoticeMourner] = []

    for idx, item in enumerate(payload):
        name = (item.name or "").strip()
        if not name:
            continue
        mid = item.id
        row = existing.get(mid) if mid else None
        if row is None:
            row = FuneralNoticeMourner(
                notice_id=notice.id,
                room_id=notice.room_id,
                name=name,
                created_at=datetime.utcnow(),
            )
            db.add(row)
        else:
            keep_ids.add(row.id)
            row.name = name

        row.relation = (item.relation or "").strip() or None
        row.bank_name = (item.bank_name or "").strip() or None
        row.account_number = (item.account_number or "").strip() or None
        row.account_holder = (item.account_holder or "").strip() or None
        row.sort_order = item.sort_order if item.sort_order is not None else idx
        row.updated_at = datetime.utcnow()
        result.append(row)

    for mid, row in existing.items():
        if mid not in keep_ids and row not in result:
            db.delete(row)

    db.flush()
    # refresh ids for new rows
    synced = _list_mourners(db, notice.id)
    notice.chief_mourners = _sync_chief_mourners_text(synced) or notice.chief_mourners
    return synced


def _get_or_create(db: Session, room: MemorialRoom) -> FuneralNotice:
    notice = db.query(FuneralNotice).filter(FuneralNotice.room_id == room.id).first()
    if notice:
        return notice

    deceased_name = None
    birth_date = None
    death_date = None
    age_text = None
    if room.deceased_id:
        try:
            from app.models.deceased import Deceased
            dec = db.query(Deceased).filter(Deceased.id == room.deceased_id).first()
            if dec:
                deceased_name = dec.name
                birth_date = str(dec.birth_date) if dec.birth_date else None
                death_date = str(dec.death_date) if dec.death_date else None
                if birth_date and death_date:
                    try:
                        by = int(birth_date[:4])
                        dy = int(death_date[:4])
                        age = dy - by + 1
                        if 1 <= age <= 150:
                            age_text = f"향년 {age}세"
                    except Exception:
                        pass
        except Exception:
            pass

    notice = FuneralNotice(
        room_id=room.id,
        deceased_name=deceased_name or room.title,
        birth_date=birth_date,
        death_date=death_date,
        age_text=age_text,
        notice_message="일일이 한분한분 연락드리지 못함에 널리 혜량해 주시길 바랍니다.",
        is_published=False,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    db.add(notice)
    db.commit()
    db.refresh(notice)
    return notice


# ── 목록 API (경로 충돌 방지: /api/funeral-notices/*) ──────────────

@router.post("/api/funeral-notices")
def create_funeral_notice(
    body: CreateFuneralNoticePayload,
    db: Session = Depends(get_db),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
):
    """
    신규 부고장 등록 — 추모관 검색 없이 부고 정보만으로 작성.
    내부적으로 추모관을 자동 생성(또는 linkRoomId로 기존 방 연결) 후 부고를 저장한다.
    """
    user_id = _resolve_editor_user_id(credentials, body.resolved_actor_user_id())
    user = db.query(User).filter(User.id == user_id).first()
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="관리자만 신규 부고를 등록할 수 있습니다.")

    deceased = (body.deceased_name or "").strip()
    if not deceased:
        raise HTTPException(status_code=422, detail="고인 성함은 필수입니다.")

    owner = _resolve_owner_user(db, body.resolved_owner_user_id(), user_id)

    room: MemorialRoom | None = None
    link_id = body.link_room_id
    if link_id:
        room = db.query(MemorialRoom).filter(MemorialRoom.id == int(link_id)).first()
        if not room:
            raise HTTPException(status_code=404, detail="연결할 추모관을 찾을 수 없습니다.")
        existing = db.query(FuneralNotice).filter(FuneralNotice.room_id == room.id).first()
        if existing:
            raise HTTPException(
                status_code=409,
                detail=f"이미 부고장이 있는 추모관입니다 (방 #{room.id}). 수정 화면을 이용하세요.",
            )
        # 연결 시에도 소유자를 지정 사용자로 맞춤 → 나의 부고 노출
        _apply_room_owner(db, room, owner)
    else:
        title = (body.room_title or "").strip() or f"故 {deceased} 부고"

        def _parse_notice_date(s: str | None):
            if not s:
                return None
            raw = s.strip()
            for fmt in ("%Y-%m-%d", "%Y%m%d", "%Y.%m.%d"):
                try:
                    return datetime.strptime(raw, fmt).date()
                except Exception:
                    pass
            return None

        dec = Deceased(
            name=deceased,
            birth_date=_parse_notice_date(body.birth_date),
            death_date=_parse_notice_date(body.death_date),
            owner_id=owner.id,
        )
        db.add(dec)
        db.flush()

        room = MemorialRoom(
            title=title[:100],
            memorial_name=f"故 {deceased}",
            description=None,
            owner_user_id=owner.id,
            deceased_id=dec.id,
            is_public=False,
            is_active=True,
            created_at=datetime.utcnow(),
            columbarium_name=None,
            columbarium_kind=None,
            columbarium_zone=None,
            columbarium_floor=None,
            columbarium_row=None,
            columbarium_col=None,
        )
        db.add(room)
        db.flush()

    notice = FuneralNotice(
        room_id=room.id,
        deceased_name=deceased,
        birth_date=(body.birth_date or "").strip() or None,
        age_text=(body.age_text or "").strip() or None,
        death_date=(body.death_date or "").strip() or None,
        death_place=(body.death_place or "").strip() or None,
        funeral_hall_name=(body.funeral_hall_name or "").strip() or None,
        funeral_hall_address=(body.funeral_hall_address or "").strip() or None,
        funeral_hall_phone=(body.funeral_hall_phone or "").strip() or None,
        parlor_info=(body.parlor_info or "").strip() or None,
        funeral_datetime=(body.funeral_datetime or "").strip() or None,
        burial_info=(body.burial_info or "").strip() or None,
        notice_message=(body.notice_message or "").strip()
        or "일일이 한분한분 연락드리지 못함에 널리 혜량해 주시길 바랍니다.",
        contact_name=(body.contact_name or "").strip() or None,
        contact_phone=(body.contact_phone or "").strip() or None,
        is_published=bool(body.is_published) if body.is_published is not None else False,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    db.add(notice)
    db.flush()

    if body.mourners is not None:
        _replace_mourners(db, notice, body.mourners)
    elif body.chief_mourners:
        notice.chief_mourners = body.chief_mourners.strip() or None

    db.commit()
    db.refresh(notice)
    data = serialize_notice(notice, db, include_accounts=True)
    data["room_title"] = room.title
    data["notice_url"] = f"/memorial/{room.id}/notice"
    data["created_room"] = link_id is None
    data.update(_owner_display(db, room.owner_user_id))
    return data


@router.post("/api/funeral-notices/parse")
def parse_and_optionally_save_funeral_notice(
    body: ParseFuneralNoticePayload,
    db: Session = Depends(get_db),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
):
    """
    카톡·문자 부고 문구 분석.
    - 기본: 필드만 반환 (관리자 폼 채우기)
    - saveAsDraft=true: 분석 결과로 부고 초안(또는 공개) 생성·저장
    """
    user_id = _resolve_editor_user_id(credentials, body.resolved_actor_user_id())
    user = db.query(User).filter(User.id == user_id).first()
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="관리자만 부고 문구를 분석·등록할 수 있습니다.")

    parsed = parse_funeral_notice_text(body.text)
    fields = parsed.get("fields") or {}

    if not body.save_as_draft:
        return {"parsed": parsed, "saved": None}

    deceased = (fields.get("deceased_name") or "").strip()
    if not deceased:
        raise HTTPException(
            status_code=422,
            detail="분석 결과에 고인 성함이 없습니다. 문구를 확인하거나 수동 입력 후 저장하세요.",
        )

    create_body = CreateFuneralNoticePayload(
        deceased_name=deceased,
        birth_date=fields.get("birth_date"),
        age_text=fields.get("age_text"),
        death_date=fields.get("death_date"),
        death_place=fields.get("death_place"),
        funeral_hall_name=fields.get("funeral_hall_name"),
        funeral_hall_address=fields.get("funeral_hall_address"),
        funeral_hall_phone=fields.get("funeral_hall_phone"),
        parlor_info=fields.get("parlor_info"),
        funeral_datetime=fields.get("funeral_datetime"),
        burial_info=fields.get("burial_info"),
        notice_message=fields.get("notice_message"),
        contact_name=fields.get("contact_name"),
        contact_phone=fields.get("contact_phone"),
        chief_mourners=fields.get("chief_mourners"),
        mourners=[MournerPayload(**m) for m in (fields.get("mourners") or []) if m.get("name")],
        is_published=bool(body.is_published),
        ownerUserId=body.resolved_owner_user_id(),
        actorUserId=user_id,
        room_title=f"故 {deceased} 부고",
    )
    saved = create_funeral_notice(create_body, db=db, credentials=credentials)
    return {"parsed": parsed, "saved": saved}


@router.get("/api/funeral-notices/mine")
def list_my_funeral_notices(
    db: Session = Depends(get_db),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    actor_user_id: Optional[int] = Query(None, alias="actorUserId"),
):
    """내가 소유한 추모관의 부고 내역"""
    user_id = _resolve_editor_user_id(credentials, actor_user_id)
    rooms = (
        db.query(MemorialRoom)
        .filter(MemorialRoom.owner_user_id == user_id, MemorialRoom.is_active == True)  # noqa: E712
        .order_by(MemorialRoom.id.desc())
        .all()
    )
    room_map = {r.id: r for r in rooms}
    if not room_map:
        return []

    notices = (
        db.query(FuneralNotice)
        .filter(FuneralNotice.room_id.in_(list(room_map.keys())))
        .order_by(FuneralNotice.updated_at.desc())
        .all()
    )
    out = []
    for n in notices:
        room = room_map.get(n.room_id)
        item = serialize_notice(n, db, include_accounts=True)
        item["room_title"] = getattr(room, "title", None) or getattr(room, "memorial_name", None)
        item["notice_url"] = f"/memorial/{n.room_id}/notice"
        out.append(item)
    return out


@router.get("/api/funeral-notices/admin")
def list_admin_funeral_notices(
    q: str = Query(""),
    published: str = Query("all"),  # all | yes | no
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    actor_user_id: Optional[int] = Query(None, alias="actorUserId"),
):
    """관리자 부고장 목록"""
    # JWT admin 우선, 없으면 actor가 admin인지 확인
    admin_user = None
    if credentials and credentials.credentials:
        try:
            admin_user = _require_admin_user(credentials, db)
        except HTTPException:
            admin_user = None
    if admin_user is None:
        uid = _resolve_editor_user_id(credentials, actor_user_id)
        user = db.query(User).filter(User.id == uid).first()
        if not _is_admin(user):
            raise HTTPException(status_code=403, detail="관리자 권한이 필요합니다.")

    query = db.query(FuneralNotice).order_by(FuneralNotice.updated_at.desc())
    query = apply_dt_range(query, FuneralNotice.created_at, date_from, date_to)
    if published == "yes":
        query = query.filter(FuneralNotice.is_published == True)  # noqa: E712
    elif published == "no":
        query = query.filter(FuneralNotice.is_published == False)  # noqa: E712

    keyword = (q or "").strip()
    if keyword:
        like = f"%{keyword}%"
        query = query.filter(
            (FuneralNotice.deceased_name.like(like))
            | (FuneralNotice.funeral_hall_name.like(like))
            | (FuneralNotice.contact_name.like(like))
        )

    notices = query.limit(300).all()
    room_ids = list({n.room_id for n in notices})
    rooms = (
        db.query(MemorialRoom).filter(MemorialRoom.id.in_(room_ids)).all()
        if room_ids else []
    )
    room_map = {r.id: r for r in rooms}

    out = []
    for n in notices:
        room = room_map.get(n.room_id)
        item = serialize_notice(n, db, include_accounts=True)
        item["room_title"] = getattr(room, "title", None) if room else None
        item["room_is_active"] = bool(getattr(room, "is_active", False)) if room else False
        item.update(_owner_display(db, getattr(room, "owner_user_id", None) if room else None))
        out.append(item)
    return out


# ── 추모관별 부고장 ──────────────────────────────────────────────

@router.get("/api/memorial-rooms/{room_id}/funeral-notice/public")
def get_funeral_notice_public(
    room_id: int,
    mourner_id: Optional[int] = Query(None, alias="mournerId"),
    db: Session = Depends(get_db),
):
    """공개 부고장 — 게시된 경우만. mournerId 있으면 해당 상주 계좌 노출."""
    notice = (
        db.query(FuneralNotice)
        .filter(FuneralNotice.room_id == room_id, FuneralNotice.is_published == True)  # noqa: E712
        .first()
    )
    if not notice:
        raise HTTPException(status_code=404, detail="공개된 부고장이 없습니다.")
    # 공개 부고장: 상주 전원 계좌 노출 (부의금 — 방문자가 선택·복사)
    data = serialize_notice(
        notice,
        db,
        include_mourners=True,
        include_accounts=True,
        selected_mourner_id=mourner_id,
    )
    if mourner_id and not data.get("selected_mourner"):
        raise HTTPException(status_code=404, detail="해당 상주를 찾을 수 없습니다.")
    return data


@router.get("/api/memorial-rooms/{room_id}/funeral-notice")
def get_funeral_notice_edit(
    room_id: int,
    db: Session = Depends(get_db),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    actor_user_id: Optional[int] = Query(None, alias="actorUserId"),
):
    user_id = _resolve_editor_user_id(credentials, actor_user_id)
    room = _require_room_editor(db, room_id, user_id)
    notice = _get_or_create(db, room)
    data = serialize_notice(notice, db, include_accounts=True)
    data.update(_owner_display(db, room.owner_user_id))
    return data


@router.put("/api/memorial-rooms/{room_id}/funeral-notice")
def upsert_funeral_notice(
    room_id: int,
    body: FuneralNoticePayload,
    db: Session = Depends(get_db),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    actor_user_id: Optional[int] = Query(None, alias="actorUserId"),
):
    user_id = _resolve_editor_user_id(
        credentials,
        body.resolved_actor_user_id() or actor_user_id,
    )
    room = _require_room_editor(db, room_id, user_id)
    notice = _get_or_create(db, room)

    raw = body.model_dump(exclude_unset=True)
    mourners_in_payload = "mourners" in raw
    mourners_payload = raw.pop("mourners", None)
    raw.pop("actor_user_id", None)
    raw.pop("actorUserId", None)
    raw.pop("owner_user_id", None)
    raw.pop("ownerUserId", None)

    for key, value in raw.items():
        if isinstance(value, str):
            value = value.strip() or None
        if hasattr(notice, key):
            setattr(notice, key, value)

    if mourners_in_payload:
        items = [MournerPayload(**m) if isinstance(m, dict) else m for m in (mourners_payload or [])]
        _replace_mourners(db, notice, items)

    # 관리자만 소유자 변경 → 나의 부고 대상 이관
    owner_id = body.resolved_owner_user_id()
    if owner_id is not None:
        editor = db.query(User).filter(User.id == user_id).first()
        if not _is_admin(editor):
            raise HTTPException(status_code=403, detail="소유자 변경은 관리자만 가능합니다.")
        owner = _resolve_owner_user(db, owner_id, user_id)
        _apply_room_owner(db, room, owner)

    notice.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(notice)
    data = serialize_notice(notice, db, include_accounts=True)
    data.update(_owner_display(db, room.owner_user_id))
    return data
