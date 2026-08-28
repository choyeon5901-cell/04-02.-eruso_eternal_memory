# app/schemas/memorial_room.py

from pydantic import BaseModel

class MemorialRoomCreate(BaseModel):
    title: str
    description: str
    template: str | None = 'classic'

class MemorialRoomResponse(BaseModel):
    id: int
    title: str
    description: str | None = None
    template: str | None = 'classic'
    bgm_url:      str | None = None
    bgm_autoplay: bool | None = True
    bgm_volume:   int | None = 40
    bgm_title:    str | None = None
    is_public:    bool | None = False
    columbarium_name:  str | None = None
    columbarium_kind:  str | None = None
    columbarium_zone:  str | None = None
    columbarium_floor: str | None = None
    columbarium_row:   int | None = None
    columbarium_col:   int | None = None
    # 고인 정보 (선택 포함)
    image_url:            str | None = None
    owner_user_id:        int | None = None
    visitor_message:      str | None = None
    deceased_id:          int | None = None
    deceased_name:        str | None = None
    deceased_birth_date:  str | None = None
    deceased_death_date:  str | None = None
    deceased_biography:   str | None = None
    scheduled_sms_change_count: int | None = 0

    class Config:
        from_attributes = True