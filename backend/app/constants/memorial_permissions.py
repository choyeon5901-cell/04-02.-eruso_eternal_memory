"""
추모관 콘텐츠 탭 권한 — 요금제별 허용 범위

- FREE(3개월 체험): 전 기능 개방 (수량 한도는 pricing.PlanFeatures)
- PRESERVE: 기본 탭(사진·방명록·메시지·일정)
- SHARE: PRESERVE + 관리자 선택 프리미엄 최대 4개
- ETERNAL: PRESERVE + 관리자 선택 프리미엄 전체(5개)
"""
from __future__ import annotations

from typing import Literal

PlanCode = Literal["FREE", "PRESERVE", "SHARE", "ETERNAL"]

FREE_BASE_TABS = frozenset({"photo", "guestbook", "message", "schedule"})
PRESERVE_BASE_TABS = FREE_BASE_TABS
PREMIUM_TABS = frozenset({"service", "pack", "video", "render", "avatar"})
SHARE_MAX_PREMIUM_GRANTS = 4
ETERNAL_MAX_PREMIUM_GRANTS = len(PREMIUM_TABS)
# 무료 체험: 프리미엄 탭도 전부 열어 다양한 기능 체험
FREE_MAX_PREMIUM_GRANTS = ETERNAL_MAX_PREMIUM_GRANTS

PLAN_LABELS: dict[str, str] = {
    "FREE": "무료 체험",
    "PRESERVE": "기억의 보존",
    "SHARE": "기억의 공유",
    "ETERNAL": "기억의 영속",
}

PLAN_PERMISSION_SUMMARY: dict[str, str] = {
    "FREE": "3개월 무료 체험 — 전 기능 이용 (추모관·사진·방명록 수량 한도 적용)",
    "PRESERVE": "사진갤러리 · 방명록 · 추모 메시지 · 추모 일정",
    "SHARE": "보존 플랜 + 프리미엄 기능 최대 4개 (관리자 선택)",
    "ETERNAL": "전 기능 이용 (프리미엄 포함)",
}


def normalize_plan_code(plan_code: str | None) -> str:
    code = (plan_code or "FREE").strip().upper()
    if code not in PLAN_LABELS:
        return "FREE"
    return code


def get_tier_base_tabs(plan_code: str) -> frozenset[str]:
    code = normalize_plan_code(plan_code)
    if code == "FREE":
        return FREE_BASE_TABS
    return PRESERVE_BASE_TABS


def is_premium_tab(tab_id: str) -> bool:
    return tab_id in PREMIUM_TABS


def is_tab_allowed_for_tier(tab_id: str, plan_code: str) -> bool:
    code = normalize_plan_code(plan_code)
    if tab_id in get_tier_base_tabs(code):
        return True
    # FREE 체험·SHARE·ETERNAL — 프리미엄 탭 허용
    if tab_id in PREMIUM_TABS and code in ("FREE", "SHARE", "ETERNAL"):
        return True
    return False


def default_enabled_for_tier(tab_id: str, plan_code: str) -> bool:
    code = normalize_plan_code(plan_code)
    # 무료 체험·영속: 허용된 탭은 기본 ON
    if code in ("FREE", "ETERNAL"):
        return is_tab_allowed_for_tier(tab_id, code)
    return tab_id in get_tier_base_tabs(code)


def max_premium_grants_for_plan(plan_code: str) -> int:
    code = normalize_plan_code(plan_code)
    if code == "FREE":
        return FREE_MAX_PREMIUM_GRANTS
    if code == "SHARE":
        return SHARE_MAX_PREMIUM_GRANTS
    if code == "ETERNAL":
        return ETERNAL_MAX_PREMIUM_GRANTS
    return 0


def enforce_premium_cap(perm_map: dict[str, bool], plan_code: str) -> dict[str, bool]:
    """SHARE 플랜 프리미엄 4개 상한 적용 (초과분은 알파벳 순으로 비활성)."""
    code = normalize_plan_code(plan_code)
    cap = max_premium_grants_for_plan(code)
    if cap <= 0:
        return {**perm_map, **{t: False for t in PREMIUM_TABS}}

    enabled = sorted(t for t in PREMIUM_TABS if perm_map.get(t))
    if len(enabled) <= cap:
        return perm_map

    result = dict(perm_map)
    for tab_id in enabled[cap:]:
        result[tab_id] = False
    return result
