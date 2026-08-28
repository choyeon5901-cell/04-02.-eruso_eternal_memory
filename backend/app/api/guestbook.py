# backend/app/api/guestbook.py
# 공개 추모관 방명록 CRUD + 음성 추모록 STT (남녀노소)

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel, validator
from sqlalchemy import Column, DateTime, Integer, String, Text
from sqlalchemy.orm import Session

from app.db import Base, get_db, engine
from app.models.memorial_room import MemorialRoom
from app.services.guestbook_stt import (
    ALLOWED_AUDIO_EXT,
    MAX_AUDIO_BYTES,
    transcribe_guestbook_audio,
)
from app.services.memorial_ai import analyze_memorial_text
from app.services.pricing.usage_gate_service import enforce_usage_gate

# ── 모델 (자동 테이블 생성) ──────────────────────────────────────
class GuestbookMessage(Base):
    __tablename__ = "guestbook_messages"

    id            = Column(Integer, primary_key=True, index=True)
    room_id       = Column(Integer, index=True, nullable=False)
    guest_name    = Column(String(50), nullable=False)          # 작성자 이름
    message       = Column(Text, nullable=False)
    relationship  = Column(String(30), nullable=True)           # 관계 (친구, 동료, 가족…)
    created_at    = Column(DateTime, default=datetime.utcnow)
    # 관리자 삭제용
    deleted_at    = Column(DateTime, nullable=True)

Base.metadata.create_all(bind=engine, tables=[GuestbookMessage.__table__])

# ── 스키마 ───────────────────────────────────────────────────────
class GuestbookCreateRequest(BaseModel):
    guest_name:   str
    message:      str
    relationship: Optional[str] = None

    @validator("guest_name")
    def name_not_empty(cls, v):
        v = v.strip()
        if not v:
            raise ValueError("이름을 입력해 주세요.")
        if len(v) > 50:
            raise ValueError("이름은 50자 이내로 입력해 주세요.")
        return v

    @validator("message")
    def message_not_empty(cls, v):
        v = v.strip()
        if not v:
            raise ValueError("추모 메시지를 입력해 주세요.")
        if len(v) > 1000:
            raise ValueError("메시지는 1000자 이내로 입력해 주세요.")
        return v

class GuestbookMessageOut(BaseModel):
    id:           int
    room_id:      int
    guest_name:   str
    message:      str
    relationship: Optional[str]
    created_at:   str

    class Config:
        from_attributes = True

# ── 라우터 ───────────────────────────────────────────────────────
router = APIRouter(prefix="/api/memorial-rooms", tags=["guestbook"])


def _to_out(msg: GuestbookMessage) -> GuestbookMessageOut:
    return GuestbookMessageOut(
        id=msg.id,
        room_id=msg.room_id,
        guest_name=msg.guest_name,
        message=msg.message,
        relationship=msg.relationship,
        created_at=msg.created_at.strftime("%Y-%m-%d %H:%M") if msg.created_at else "",
    )


@router.get("/{room_id}/guestbook", response_model=list[GuestbookMessageOut])
def list_messages(room_id: int, db: Session = Depends(get_db)):
    """공개 추모관 방명록 목록 (비로그인 접근 가능)"""
    rows = (
        db.query(GuestbookMessage)
        .filter(
            GuestbookMessage.room_id   == room_id,
            GuestbookMessage.deleted_at == None,   # noqa: E711
        )
        .order_by(GuestbookMessage.created_at.desc())
        .all()
    )
    return [_to_out(r) for r in rows]


@router.post(
    "/{room_id}/guestbook",
    response_model=GuestbookMessageOut,
    status_code=status.HTTP_201_CREATED,
)
def create_message(
    room_id: int,
    body: GuestbookCreateRequest,
    db: Session = Depends(get_db),
):
    """추모 메시지 등록 (비로그인 게스트 가능) — 한도는 추모관 소유자 요금제 기준"""
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    if not room.owner_user_id:
        raise HTTPException(status_code=400, detail="추모관 소유자를 확인할 수 없습니다.")

    enforce_usage_gate(
        db,
        user_id=int(room.owner_user_id),
        memorial_id=room_id,
        action="GUESTBOOK_POST",
        confirm=False,
    )

    msg = GuestbookMessage(
        room_id=room_id,
        guest_name=body.guest_name.strip(),
        message=body.message.strip(),
        relationship=(body.relationship or "").strip() or None,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return _to_out(msg)


@router.post("/{room_id}/guestbook/voice")
async def create_voice_message_draft(
    room_id: int,
    audio: UploadFile = File(..., description="추모록 음성 파일 (webm/wav/mp3/m4a)"),
    guest_name: str = Form(""),
    relationship: Optional[str] = Form(None),
    speaker_profile: str = Form("auto", description="auto|child|adult_f|adult_m|elderly"),
    speech_rate: str = Form(""),
    save: bool = Form(False, description="True면 STT 결과를 추모록에 바로 저장"),
    analyze_nlp: bool = Form(True),
    db: Session = Depends(get_db),
):
    """
    추모록 음성 업로드 → 남녀노소 적응형 STT → 초안(또는 저장).

    기본은 초안만 반환합니다. save=true 이고 guest_name이 있으면 방명록에 등록합니다.
    """
    profile = (speaker_profile or "auto").strip().lower()
    if profile not in {"auto", "child", "adult_f", "adult_m", "elderly"}:
        raise HTTPException(status_code=400, detail="speaker_profile 값이 올바르지 않습니다.")

    filename = audio.filename or "audio.webm"
    ext = ("." + filename.rsplit(".", 1)[-1].lower()) if "." in filename else ""
    if ext and ext not in ALLOWED_AUDIO_EXT:
        raise HTTPException(
            status_code=400,
            detail=f"지원하지 않는 오디오 형식입니다. 허용: {', '.join(sorted(ALLOWED_AUDIO_EXT))}",
        )

    data = await audio.read()
    if not data:
        raise HTTPException(status_code=400, detail="빈 오디오 파일입니다.")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=400, detail="오디오는 25MB 이하여야 합니다.")

    try:
        stt = transcribe_guestbook_audio(
            audio_bytes=data,
            audio_filename=filename,
            speaker_profile=profile,  # type: ignore[arg-type]
            speech_rate=speech_rate,
            persist_upload=True,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"음성 인식에 실패했습니다: {exc}") from exc

    draft = (stt.normalized_text or stt.transcript or "").strip()
    if not draft:
        raise HTTPException(
            status_code=422,
            detail="음성을 인식하지 못했습니다. 다시 말씀해 주시거나 텍스트로 작성해 주세요.",
        )

    nlp = analyze_memorial_text(draft) if analyze_nlp else None

    saved_out = None
    if save:
        name = (guest_name or "").strip()
        if not name:
            raise HTTPException(status_code=400, detail="저장하려면 guest_name이 필요합니다.")
        room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
        if not room:
            raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
        if not room.owner_user_id:
            raise HTTPException(status_code=400, detail="추모관 소유자를 확인할 수 없습니다.")
        enforce_usage_gate(
            db,
            user_id=int(room.owner_user_id),
            memorial_id=room_id,
            action="GUESTBOOK_POST",
            confirm=False,
        )
        if len(draft) > 1000:
            draft = draft[:1000]
        msg = GuestbookMessage(
            room_id=room_id,
            guest_name=name[:50],
            message=draft,
            relationship=(relationship or "").strip() or None,
        )
        db.add(msg)
        db.commit()
        db.refresh(msg)
        saved_out = _to_out(msg)

    return {
        "room_id": room_id,
        "draft_message": draft,
        "transcript": stt.transcript,
        "normalized_text": stt.normalized_text,
        "confidence": stt.confidence,
        "speaker_profile": stt.speaker_profile,
        "speaker_profile_source": stt.speaker_profile_source,
        "model_used": stt.model_used,
        "backend": stt.backend,
        "lexicon_version": getattr(stt, "lexicon_version", ""),
        "audio_url": stt.audio_url,
        "corrections": stt.corrections,
        "accessibility_notes": stt.accessibility_notes,
        "nlp": nlp,
        "saved": saved_out is not None,
        "guestbook": saved_out,
    }


@router.delete("/{room_id}/guestbook/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_message(room_id: int, message_id: int, db: Session = Depends(get_db)):
    """메시지 소프트 삭제 (관리자 전용 — 추후 인증 강화 가능)"""
    msg = db.query(GuestbookMessage).filter(
        GuestbookMessage.id      == message_id,
        GuestbookMessage.room_id == room_id,
    ).first()
    if not msg:
        raise HTTPException(status_code=404, detail="메시지를 찾을 수 없습니다.")
    msg.deleted_at = datetime.utcnow()
    db.commit()
