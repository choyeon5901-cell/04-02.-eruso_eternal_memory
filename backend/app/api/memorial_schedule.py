"""
추모 일정 CRUD API
- GET  /api/memorial-schedules?room_id=&current_user_id=&current_user_role=
- POST /api/memorial-schedules
- DELETE /api/memorial-schedules/{schedule_id}
"""
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import Column, DateTime, Integer, String, Text
from sqlalchemy.orm import Session

from app.db import Base, get_db
from app.models.memorial_room import MemorialRoom


class MemorialSchedule(Base):
    __tablename__ = "memorial_schedules"

    id            = Column(Integer, primary_key=True, index=True)
    memorial_room_id = Column(Integer, nullable=False, index=True)
    title         = Column(String(200), nullable=False)
    schedule_type = Column(String(50),  default="기일/추모행사")
    schedule_at   = Column(DateTime,    nullable=False)
    location      = Column(String(300), nullable=True)
    memo          = Column(Text,        nullable=True)
    status        = Column(String(30),  default="planned")
    created_at    = Column(DateTime,    default=datetime.utcnow)


class MemorialScheduleCreate(BaseModel):
    room_id:           Optional[int] = None
    memorial_room_id:  Optional[int] = None
    title:             str
    schedule_type:     str = "기일/추모행사"
    schedule_at:       datetime
    location:          str = ""
    memo:              str = ""
    current_user_id:   Optional[int] = None
    current_user_role: str = "user"


def serialize_schedule(item: MemorialSchedule) -> dict:
    return {
        "id":               item.id,
        "memorial_room_id": item.memorial_room_id,
        "title":            item.title,
        "schedule_type":    item.schedule_type,
        "schedule_at":      item.schedule_at.isoformat() if item.schedule_at else None,
        "location":         item.location,
        "memo":             item.memo,
        "status":           item.status,
        "created_at":       item.created_at.isoformat() if item.created_at else None,
    }


def get_authorized_room(
    db: Session,
    room_id: int,
    current_user_id: int | None,
    current_user_role: str,
) -> MemorialRoom:
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모공간을 찾을 수 없습니다.")
    if current_user_role != "admin" and room.owner_user_id != current_user_id:
        raise HTTPException(status_code=403, detail="해당 추모공간의 일정 접근 권한이 없습니다.")
    return room


router = APIRouter(prefix="/api/memorial-schedules", tags=["MemorialSchedules"])


@router.get("")
def list_memorial_schedules(
    room_id:           int       = Query(...),
    current_user_id:   int | None = Query(None),
    current_user_role: str       = Query("user"),
    db: Session = Depends(get_db),
):
    get_authorized_room(db, room_id, current_user_id, current_user_role)
    items = (
        db.query(MemorialSchedule)
        .filter(MemorialSchedule.memorial_room_id == room_id)
        .order_by(MemorialSchedule.schedule_at.asc(), MemorialSchedule.id.desc())
        .all()
    )
    return [serialize_schedule(item) for item in items]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_memorial_schedule(
    payload: MemorialScheduleCreate,
    db: Session = Depends(get_db),
):
    room_id = payload.memorial_room_id or payload.room_id
    if not room_id:
        raise HTTPException(status_code=400, detail="room_id가 필요합니다.")
    get_authorized_room(db, room_id, payload.current_user_id, payload.current_user_role)

    item = MemorialSchedule(
        memorial_room_id = room_id,
        title            = payload.title.strip(),
        schedule_type    = payload.schedule_type.strip() or "기일/추모행사",
        schedule_at      = payload.schedule_at,
        location         = payload.location.strip() or None,
        memo             = payload.memo.strip() or None,
        status           = "planned",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_schedule(item)


@router.delete("/{schedule_id}", status_code=status.HTTP_200_OK)
def delete_memorial_schedule(
    schedule_id:       int,
    current_user_id:   int | None = Query(None),
    current_user_role: str        = Query("user"),
    db: Session = Depends(get_db),
):
    item = db.query(MemorialSchedule).filter(MemorialSchedule.id == schedule_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="일정을 찾을 수 없습니다.")
    get_authorized_room(db, item.memorial_room_id, current_user_id, current_user_role)
    db.delete(item)
    db.commit()
    return {"message": "일정이 삭제되었습니다.", "id": schedule_id}
