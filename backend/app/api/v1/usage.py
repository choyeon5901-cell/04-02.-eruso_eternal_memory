# =============================================================
# eruso eternal memory — 사용량 게이트 API v1
# app/api/v1/usage.py
# 2026-07-04
#
# 엔드포인트:
#   GET  /api/v1/memorials/{room_id}/usage          → 사용량 요약 조회
#   POST /api/v1/memorials/{room_id}/photos/gate    → 사진 업로드 전 게이트 확인
#   POST /api/v1/memorials/{room_id}/guestbook/gate → 방명록 등록 전 게이트 확인
#   POST /api/v1/memorial/gate/create               → 추모관 생성 전 게이트 확인
#
# 동작 흐름 (프론트엔드):
#   1) 작업 전 gate 엔드포인트 호출 (confirm=False)
#   2) 200 → 한도 이내, 바로 실제 업로드 진행
#   3) 402 → POINT_CONFIRM_REQUIRED, 모달 표시 후 confirm=True 재호출
#   4) 403 → USAGE_LIMIT_EXCEEDED, 요금제 업그레이드 안내
#   5) 422 → POINTS_INSUFFICIENT, 포인트 충전 안내
# =============================================================
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db import get_db
from app.services.jwt_service import get_current_user_id
from app.services.pricing.usage_gate_service import (
    UsageLimitError,
    PointConfirmRequired,
    SubscriptionExpiredError,
    check_and_consume,
    gate_error_to_http,
    get_usage_summary,
)
from app.services.pricing.points_service import PointsInsufficientError

router = APIRouter(prefix="/api/v1", tags=["usage-gate"])


# ----------------------------------------------------------
# 공통 요청/응답 스키마
# ----------------------------------------------------------
class GateRequest(BaseModel):
    confirm: bool = False          # True = 포인트 차감 동의 후 재요청
    entity_id: int | None = None   # 감사로그용 (사진 ID, 방명록 ID 등)


class GateResponse(BaseModel):
    ok: bool
    charged: bool = False
    cost: int | None = None
    plan_code: str | None = None
    message: str | None = None


# ----------------------------------------------------------
# GET /api/v1/memorials/{room_id}/usage
# ----------------------------------------------------------
@router.get("/memorials/{room_id}/usage")
def get_memorial_usage(
    room_id: int,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """
    단일 추모관의 현재 사용량 + 요금제 한도 요약.
    프론트가 업로드 전 한도를 미리 확인하는 데 사용.
    """
    return get_usage_summary(db, user_id, room_id)


# ----------------------------------------------------------
# POST /api/v1/memorials/{room_id}/photos/gate
# ----------------------------------------------------------
@router.post(
    "/memorials/{room_id}/photos/gate",
    response_model=GateResponse,
    responses={
        200: {"description": "한도 이내 (무료 소비 또는 포인트 차감 완료)"},
        402: {"description": "POINT_CONFIRM_REQUIRED — 확인 모달 필요"},
        403: {"description": "USAGE_LIMIT_EXCEEDED — 요금제 업그레이드 필요"},
        422: {"description": "POINTS_INSUFFICIENT — 포인트 충전 필요"},
    },
)
def photo_upload_gate(
    room_id: int,
    body: GateRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """
    사진 업로드 전 한도 체크 + (confirm=True 시) 포인트 자동 차감.

    - 한도 이내: {"ok": true, "charged": false}
    - 초과 + confirm=False: HTTP 402 + 차감 예정 포인트 안내
    - 초과 + confirm=True: 포인트 차감 후 {"ok": true, "charged": true, "cost": 50}
    - 잔액 부족: HTTP 422
    - 절대 한도 초과: HTTP 403
    """
    try:
        result = check_and_consume(
            db,
            user_id=user_id,
            memorial_id=room_id,
            action="PHOTO_UPLOAD",
            confirm=body.confirm,
            entity_id=body.entity_id,
        )
        db.commit()
        return GateResponse(
            ok=True,
            charged=result.get("charged", False),
            cost=result.get("cost"),
            plan_code=result.get("plan_code"),
            message="사진 업로드 가능합니다.",
        )
    except (UsageLimitError, PointConfirmRequired, PointsInsufficientError, SubscriptionExpiredError) as e:
        db.rollback()
        raise gate_error_to_http(e)
    except Exception as e:
        db.rollback()
        raise gate_error_to_http(e)


# ----------------------------------------------------------
# POST /api/v1/memorials/{room_id}/guestbook/gate
# ----------------------------------------------------------
@router.post(
    "/memorials/{room_id}/guestbook/gate",
    response_model=GateResponse,
    responses={
        200: {"description": "한도 이내"},
        402: {"description": "POINT_CONFIRM_REQUIRED"},
        403: {"description": "USAGE_LIMIT_EXCEEDED"},
        422: {"description": "POINTS_INSUFFICIENT"},
    },
)
def guestbook_post_gate(
    room_id: int,
    body: GateRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """
    방명록 등록 전 한도 체크 + (confirm=True 시) 포인트 자동 차감.
    """
    try:
        result = check_and_consume(
            db,
            user_id=user_id,
            memorial_id=room_id,
            action="GUESTBOOK_POST",
            confirm=body.confirm,
            entity_id=body.entity_id,
        )
        db.commit()
        return GateResponse(
            ok=True,
            charged=result.get("charged", False),
            cost=result.get("cost"),
            plan_code=result.get("plan_code"),
            message="방명록 등록 가능합니다.",
        )
    except (UsageLimitError, PointConfirmRequired, PointsInsufficientError, SubscriptionExpiredError) as e:
        db.rollback()
        raise gate_error_to_http(e)
    except Exception as e:
        db.rollback()
        raise gate_error_to_http(e)


# ----------------------------------------------------------
# POST /api/v1/memorial/gate/create
# ----------------------------------------------------------
@router.post(
    "/memorial/gate/create",
    response_model=GateResponse,
    responses={
        200: {"description": "추모관 생성 가능"},
        403: {"description": "USAGE_LIMIT_EXCEEDED — 추모관 한도 초과"},
    },
)
def memorial_create_gate(
    body: GateRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """
    추모관 생성 전 한도 체크 (포인트로 확장 불가).
    초과 시 HTTP 403 + 요금제 업그레이드 안내.
    """
    try:
        result = check_and_consume(
            db,
            user_id=user_id,
            memorial_id=None,   # 아직 생성 전
            action="MEMORIAL_CREATE",
            confirm=False,      # 추모관은 포인트 불가이므로 confirm 무의미
        )
        # MEMORIAL_CREATE는 카운터 미사용 (실제 테이블 count)
        # commit 불필요
        return GateResponse(
            ok=True,
            charged=False,
            plan_code=result.get("plan_code"),
            message="추모관을 생성할 수 있습니다.",
        )
    except (UsageLimitError, PointConfirmRequired, PointsInsufficientError, SubscriptionExpiredError) as e:
        raise gate_error_to_http(e)
    except Exception as e:
        raise gate_error_to_http(e)


# ----------------------------------------------------------
# GET /api/v1/usage/point-costs  (포인트 단가 조회)
# ----------------------------------------------------------
@router.get("/usage/point-costs")
def get_point_costs():
    """각 액션별 포인트 단가 조회 (프론트 UI 구성용)."""
    from app.services.pricing.usage_gate_service import POINT_COST
    return {
        "PHOTO_UPLOAD":    {"cost": POINT_COST["PHOTO_UPLOAD"],  "unit": "장",  "purchasable": True},
        "GUESTBOOK_POST":  {"cost": POINT_COST["GUESTBOOK_POST"],  "unit": "건",  "purchasable": True},
        "MEMORIAL_CREATE": {"cost": POINT_COST["MEMORIAL_CREATE"],   "unit": "개",  "purchasable": False},
    }
