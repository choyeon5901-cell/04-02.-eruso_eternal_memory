from typing import Optional, List
import os, subprocess, logging, threading

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.ai_video_asset import AiVideoAsset
from app.models.memorial_room import MemorialRoom

logger = logging.getLogger("eruso.ai_video")

router = APIRouter(
    prefix="/api/assistive/avatar-video",
    tags=["AI Avatar Video"]
)


# =========================
# Pydantic Schemas
# =========================

class AiVideoAssetCreate(BaseModel):
    memorial_room_id: int
    script: Optional[str] = None
    tone:   Optional[str] = "warm"
    consent_checked: Optional[bool] = False


class AiVideoAssetResponse(BaseModel):
    id: int
    memorial_room_id: int
    generated_voice_url: Optional[str] = None
    generated_video_url: Optional[str] = None
    generation_status: str

    class Config:
        from_attributes = True


class GenerateTaskRequest(BaseModel):
    asset_id:   int
    room_title: str
    memories:   str
    keywords:   Optional[str] = ""
    tone:       Optional[str] = "warm"


# =========================
# 배경 영상 생성 헬퍼
# =========================

def _run_video_generation(asset_id: int, prompt: str, db_url: str):
    """백그라운드 스레드: gsk video 생성 후 DB 업데이트"""
    NODE_EXE = r"C:\Users\user\AppData\Roaming\Genspark Claw\bin\node.exe"
    GSK      = r"C:\Users\user\AppData\Roaming\Genspark Claw\bundled-resources\openclaw\node_modules\openclaw\dist\cli.js"
    OUT_DIR  = os.path.join(os.path.dirname(__file__), "..", "..", "uploads", "ai-video")
    os.makedirs(OUT_DIR, exist_ok=True)
    out_path = os.path.join(OUT_DIR, f"memorial_{asset_id}.mp4")

    env = {**os.environ,
           "GENCLAW_ELECTRON_BIN": r"C:\Program Files\Genspark Claw\Genspark Claw.exe",
           "NODE_OPTIONS": "--no-warnings"}
    try:
        logger.info(f"[ai-video] asset={asset_id} 영상 생성 시작")
        result = subprocess.run(
            [NODE_EXE, GSK, "video", prompt,
             "-m", "kling/v3", "-d", "5", "-r", "16:9", "-o", out_path],
            env=env, capture_output=True, text=True, timeout=300
        )
        if result.returncode == 0 and os.path.exists(out_path):
            video_url = f"/uploads/ai-video/memorial_{asset_id}.mp4"
            logger.info(f"[ai-video] asset={asset_id} 완료")
            _update_asset_status(asset_id, db_url, "completed", video_url)
        else:
            raise RuntimeError(result.stderr or "gsk video 실패")
    except Exception as e:
        logger.error(f"[ai-video] asset={asset_id} 실패: {e}")
        _update_asset_status(asset_id, db_url, "failed", None)


def _update_asset_status(asset_id: int, db_url: str, status: str, video_url: Optional[str]):
    try:
        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker
        engine  = create_engine(db_url)
        Sess    = sessionmaker(bind=engine)
        with Sess() as db:
            asset = db.query(AiVideoAsset).filter(AiVideoAsset.id == asset_id).first()
            if asset:
                asset.generation_status = status
                if video_url:
                    asset.generated_video_url = video_url
                db.commit()
    except Exception as e:
        logger.error(f"[ai-video] DB 업데이트 실패: {e}")


def _select_voice_profile(tone: str) -> str:
    profiles = {
        "warm":   "따뜻하고 감성적인 목소리",
        "calm":   "차분하고 안정적인 목소리",
        "formal": "정중하고 격식 있는 목소리",
    }
    return profiles.get(tone, profiles["warm"])


# =========================
# 엔드포인트 (순서 중요: 고정 경로 먼저)
# =========================

@router.post("/generate", response_model=AiVideoAssetResponse)
def generate_avatar_video(
    data: AiVideoAssetCreate,
    db: Session = Depends(get_db),
):
    """추모 영상 생성 작업 등록 (pending 상태로 생성)"""
    room = db.query(MemorialRoom).filter(MemorialRoom.id == data.memorial_room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    if not data.consent_checked:
        raise HTTPException(status_code=400, detail="개인정보 동의가 필요합니다.")
    if not data.script or len(data.script.strip()) < 5:
        raise HTTPException(status_code=400, detail="스크립트가 너무 짧습니다.")

    asset = AiVideoAsset(
        memorial_room_id=data.memorial_room_id,
        generated_voice_url=None,
        generated_video_url=f"/uploads/ai-video/preview_room_{data.memorial_room_id}.mp4",
        generation_status="pending",
        consent_checked=1 if data.consent_checked else 0,
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return asset


@router.post("/generate-task")
def generate_video_task(
    req: GenerateTaskRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """
    gsk video 비동기 영상 생성 시작.
    완료 시 DB generation_status → completed + generated_video_url 업데이트.
    프론트는 /detail/{asset_id} 폴링으로 상태 확인.
    """
    asset = db.query(AiVideoAsset).filter(AiVideoAsset.id == req.asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    tone_map = {"warm": "따뜻하고", "calm": "잔잔하고", "formal": "정중하고"}
    tone_str = tone_map.get(req.tone, "따뜻하고")
    prompt = (
        f"{tone_str} 감동적인 추모 영상. "
        f"제목: {req.room_title}. "
        f"내용: {req.memories[:200]}. "
        f"키워드: {req.keywords}. "
        "국화꽃, 잔잔한 음악, 따뜻한 조명. 추모 분위기."
    )

    from app.db import engine as db_engine
    db_url = str(db_engine.url)

    t = threading.Thread(
        target=_run_video_generation,
        args=(req.asset_id, prompt, db_url),
        daemon=True,
    )
    t.start()

    return {"task_started": True, "asset_id": req.asset_id, "status": "processing"}


@router.get("/detail/{asset_id}", response_model=AiVideoAssetResponse)
def get_avatar_video_detail(
    asset_id: int,
    db: Session = Depends(get_db),
):
    asset = db.query(AiVideoAsset).filter(AiVideoAsset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="AI 추모 영상 정보를 찾을 수 없습니다.")
    return asset


@router.get("/{memorial_room_id}", response_model=List[AiVideoAssetResponse])
def get_avatar_videos(
    memorial_room_id: int,
    db: Session = Depends(get_db),
):
    room = db.query(MemorialRoom).filter(MemorialRoom.id == memorial_room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    assets = db.query(AiVideoAsset).filter(
        AiVideoAsset.memorial_room_id == memorial_room_id
    ).order_by(AiVideoAsset.id.desc()).all()
    return assets


@router.patch("/{asset_id}/complete", response_model=AiVideoAssetResponse)
def complete_avatar_video(
    asset_id: int,
    generated_video_url: str,
    db: Session = Depends(get_db),
):
    asset = db.query(AiVideoAsset).filter(AiVideoAsset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="AI 추모 영상 정보를 찾을 수 없습니다.")
    asset.generated_video_url = generated_video_url
    asset.generation_status   = "completed"
    db.commit()
    db.refresh(asset)
    return asset


@router.patch("/{asset_id}/fail", response_model=AiVideoAssetResponse)
def fail_avatar_video(
    asset_id: int,
    db: Session = Depends(get_db),
):
    asset = db.query(AiVideoAsset).filter(AiVideoAsset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="AI 추모 영상 정보를 찾을 수 없습니다.")
    asset.generation_status = "failed"
    db.commit()
    db.refresh(asset)
    return asset
