"""
app/models/community.py
커뮤니티 의견 수렴 모델
"""
from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, Date, Enum, ForeignKey, Float, JSON
from sqlalchemy.orm import relationship
from app.db import Base
import enum


class FeedbackCategory(str, enum.Enum):
    feature_request = "feature_request"   # 기능 제안
    bug_report      = "bug_report"        # 오류 신고
    ui_ux           = "ui_ux"             # UI/UX 개선
    content         = "content"           # 콘텐츠 관련
    pricing         = "pricing"           # 요금/결제
    other           = "other"             # 기타


class FeedbackStatus(str, enum.Enum):
    pending   = "pending"    # 신청
    reviewing = "reviewing"  # 검토중 (게시판 표시)
    accepted  = "accepted"   # 접수 (게시판 표시)
    approved  = "approved"   # 승인 · 적용 예정
    applied   = "applied"    # 완료 (반영)
    rejected  = "rejected"   # 반려
    deferred  = "deferred"   # 레거시 보류


class FeedbackPriority(str, enum.Enum):
    low    = "low"
    medium = "medium"
    high   = "high"
    urgent = "urgent"


class CommunityFeedback(Base):
    __tablename__ = "community_feedback"

    id          = Column(Integer, primary_key=True, index=True)
    
    # 작성자 (비로그인도 가능 → nullable)
    user_id     = Column(Integer, ForeignKey("users.id"), nullable=True)
    guest_name  = Column(String(100), nullable=True)   # 작성자 표시명 (필수 입력)
    guest_email = Column(String(200), nullable=True)   # 답장용 이메일 (선택)
    guest_password = Column(String(255), nullable=True)  # 글 수정용 비밀번호 해시(선택)
    # 게시판: user=추모서비스사용자(앱·로그인 웹), homepage=홈페이지 접수
    board       = Column(String(20), nullable=False, default="homepage", index=True)

    # 의견 내용
    category    = Column(Enum(FeedbackCategory), default=FeedbackCategory.other, nullable=False)
    title       = Column(String(200), nullable=False)
    content     = Column(Text, nullable=False)
    attachments = Column(JSON, nullable=True)  # 이미지 URL 목록

    # AI 분석 결과
    ai_category      = Column(String(50),  nullable=True)   # AI 재분류
    ai_priority      = Column(String(20),  nullable=True)   # AI 우선순위
    ai_sentiment     = Column(String(20),  nullable=True)   # positive/neutral/negative
    ai_summary       = Column(Text,        nullable=True)   # AI 요약
    ai_duplicate_of  = Column(Integer, ForeignKey("community_feedback.id"), nullable=True)  # 중복 ID
    ai_tags          = Column(JSON,        nullable=True)   # ["성능","앨범","속도"] 등
    ai_score         = Column(Float,       nullable=True)   # 중요도 점수 0~100
    ai_report        = Column(Text,        nullable=True)   # 관리자용 분석 보고서
    ai_analyzed_at   = Column(DateTime,    nullable=True)

    # 처리 상태: pending(신청) → reviewing(검토중) → accepted(접수)
    # → approved(승인) / rejected(반려) → applied(완료)
    status           = Column(String(20), default="pending", nullable=False, index=True)
    priority         = Column(Enum(FeedbackPriority), nullable=True)
    expected_at      = Column(Date, nullable=True)  # 승인 시 적용 예상일
    
    # 승인/반려 처리
    reviewer_id      = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewer_note    = Column(Text, nullable=True)  # 검토 메모
    reviewed_at      = Column(DateTime, nullable=True)
    
    # 적용 처리
    applied_note     = Column(Text, nullable=True)  # "v1.2 업데이트에 반영" 등
    applied_at       = Column(DateTime, nullable=True)

    # 게시판 공개 답변글
    public_reply     = Column(Text, nullable=True)
    replied_at       = Column(DateTime, nullable=True)

    # 공개 여부 (유사 의견 집계용)
    is_public        = Column(Integer, default=1)   # 1=공개, 0=비공개
    upvotes          = Column(Integer, default=0)   # 공감 수

    created_at       = Column(DateTime, default=datetime.utcnow)
    updated_at       = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relations
    user     = relationship("User", foreign_keys=[user_id])
    reviewer = relationship("User", foreign_keys=[reviewer_id])
