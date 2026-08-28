# =============================================================
# eruso eternal memory — 요금제 목록 조회 API
# app/api/v1/plans.py
# GET /api/v1/plans
# =============================================================
from __future__ import annotations

from fastapi import APIRouter

from app.constants.pricing import (
    PLANS,
    PLAN_CODES,
    family_seat_extra_krw,
    is_paid_plan,
    is_lifetime_period,
    memorial_room_extra_krw,
    storage_mb_for_plan,
)

router = APIRouter(prefix="/api/v1", tags=["plans"])

PREMIUM_HELP = {
    "SHARE": "디지털 헌화, 추모 음악, 공동 운영, 기일 알림을 이용할 수 있습니다.",
    "ETERNAL": (
        "디지털 헌화, 추모 음악, 공동 운영, 기일 알림, 데이터 다운로드, "
        "우선 고객 지원, 추모 대화 등 프리미엄 기능을 모두 이용할 수 있습니다."
    ),
}


def _format_price_label(price_krw: int, period_days: int, plan_code: str = "") -> str:
    """UI 표시용 요금 문자열."""
    if price_krw == 0:
        return "0원/3개월 체험"
    if is_lifetime_period(period_days):
        return f"{price_krw:,}원"
    years = period_days / 365
    if years >= 2 and abs(years - round(years)) < 0.01:
        return f"{price_krw:,}원/{int(round(years))}년"
    return f"{price_krw:,}원/년"


def _format_price_sub(price_krw: int, period_days: int, plan_code: str) -> str:
    """UI 부제목 요금 (월 환산 등)."""
    if price_krw == 0:
        return "3개월 무료 체험 · 전 기능"
    if is_lifetime_period(period_days):
        return "일시불"
    years = max(period_days / 365, 1 / 12)
    months = years * 12
    monthly = price_krw / months
    if plan_code == "ETERNAL":
        return f"1년 이용권 · 월 환산 약 {monthly:,.0f}원"
    return f"월 {monthly:,.0f}원"


def _plan_highlights(code: str, f) -> list:
    """요금제별 핵심 특징 문구 (문자열 또는 {text, help})."""
    room_extra = memorial_room_extra_krw(code)
    fam_extra = family_seat_extra_krw(code)
    storage = storage_mb_for_plan(code)
    if code == "FREE":
        return [
            "3개월 무료 체험",
            "전 기능 이용 가능",
            f"추모관 {f.memorial_rooms}개 · 사진 {f.photos}장 · 영상 {f.videos}개 · 방명록 {f.guestbook}건",
            f"가족 {f.family_free_seats}명 무료",
            "한도 초과 시 포인트·유료 요금제",
        ]
    if code == "PRESERVE":
        return [
            "1년 사용권",
            f"추모공간 {f.memorial_rooms}개 외 추가 시 {room_extra:,}원/EA",
            f"가족 추가 시 {fam_extra:,}원/명",
            f"사진 {f.photos}장",
            f"추모영상 {f.videos}컷",
            f"방명록 {f.guestbook}건",
            "자동백업",
            "추모메시지",
            "추모일정",
            "기일알림서비스 5,000원",
            f"용량제한 통합 {storage}MB" if storage else "용량제한",
        ]
    if code == "SHARE":
        storage_label = f"{storage // 1024}GB" if storage >= 1024 else f"{storage}MB"
        return [
            "1년 사용권",
            f"추모공간 {f.memorial_rooms}개 외 추가 시 {room_extra:,}원/EA",
            f"사진 {f.photos}장",
            f"추모영상 {f.videos}컷",
            f"방명록 {f.guestbook:,}건",
            f"기본 {f.family_free_seats}명 외 가족 추가 시 {fam_extra:,}원/명",
            {
                "text": "프리미엄 기능 4개",
                "help_title": "프리미엄 기능",
                "help": PREMIUM_HELP["SHARE"],
            },
            "공동운영",
            "기일알림",
            "자동백업",
            f"용량제한 통합 {storage_label}",
        ]
    if code == "ETERNAL":
        storage_label = f"{storage // 1024}GB" if storage >= 1024 else f"{storage}MB"
        return [
            "1년 사용권",
            "신규기능 우선 이용권",
            f"추모공간 {f.memorial_rooms}개 외 추가 시 {room_extra:,}원/EA",
            f"사진 무제한 (통합 {storage_label} 제한)",
            f"추모영상 {f.videos}컷",
            f"방명록 무제한 (통합 {storage_label} 제한)",
            f"용량제한 통합 {storage_label}",
            {
                "text": "프리미엄 기능 전체",
                "help_title": "프리미엄 기능",
                "help": PREMIUM_HELP["ETERNAL"],
            },
        ]
    return []


def _serialize_plan(code: str) -> dict:
    plan = PLANS[code]
    f = plan.features
    paid = is_paid_plan(plan.code)
    return {
        "code":       plan.code,
        "name":       plan.name,
        "price_krw":  plan.price_krw,
        "period_days": plan.period_days,
        "is_paid":    paid,
        "member_type": "유료" if paid else "무료체험",
        "billing_cycle": (
            "free" if plan.price_krw == 0
            else "multi_year" if plan.period_days > 365 and not is_lifetime_period(plan.period_days)
            else "lifetime" if is_lifetime_period(plan.period_days)
            else "yearly"
        ),
        "price_label": _format_price_label(plan.price_krw, plan.period_days, plan.code),
        "price_sub":   _format_price_sub(plan.price_krw, plan.period_days, plan.code),
        "popular":    plan.popular,
        "premium":    plan.code == "ETERNAL",
        "sort_order": plan.sort_order,
        "features": {
            "memorial_rooms":  f.memorial_rooms,
            "photos":          f.photos,
            "videos":          f.videos,
            "guestbook":       f.guestbook,
            "auto_backup":          f.auto_backup,
            "co_management":        f.co_management,
            "anniversary_alert":    f.anniversary_alert,
            "digital_flower":       f.digital_flower,
            "memorial_music":       f.memorial_music,
            "data_export":          f.data_export,
            "priority_support":     f.priority_support,
            "family_invite_bonus_days": f.family_invite_bonus_days,
            "family_free_seats":         f.family_free_seats,
            "family_seat_extra_krw": family_seat_extra_krw(plan.code),
            "room_extra_krw": memorial_room_extra_krw(plan.code),
            "storage_mb": storage_mb_for_plan(plan.code),
            "memorial_chat":        f.memorial_chat,
            "memorial_chat_daily_quota": f.memorial_chat_daily_quota,
        },
        "highlights": _plan_highlights(plan.code, f),
    }


@router.get("/plans", summary="요금제 목록 조회")
def list_plans():
    """
    요금제 4종 목록 반환.
    인증 불필요 — 미로그인 사용자도 요금제 화면 열람 가능.
    """
    plans = [_serialize_plan(code) for code in PLAN_CODES]
    return {"plans": plans}
