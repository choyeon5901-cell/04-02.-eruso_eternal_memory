from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import deferred, relationship

from app.db import Base

class MemorialRoom(Base):
    __tablename__ = "memorial_rooms"

    id = Column(Integer, primary_key=True, index=True)
    title              = Column(String(100))
    memorial_name      = Column(Text, nullable=True)     # 추모관 부제목 (감성 문구)
    description        = Column(String(200), nullable=True)  # 공개화면 좌측 소개 (최대 200자)
    middle_description = Column(Text, nullable=True)     # 날짜·금언 (HERO 서브텍스트)
    image_url          = Column(String(500), nullable=True)   # 고인 사진 (하위호환)
    bg_image_url       = Column(String(500), nullable=True)   # 배경 이미지 (커스텀 업로드)
    owner_user_id = Column(Integer, nullable=True, index=True)
    visitor_message = Column(String(1000), nullable=True)
    template = Column(String(32), default='classic', nullable=False)  # public template id

    # 배경음악 (레거시 단일 필드 + 플레이리스트 설정)
    bgm_url      = Column(String(500), nullable=True)   # 호환: 현재/대표 곡 URL
    bgm_autoplay = Column(Boolean, default=True)         # 공개 추모관 진입 시 자동재생
    bgm_volume   = Column(Integer, default=40)           # 0~100
    bgm_title    = Column(String(200), nullable=True)    # 호환: 현재/대표 곡 제목
    # deferred: 마이그레이션 025 미적용 시에도 memorial_rooms SELECT(로그인 등)가 깨지지 않음
    bgm_playback_mode = deferred(
        Column(String(20), nullable=False, default="sequential")
    )  # sequential|random|selected
    bgm_selected_track_id = deferred(Column(Integer, nullable=True))

    bgm_tracks = relationship(
        "MemorialRoomBgmTrack",
        back_populates="room",
        cascade="all, delete-orphan",
        order_by="MemorialRoomBgmTrack.sort_order",
    )

    bg_videos = relationship(
        "MemorialRoomBgVideo",
        back_populates="room",
        cascade="all, delete-orphan",
        order_by="MemorialRoomBgVideo.sort_order",
    )

    # 배경영상 (bg_video_*) — 활성 클립 미러(공개관 호환)
    bg_video_url         = Column(String(500), nullable=True)
    bg_video_poster_url  = Column(String(500), nullable=True)
    bg_video_duration    = Column(String(20),  nullable=True)   # 초 단위 소수 문자열
    bg_video_size_bytes  = Column(Integer,     nullable=True)
    bg_video_uploaded_at = Column(DateTime,    nullable=True)
    bg_video_status      = Column(String(20),  nullable=False, default="none")
    # bg_video_status: none | processing | ready | failed
    bg_hero_type         = Column(String(10),  nullable=False, default="image")
    # bg_hero_type: image | video

    # 고인 사진 스타일 프리셋 id (morning-mist | misty-veil | ink-wash | aurora-silk)
    portrait_style = Column(String(50), nullable=False, default="morning-mist")

    # 홈 레이아웃 템플릿 — monument(기본) | gallery | cathedral | funeral 에디션 id
    home_layout = Column(String(50), nullable=False, default="monument")

    # 추모 행위 누적 (공개 추모관 촛불·향·꽃)
    tribute_candle_count  = Column(Integer, nullable=False, default=0)
    tribute_incense_count = Column(Integer, nullable=False, default=0)
    tribute_flower_count  = Column(Integer, nullable=False, default=0)
    # deferred: 마이그레이션 030 미적용 시 SELECT * 깨짐 방지
    visit_count = deferred(Column(Integer, nullable=False, default=0))

    # 최근 제사당 입장코드 (일촌 알림 표시·게스트 딥링크용)
    last_jesa_room_code = Column(String(16), nullable=True)
    last_jesa_service_type = Column(String(20), nullable=True)

    is_public = Column(Boolean, nullable=False, default=False)  # True=비로그인 게이트 없이 바로 입장

    # 봉안당 안치 — 추모관의 속성이 아니라 추모공원 시설의 현재 칸.
    # 추모관은 삭제 전까지 유지. 안치는 공원에 봉안당을 설치한 뒤 연계·동기화한다.
    # 지금은 관리자가 칸을 저장한 현재 위치만 이 컬럼에 둔다.
    columbarium_name = Column(String(100), nullable=True)   # 봉안당명
    columbarium_kind = Column(String(50), nullable=True)    # 구분 (봉안당/납골당/추모공원 등)
    columbarium_zone = Column(String(8), nullable=True)     # 동 (A/B/C)
    columbarium_floor = Column(String(8), nullable=True)    # 층 (1/2/3)
    # deferred: 038 미적용 시 SELECT * 깨짐 방지
    columbarium_row = deferred(Column(Integer, nullable=True))  # 행 1~N
    columbarium_col = deferred(Column(Integer, nullable=True))  # 열 1~N

    is_active = Column(Boolean, nullable=False, default=True)
    deleted_at = Column(DateTime, nullable=True)
    deleted_by_user_id = Column(Integer, nullable=True)

    deceased_id = Column(Integer, ForeignKey("deceased.id"))

    created_at = Column(DateTime, default=datetime.utcnow)

    deceased = relationship("Deceased", back_populates="memorial_rooms")
    messages = relationship("Message", back_populates="memorial_room")
    media_items = relationship("Media", back_populates="memorial_room")
