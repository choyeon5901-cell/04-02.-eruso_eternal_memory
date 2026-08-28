# =============================================================
# eruso eternal memory — 요금제 & 포인트 정책 상수
# app/constants/pricing.py
# 2026-07-04
#
# ⚠️  이 파일의 수치는 정책 문서(docs/pricing/pricing-policy.md)와
#     반드시 동기화되어야 합니다. 임의로 수정하지 마세요.
# =============================================================
from __future__ import annotations
import os
from dataclasses import dataclass, field
from typing import Literal


# ----------------------------------------------------------
# 1. 요금제 코드
# ----------------------------------------------------------
PlanCode = Literal["FREE", "PRESERVE", "SHARE", "ETERNAL"]

PLAN_CODES: tuple[PlanCode, ...] = ("FREE", "PRESERVE", "SHARE", "ETERNAL")

# 유료 요금제 (FREE만 무료)
PAID_PLAN_CODES: tuple[PlanCode, ...] = ("PRESERVE", "SHARE", "ETERNAL")

# 평생(사실상 무제한) 기간 — 레거시 호환용
LIFETIME_PERIOD_DAYS: int = 36_500
FREE_PERIOD_DAYS: int = 90          # 무료 3개월
ETERNAL_PERIOD_DAYS: int = 365      # 1년 (연간)
PLAN_UNLIMITED: int = 9_999_999     # ETERNAL 한도 무제한 표시


def is_unlimited_limit(value: int) -> bool:
    return value >= PLAN_UNLIMITED


def is_paid_plan(code: str) -> bool:
    return (code or "").upper() in PAID_PLAN_CODES


def is_lifetime_period(period_days: int) -> bool:
    return period_days >= LIFETIME_PERIOD_DAYS


# ----------------------------------------------------------
# 2. 요금제 피처 정의
# ----------------------------------------------------------
@dataclass(frozen=True)
class PlanFeatures:
    memorial_rooms:       int
    photos:               int
    videos:               int
    guestbook:            int
    auto_backup:          bool
    co_management:        bool
    anniversary_alert:    bool
    digital_flower:       bool
    memorial_music:       bool
    data_export:          bool
    priority_support:     bool
    family_invite_bonus_days: int = 0   # 미사용 (초과 시 1,000원/명)
    memorial_chat:        bool = False  # RAG 추모 대화
    memorial_chat_daily_quota: int = 0  # 룸·일 기준 쿼터
    family_free_seats:    int = 0       # 가족 무료 인원 (FREE=1, SHARE/ETERNAL=2, PRESERVE=0·유료만)


@dataclass(frozen=True)
class PlanDef:
    code:         PlanCode
    name:         str
    price_krw:    int           # 연 요금(원). 0=무료
    period_days:  int           # 구독 유효 일수. FREE=90, 유료=365(1년)
    features:     PlanFeatures
    sort_order:   int
    popular:      bool = False  # UI 배지


PLANS: dict[PlanCode, PlanDef] = {
    "FREE": PlanDef(
        code="FREE",
        name="무료 체험",
        price_krw=0,
        period_days=FREE_PERIOD_DAYS,  # 3개월 무료 체험
        sort_order=0,
        features=PlanFeatures(
            # 자동 백업·공동 운영만 미지원. 나머지 기능은 무료체험기간(period_days) 한정.
            memorial_rooms=1,   # 무료 1개
            photos=1,
            videos=1,
            guestbook=5,
            auto_backup=False,
            co_management=False,
            anniversary_alert=True,
            digital_flower=True,
            memorial_music=True,
            data_export=True,
            priority_support=True,
            memorial_chat=True,
            memorial_chat_daily_quota=20,  # 체험용 일일 쿼터(횟수)
            family_free_seats=1,           # 주인장 외 1명 · 무료체험기간 한정
        ),
    ),
    "PRESERVE": PlanDef(
        code="PRESERVE",
        name="기억의 보존",
        price_krw=9_900,
        period_days=365,
        sort_order=1,
        features=PlanFeatures(
            memorial_rooms=1,   # 보존 1개 (초과 시 4,000원/EA)
            photos=5,
            videos=1,  # 시작(보존) — 공유보다 낮게
            guestbook=100,
            auto_backup=True,
            co_management=False,
            anniversary_alert=True,  # 기일알림 — 별도 5,000원 안내(UI)
            digital_flower=False,
            memorial_music=False,
            data_export=False,
            priority_support=False,
            family_free_seats=0,  # 가족 추가 시 15,000원/명
        ),
    ),
    "SHARE": PlanDef(
        code="SHARE",
        name="기억의 공유",
        price_krw=29_900,
        period_days=365,
        sort_order=2,
        popular=True,
        features=PlanFeatures(
            memorial_rooms=3,   # 공유 3개 (초과 시 2,000원/EA)
            photos=100,
            videos=2,  # 공유 — 시작(1) 대비 차별
            guestbook=1_000,
            auto_backup=True,
            co_management=True,
            anniversary_alert=True,
            digital_flower=True,
            memorial_music=True,
            data_export=False,
            priority_support=False,
            family_invite_bonus_days=0,
            memorial_chat=True,
            memorial_chat_daily_quota=50,
            family_free_seats=2,            # 기본 2명 외 추가 10,000원/명
        ),
    ),
    "ETERNAL": PlanDef(
        code="ETERNAL",
        name="기억의 영속",
        price_krw=39_000,
        period_days=ETERNAL_PERIOD_DAYS,  # 1년 이용권
        sort_order=3,
        features=PlanFeatures(
            memorial_rooms=5,   # 영속 5개 (초과 시 500원/EA)
            photos=PLAN_UNLIMITED,  # 무제한 (통합 2GB 제한 · UI)
            videos=3,  # 영속 3컷 (가입자 소수 전제)
            guestbook=PLAN_UNLIMITED,  # 무제한 (통합 2GB 제한 · UI)
            auto_backup=True,
            co_management=True,
            anniversary_alert=True,
            digital_flower=True,
            memorial_music=True,
            data_export=True,
            priority_support=True,
            memorial_chat=True,
            memorial_chat_daily_quota=200,
            family_free_seats=2,            # 기본 2명 외 추가 10,000원/명
        ),
    ),
}


# ----------------------------------------------------------
# 3. 포인트 상품 정의
# ----------------------------------------------------------
# PRD 2026-08-07: 최소 충전 1,000원 이상 · 낱장 50원대 폐지
# CHARGE_* = 순수 포인트 충전 (FREE 포함 전 요금제 이용 가능)
PointProductCode = Literal[
    "CHARGE_1000", "CHARGE_3000", "CHARGE_5000", "CHARGE_10000",
    "PHOTO_5", "PHOTO_10", "PHOTO_50", "PHOTO_100",
    "GUEST_50", "GUEST_100", "GUEST_1000", "GUEST_10000",
    "FAMILY_1",
    "ROOM_1",
    "SEONGSIM_GENERAL", "SEONGSIM_PREMIUM",
]

POINT_PRODUCT_CODES: tuple[PointProductCode, ...] = (
    "CHARGE_1000", "CHARGE_3000", "CHARGE_5000", "CHARGE_10000",
    "PHOTO_5", "PHOTO_10", "PHOTO_50", "PHOTO_100",
    "GUEST_50", "GUEST_100", "GUEST_1000", "GUEST_10000",
    "FAMILY_1",
    "ROOM_1",
)

# 제사당 이용권 — 포인트 상품 API 목록에는 미노출, charge API로만 결제
JESA_PRODUCT_CODES: tuple[PointProductCode, ...] = (
    "SEONGSIM_GENERAL",
    "SEONGSIM_PREMIUM",
)

# PG 최소 결제 단위 (원) — 이보다 작은 상품은 노출/결제 불가
POINT_MIN_CHARGE_KRW: int = 1_000

# 가족 좌석 추가 단가 — 요금제별 (FAMILY_1 결제 시 plan 기준 적용)
FAMILY_SEAT_EXTRA_PRICE_KRW: int = 10_000  # 기본(공유·영속)
FAMILY_SEAT_EXTRA_BY_PLAN: dict[str, int] = {
    "FREE": 0,
    "PRESERVE": 15_000,
    "SHARE": 10_000,
    "ETERNAL": 10_000,
}

# 추모관 추가 단가 — 요금제별 (ROOM_1 결제 시 plan 기준 적용)
MEMORIAL_ROOM_EXTRA_PRICE_KRW: int = 2_000  # 기본(공유)
MEMORIAL_ROOM_EXTRA_BY_PLAN: dict[str, int] = {
    "FREE": 0,
    "PRESERVE": 4_000,
    "SHARE": 2_000,
    "ETERNAL": 500,
}

# 용량 제한(표시·정책 동기) — MB. FREE는 체험 한도 내(0=미표기)
STORAGE_MB_BY_PLAN: dict[str, int] = {
    "FREE": 0,
    "PRESERVE": 500,
    "SHARE": 1024,
    "ETERNAL": 2048,
}

# 보존 요금제 기일알림 부가 안내가
PRESERVE_ANNIVERSARY_ALERT_EXTRA_KRW: int = 5_000


def family_seat_extra_krw(plan_code: str) -> int:
    return int(FAMILY_SEAT_EXTRA_BY_PLAN.get((plan_code or "").upper(), 0))


def memorial_room_extra_krw(plan_code: str) -> int:
    return int(MEMORIAL_ROOM_EXTRA_BY_PLAN.get((plan_code or "").upper(), 0))


def storage_mb_for_plan(plan_code: str) -> int:
    return int(STORAGE_MB_BY_PLAN.get((plan_code or "").upper(), 0))


@dataclass(frozen=True)
class PointProduct:
    code:      PointProductCode
    unit:      Literal["charge", "photo", "guestbook", "jesa", "family", "memorial"]
    quantity:  int       # charge=지급 P / photo·guestbook·family·memorial=표기 건수 / jesa=1회 이용 횟수
    price_krw: int       # 결제 금액(원) = 지급 포인트 (1P=1원)


POINT_PRODUCTS: dict[PointProductCode, PointProduct] = {
    # 포인트 충전 — FREE 포함 전 요금제
    "CHARGE_1000":  PointProduct(code="CHARGE_1000",  unit="charge", quantity=1_000,  price_krw=1_000),
    "CHARGE_3000":  PointProduct(code="CHARGE_3000",  unit="charge", quantity=3_000,  price_krw=3_000),
    "CHARGE_5000":  PointProduct(code="CHARGE_5000",  unit="charge", quantity=5_000,  price_krw=5_000),
    "CHARGE_10000": PointProduct(code="CHARGE_10000", unit="charge", quantity=10_000, price_krw=10_000),
    # 사진 추가 — 장당 100~300원 대역, 세트는 최소 1,000원
    "PHOTO_5":   PointProduct(code="PHOTO_5",   unit="photo", quantity=5,   price_krw=1_000),
    "PHOTO_10":  PointProduct(code="PHOTO_10",  unit="photo", quantity=10,  price_krw=1_800),
    "PHOTO_50":  PointProduct(code="PHOTO_50",  unit="photo", quantity=50,  price_krw=7_500),
    "PHOTO_100": PointProduct(code="PHOTO_100", unit="photo", quantity=100, price_krw=12_000),
    # 방명록 확장 — 최소 1,000원
    "GUEST_50":    PointProduct(code="GUEST_50",    unit="guestbook", quantity=50,     price_krw=1_000),
    "GUEST_100":   PointProduct(code="GUEST_100",   unit="guestbook", quantity=100,    price_krw=1_800),
    "GUEST_1000":  PointProduct(code="GUEST_1000",  unit="guestbook", quantity=1_000,  price_krw=5_000),
    "GUEST_10000": PointProduct(code="GUEST_10000", unit="guestbook", quantity=10_000, price_krw=15_000),
    # 가족 좌석 추가 — 요금제별 단가(기본 공유 10,000원). 실제 청구는 family_seat_extra_krw(plan)
    "FAMILY_1": PointProduct(code="FAMILY_1", unit="family", quantity=1, price_krw=10_000),
    # 추모관 추가 — 요금제별 단가(기본 공유 2,000원). 실제 청구는 memorial_room_extra_krw(plan)
    "ROOM_1": PointProduct(code="ROOM_1", unit="memorial", quantity=1, price_krw=2_000),
    # 온라인 제사당 1회 이용권 (카드·PG·포인트 결제)
    "SEONGSIM_GENERAL": PointProduct(
        code="SEONGSIM_GENERAL", unit="jesa", quantity=1, price_krw=1_100,
    ),
    "SEONGSIM_PREMIUM": PointProduct(
        code="SEONGSIM_PREMIUM", unit="jesa", quantity=1, price_krw=11_000,
    ),
}


# ----------------------------------------------------------
# 4. 포인트 공통 정책
# ----------------------------------------------------------
POINT_EXPIRY_DAYS:      int = 365   # 충전일로부터 유효 기간(일)
POINT_EXPIRY_NOTIFY_DAYS: int = 30  # 만료 N일 전 알림 발송

# 구독(이용권) 만료 알림 — PRESERVE·SHARE·ETERNAL(각 1년) 등 유료 플랜
SUBSCRIPTION_EXPIRY_NOTIFY_DAYS: int = 30       # 만료 N일 전부터 알림 시작
SUBSCRIPTION_EXPIRY_NOTIFY_INTERVAL_DAYS: int = 7  # 주 1회 (7일 간격)
SUBSCRIPTION_UPSELL_PLAN_CODE: PlanCode = "PRESERVE"  # 무료 가입 후 결제 유도 플랜

# 1포인트 = 1원 (단위 환산 상수. 변경 금지)
POINT_KRW_RATIO: int = 1


# ----------------------------------------------------------
# 4b. AI 사진 복원 (장당 포인트) — PRD 2026-08-07: 500~1,500P
# Option A: 미리보기/복원 API 호출 시 잔액만 확인, 채택(adopt) 시 차감
# ----------------------------------------------------------
PHOTO_RESTORE_COST: dict[str, int] = {
    "enhance": 800,    # Replicate GFPGAN + Real-ESRGAN
    "color":   1_200,  # CodeFormer + DDColor + Clarity (원가 최고)
    "vintage": 500,    # 로컬 필터 — 하한가 유지
    "bw":      500,    # 로컬 필터 — 하한가 유지
}

PHOTO_RESTORE_LABELS: dict[str, str] = {
    "enhance": "선명 복원",
    "color":   "컬러 복원",
    "vintage": "빈티지",
    "bw":      "흑백",
}


# ----------------------------------------------------------
# 5. 구독 소스 & 상태
# ----------------------------------------------------------
SUBSCRIPTION_SOURCES = ("paid", "invite_bonus", "admin_gift", "promo")
SUBSCRIPTION_STATUSES = ("active", "expired", "cancelled", "pending")

# PG 프로바이더 (결제수단)
PG_PROVIDERS = (
    "card",             # 신용카드 (국내 · Toss)
    "easy_pay",         # 간편결제 (카카오페이·네이버페이·토스페이 등)
    "bank_transfer",    # 계좌이체
    "virtual_account",  # 무통장입금(가상계좌)
    "phone",            # 휴대폰 소액결제
    "stripe",           # 해외카드·PayPal (Stripe Checkout)
    "paypal",           # Stripe 경유 PayPal (동일 Checkout, paypal method)
    "points",           # 포인트 결제
    "google_play",      # Google Play Billing (앱)
    "apple_iap",        # App Store IAP (앱)
)

PG_PROVIDER_LABELS = {
    "card":            "신용카드",
    "easy_pay":        "간편결제",
    "bank_transfer":   "계좌이체",
    "virtual_account": "무통장입금(가상계좌)",
    "phone":           "휴대폰 소액결제",
    "stripe":          "해외카드 (Stripe)",
    "paypal":          "PayPal",
    "points":          "포인트 결제",
    "google_play":     "Google Play",
    "apple_iap":       "App Store",
}

# ----------------------------------------------------------
# 5b. 스토어 IAP SKU (Play / App Store 동일 productId)
# 패키지·번들: kr.co.eruso.app
# ----------------------------------------------------------
STORE_SKU_SUBSCRIPTION: dict[str, str] = {
    "PRESERVE": "plan_preserve_yearly",
    "SHARE":    "plan_share_yearly",
    "ETERNAL":  "plan_eternal_yearly",
}

STORE_SKU_CONSUMABLE: dict[str, str] = {
    "CHARGE_1000":       "points_charge_1000",
    "CHARGE_3000":       "points_charge_3000",
    "CHARGE_5000":       "points_charge_5000",
    "CHARGE_10000":      "points_charge_10000",
    "PHOTO_5":           "points_photo_5",
    "PHOTO_10":          "points_photo_10",
    "PHOTO_50":          "points_photo_50",
    "PHOTO_100":         "points_photo_100",
    "GUEST_50":          "points_guest_50",
    "GUEST_100":         "points_guest_100",
    "GUEST_1000":        "points_guest_1000",
    "GUEST_10000":       "points_guest_10000",
    "FAMILY_1":          "points_family_1",
    "ROOM_1":            "points_room_1",
    "SEONGSIM_GENERAL":  "points_seongsim_general",
    "SEONGSIM_PREMIUM":  "points_seongsim_premium",
}

# product_code (PLAN_* | POINT_*) → store sku
STORE_SKU_MAP: dict[str, str] = {
    **{f"PLAN_{k}": v for k, v in STORE_SKU_SUBSCRIPTION.items()},
    **STORE_SKU_CONSUMABLE,
}

STORE_SKU_TO_PRODUCT: dict[str, str] = {v: k for k, v in STORE_SKU_MAP.items()}


def store_sku_for_product(product_code: str) -> str | None:
    """내부 product_code → 스토어 SKU."""
    code = str(product_code or "").strip().upper()
    if code in STORE_SKU_MAP:
        return STORE_SKU_MAP[code]
    if code in STORE_SKU_SUBSCRIPTION:
        return STORE_SKU_SUBSCRIPTION[code]
    if code in STORE_SKU_CONSUMABLE:
        return STORE_SKU_CONSUMABLE[code]
    return None


def product_code_for_store_sku(sku: str) -> str | None:
    """스토어 SKU → 내부 product_code (PLAN_* 또는 포인트 코드)."""
    return STORE_SKU_TO_PRODUCT.get(str(sku or "").strip())


def is_store_subscription_sku(sku: str) -> bool:
    return str(sku or "").strip() in STORE_SKU_SUBSCRIPTION.values()


def list_store_iap_catalog() -> list[dict]:
    """앱 동기화용 카탈로그."""
    items: list[dict] = []
    for plan_code, sku in STORE_SKU_SUBSCRIPTION.items():
        plan = PLANS.get(plan_code)  # type: ignore[arg-type]
        items.append({
            "kind": "subscription",
            "product_code": f"PLAN_{plan_code}",
            "plan_code": plan_code,
            "store_sku": sku,
            "price_krw": plan.price_krw if plan else 0,
            "name": plan.name if plan else plan_code,
        })
    for code, sku in STORE_SKU_CONSUMABLE.items():
        p = POINT_PRODUCTS.get(code)  # type: ignore[arg-type]
        items.append({
            "kind": "consumable",
            "product_code": code,
            "store_sku": sku,
            "price_krw": p.price_krw if p else 0,
            "unit": p.unit if p else None,
            "quantity": p.quantity if p else None,
        })
    return items

# 계좌이체 / 무통장입금 입금 계좌 (PG 가상계좌 연동 전 고정 계좌)
BANK_TRANSFER_ACCOUNT = {
    "bank_name": "하나은행",
    "account_number": "67091069551107",
    "account_holder": "이루소",
    "display": "하나은행 67091069551107",
}


def is_phone_payment_enabled() -> bool:
    """휴대폰 소액결제 노출·API 허용. PHONE_PAYMENT_ENABLED=0 이면 비활성."""
    return os.getenv("PHONE_PAYMENT_ENABLED", "1").strip().lower() not in (
        "0", "false", "no", "off",
    )


# ----------------------------------------------------------
# 6. 편의 함수
# ----------------------------------------------------------
def get_plan(code: str) -> PlanDef | None:
    """plan code → PlanDef. 잘못된 코드면 None 반환."""
    return PLANS.get(code)  # type: ignore[arg-type]


def get_plan_features(code: str) -> PlanFeatures | None:
    """plan code → PlanFeatures."""
    plan = get_plan(code)
    return plan.features if plan else None


def get_point_product(code: str) -> PointProduct | None:
    """product code → PointProduct. 잘못된 코드면 None 반환."""
    # 구 상품코드 호환 (PRD 개편 전 주문/딥링크)
    legacy = {
        "PHOTO_1": "PHOTO_5",
        "GUEST_10": "GUEST_50",
    }
    resolved = legacy.get(code, code)
    return POINT_PRODUCTS.get(resolved)  # type: ignore[arg-type]


# ----------------------------------------------------------
# 기일 알림 — 요금제별 이벤트·채널
# 무료: 기일+공지 / 시작·공유·영속: SMS·카톡 포함 (키 등록 시 발송)
# ----------------------------------------------------------
AnniversaryEventType = Literal["death", "birth", "chuseok", "seollal"]
AnniversaryChannel = Literal["notice", "email", "sms", "kakao"]

ANNIVERSARY_EVENT_LABELS: dict[str, str] = {
    "death": "기일",
    "birth": "생신",
    "chuseok": "추석",
    "seollal": "설 명절",
}

# 사용자 알림함 뱃지용 (기일·제사당·결제 등)
NOTICE_EVENT_LABELS: dict[str, str] = {
    **ANNIVERSARY_EVENT_LABELS,
    "service": "서비스",
    "ilchon": "일촌",
    "jesa": "제사당",
    "jesa_deposit_confirmed": "입금확인",
    "payment": "결제",
    "consultation_signup": "회원가입",
    "room_opened": "추모관 개설",
}

# DB plan_code → 이벤트 (FREE 체험도 전 이벤트 체험 가능)
ANNIVERSARY_EVENTS_BY_PLAN: dict[str, tuple[AnniversaryEventType, ...]] = {
    "FREE": ("death", "birth", "chuseok", "seollal"),
    "PRESERVE": ("death",),                                # 기억의 시작(코드 PRESERVE)
    "SHARE": ("death", "birth"),                           # 기억의 공유
    "ETERNAL": ("death", "birth", "chuseok", "seollal"),   # 기억의 영속
}

# DB plan_code → 허용 채널 (FREE 체험도 전 채널 개방)
ANNIVERSARY_CHANNELS_BY_PLAN: dict[str, tuple[AnniversaryChannel, ...]] = {
    "FREE": ("notice", "email", "sms", "kakao"),
    "PRESERVE": ("notice", "email", "sms", "kakao"),
    "SHARE": ("notice", "email", "sms", "kakao"),
    "ETERNAL": ("notice", "email", "sms", "kakao"),
}

PLAN_DISPLAY_ALIAS: dict[str, str] = {
    "FREE": "무료 체험",
    "PRESERVE": "기억의 시작",
    "SHARE": "기억의 공유",
    "ETERNAL": "기억의 영속",
}


def get_anniversary_events_for_plan(code: str) -> tuple[AnniversaryEventType, ...]:
    return ANNIVERSARY_EVENTS_BY_PLAN.get((code or "").upper(), ())


def get_anniversary_channels_for_plan(code: str) -> tuple[AnniversaryChannel, ...]:
    return ANNIVERSARY_CHANNELS_BY_PLAN.get((code or "").upper(), ("notice",))


def default_plan_code() -> PlanCode:
    """신규 사용자의 기본 요금제."""
    return "FREE"
