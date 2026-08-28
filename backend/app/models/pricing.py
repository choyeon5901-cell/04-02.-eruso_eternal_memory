# =============================================================
# eruso eternal memory — 요금제·포인트 ORM 모델
# app/models/pricing.py
# 2026-07-04
# =============================================================
from __future__ import annotations
from datetime import datetime

from sqlalchemy import (
    BigInteger, Boolean, Column, DateTime, Integer,
    JSON, String, Text, SmallInteger, ForeignKey,
)
from sqlalchemy.orm import relationship

from app.db import Base


# ----------------------------------------------------------
# 1. plans — 요금제 마스터
# ----------------------------------------------------------
class Plan(Base):
    __tablename__ = "plans"

    id            = Column(Integer,     primary_key=True, autoincrement=True)
    code          = Column(String(20),  nullable=False, unique=True, index=True,
                           comment="FREE | PRESERVE | SHARE | ETERNAL")
    name          = Column(String(100), nullable=False)
    price_krw     = Column(Integer,     nullable=False, default=0,
                           comment="연 요금(원). 무료=0")
    period_days   = Column(Integer,     nullable=False, default=36500,
                           comment="구독 유효 일수")
    features_json = Column(JSON,        nullable=False,
                           comment="한도/기능 JSON 블롭")
    sort_order    = Column(SmallInteger, nullable=False, default=0)
    active        = Column(Boolean,     nullable=False, default=True)
    created_at    = Column(DateTime,    nullable=False, default=datetime.utcnow)
    updated_at    = Column(DateTime,    nullable=False, default=datetime.utcnow,
                           onupdate=datetime.utcnow)


# ----------------------------------------------------------
# 2. user_subscriptions — 사용자별 활성 구독
# ----------------------------------------------------------
class UserSubscription(Base):
    __tablename__ = "user_subscriptions"

    id             = Column(BigInteger,  primary_key=True, autoincrement=True)
    user_id        = Column(Integer,     nullable=False, index=True,
                            comment="users.id")
    plan_code      = Column(String(20),  nullable=False,
                            comment="plans.code")
    started_at     = Column(DateTime,    nullable=False, default=datetime.utcnow)
    expires_at     = Column(DateTime,    nullable=False,
                            comment="무료=9999-12-31T00:00:00")
    auto_renew     = Column(Boolean,     nullable=False, default=False)
    source         = Column(String(30),  nullable=False, default="paid",
                            comment="paid | invite_bonus | admin_gift | promo")
    status         = Column(String(20),  nullable=False, default="active",
                            comment="active | expired | cancelled | pending")
    last_expiry_notified_at = Column(DateTime, nullable=True,
                                     comment="마지막 구독 만료 알림 발송 시각")
    expiry_notify_count     = Column(Integer, nullable=False, default=0,
                                     comment="구독 만료 알림 발송 횟수")
    created_at     = Column(DateTime,    nullable=False, default=datetime.utcnow)
    updated_at     = Column(DateTime,    nullable=False, default=datetime.utcnow,
                            onupdate=datetime.utcnow)


# ----------------------------------------------------------
# 3. subscription_history — 구독 변경 이력 (감사 로그)
# ----------------------------------------------------------
class SubscriptionHistory(Base):
    __tablename__ = "subscription_history"

    id                  = Column(BigInteger, primary_key=True, autoincrement=True)
    user_id             = Column(Integer,    nullable=False, index=True)
    subscription_id     = Column(BigInteger, nullable=True,
                                 comment="user_subscriptions.id (삭제 전 기록용 nullable)")
    before_plan_code    = Column(String(20), nullable=True)
    after_plan_code     = Column(String(20), nullable=False)
    before_expires_at   = Column(DateTime,   nullable=True)
    after_expires_at    = Column(DateTime,   nullable=False)
    changed_at          = Column(DateTime,   nullable=False, default=datetime.utcnow)
    reason              = Column(String(200), nullable=True)
    changed_by          = Column(Integer,    nullable=True,
                                 comment="관리자 변경 시 admin user_id")


# ----------------------------------------------------------
# 4. point_wallets — 사용자별 포인트 지갑
# ----------------------------------------------------------
class PointWallet(Base):
    __tablename__ = "point_wallets"

    user_id    = Column(Integer,  primary_key=True, comment="users.id (1:1)")
    balance    = Column(Integer,  nullable=False, default=0,
                        comment="총 잔액 = paid_balance + bonus_balance")
    paid_balance  = Column(Integer, nullable=False, default=0,
                           comment="유상 충전 잔액 (환불 대상 가능)")
    bonus_balance = Column(Integer, nullable=False, default=0,
                           comment="무상/이벤트 잔액 (환불 비대상)")
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow,
                        onupdate=datetime.utcnow)


# ----------------------------------------------------------
# 5. point_transactions — 포인트 거래 로그 (불변)
# ----------------------------------------------------------
class PointTransaction(Base):
    __tablename__ = "point_transactions"

    id                   = Column(BigInteger, primary_key=True, autoincrement=True)
    user_id              = Column(Integer,    nullable=False, index=True)
    type                 = Column(String(20), nullable=False,
                                  comment="charge|use|expire|refund|admin_grant|admin_deduct")
    amount               = Column(Integer,    nullable=False,
                                  comment="양수=증가, 음수=감소")
    wallet_kind          = Column(String(10), nullable=True,
                                  comment="paid | bonus | mixed")
    balance_after        = Column(Integer,    nullable=False)
    related_entity_type  = Column(String(50), nullable=True,
                                  comment="memorial_room|photo|guestbook|order 등")
    related_entity_id    = Column(BigInteger, nullable=True)
    memo                 = Column(String(255), nullable=True)
    created_at           = Column(DateTime,   nullable=False, default=datetime.utcnow)


# ----------------------------------------------------------
# 6. point_charge_orders — 결제 원장
# ----------------------------------------------------------
class PointChargeOrder(Base):
    __tablename__ = "point_charge_orders"

    id            = Column(BigInteger,  primary_key=True, autoincrement=True)
    order_id      = Column(String(64),  nullable=False, unique=True,
                           comment="자체 주문 ID (UUID)")
    user_id       = Column(Integer,     nullable=False, index=True)
    product_code  = Column(String(50),  nullable=False,
                           comment="PHOTO_1 | PHOTO_10 | ... | GUEST_10000")
    amount_krw    = Column(Integer,     nullable=False, comment="결제 금액(원화)")
    points        = Column(Integer,     nullable=False, comment="지급 포인트")
    pg_provider   = Column(String(30),  nullable=True,
                           comment="card | kakao_pay | naver_pay | phone")
    pg_tx_id      = Column(String(255), nullable=True)
    status        = Column(String(20),  nullable=False, default="pending",
                           comment="pending | paid | used | failed | refunded")
    paid_at       = Column(DateTime,    nullable=True)
    refunded_at   = Column(DateTime,    nullable=True)
    created_at    = Column(DateTime,    nullable=False, default=datetime.utcnow)
    updated_at    = Column(DateTime,    nullable=False, default=datetime.utcnow,
                           onupdate=datetime.utcnow)


# ----------------------------------------------------------
# 7. point_expiry_schedule — 만료 예정 포인트 추적
# ----------------------------------------------------------
class PointExpirySchedule(Base):
    __tablename__ = "point_expiry_schedule"

    id             = Column(BigInteger, primary_key=True, autoincrement=True)
    user_id        = Column(Integer,   nullable=False, index=True)
    order_id       = Column(BigInteger, nullable=False,
                            comment="point_charge_orders.id")
    points         = Column(Integer,   nullable=False,
                            comment="해당 충전에서 만료될 잔여 포인트")
    expires_at     = Column(DateTime,  nullable=False,
                            comment="충전일 + 365일")
    consumed       = Column(Boolean,   nullable=False, default=False,
                            comment="사용/만료 처리 완료 여부")
    notified_30d   = Column(Boolean,   nullable=False, default=False,
                            comment="30일 전 알림 발송 여부")
    created_at     = Column(DateTime,  nullable=False, default=datetime.utcnow)


# ----------------------------------------------------------
# 8. usage_counters — 추모관별 사용량 카운터
# ----------------------------------------------------------
class UsageCounter(Base):
    __tablename__ = "usage_counters"

    memorial_id            = Column(Integer,  primary_key=True,
                                    comment="memorial_rooms.id (1:1)")
    # 사진
    photo_used             = Column(Integer,  nullable=False, default=0)
    photo_free_limit       = Column(Integer,  nullable=False, default=1,
                                    comment="플랜 기본 한도 (캐시)")
    photo_point_extra      = Column(Integer,  nullable=False, default=0,
                                    comment="포인트로 추가 구매한 한도")
    photo_point_consumed   = Column(Integer,  nullable=False, default=0,
                                    comment="포인트·팩 등록 슬롯 소진 수 (삭제해도 복구 안 됨)")
    # 방명록
    guestbook_used         = Column(Integer,  nullable=False, default=0)
    guestbook_free_limit   = Column(Integer,  nullable=False, default=5,
                                    comment="플랜 기본 한도 (캐시)")
    guestbook_point_extra  = Column(Integer,  nullable=False, default=0,
                                    comment="포인트로 추가 구매한 한도")
    # 영상
    video_used             = Column(Integer,  nullable=False, default=0)
    video_free_limit       = Column(Integer,  nullable=False, default=1)
    # 메타
    updated_at             = Column(DateTime, nullable=False, default=datetime.utcnow,
                                    onupdate=datetime.utcnow)
