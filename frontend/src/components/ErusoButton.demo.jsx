/**
 * ErusoButton.demo.jsx — ErusoButton 검증용 데모
 * 라우팅: App.js에 <Route path="/eruso-demo" element={<ErusoButtonDemo />} /> 추가
 * 승인 후 삭제하거나 /eruso-demo 라우트를 개발 환경에서만 노출할 것
 */
import { useState } from "react";
import ErusoButton from "./ErusoButton";
import {
  PencilLine, ShareNetwork, ArrowRight,
  FlowerLotus, Sparkle, Fire,
} from "@phosphor-icons/react";

const D = {
  page: {
    minHeight: "100vh",
    background: "var(--eruso-cream-50)",
    fontFamily: "var(--eruso-font-sans)",
    padding: "56px 40px 80px",
  },
  inner: { maxWidth: 780, margin: "0 auto" },
  overline: {
    fontSize: 11, fontWeight: 500, letterSpacing: "0.18em",
    textTransform: "uppercase", color: "var(--eruso-gold-700)", marginBottom: 8,
  },
  h1: {
    fontSize: 28, fontWeight: 700, color: "var(--eruso-navy-900)",
    letterSpacing: "-0.018em", margin: "0 0 6px",
  },
  sub: { fontSize: 14, color: "var(--eruso-ink-500)", margin: "0 0 48px" },
  section: { marginBottom: 44 },
  sectionTitle: {
    fontSize: 12, fontWeight: 600, color: "var(--eruso-ink-500)",
    letterSpacing: "0.06em", textTransform: "uppercase",
    marginBottom: 16, paddingBottom: 8,
    borderBottom: "1px solid var(--eruso-ink-200)",
  },
  row: {
    display: "flex", flexWrap: "wrap",
    alignItems: "center", gap: 12, marginBottom: 12,
  },
  lbl: {
    fontSize: 11, color: "var(--eruso-ink-400)",
    width: 72, flexShrink: 0,
  },
  divider: {
    height: 1, margin: "40px 0",
    background: "linear-gradient(90deg, transparent, var(--eruso-gold-600) 50%, transparent)",
  },
  note: {
    fontSize: 12, color: "var(--eruso-ink-400)",
    background: "var(--eruso-ink-100)",
    borderRadius: "var(--eruso-r-sm)", padding: "10px 14px", marginTop: 8,
  },
};

export default function ErusoButtonDemo() {
  const [loading1, setLoading1] = useState(false);

  return (
    <div style={D.page}>
      <div style={D.inner}>

        {/* 헤더 */}
        <div style={D.overline}>eruso Design System v0.2</div>
        <h1 style={D.h1}>ErusoButton 검증 데모</h1>
        <p style={D.sub}>4종 variant · 3종 size · icon · loading · disabled 상태 확인</p>

        {/* ① variant */}
        <section style={D.section}>
          <div style={D.sectionTitle}>① variant (size: md)</div>

          <div style={D.row}>
            <span style={D.lbl}>primary</span>
            <ErusoButton variant="primary">메시지 남기기</ErusoButton>
            <ErusoButton variant="primary">추모하러 가기</ErusoButton>
          </div>
          <div style={D.row}>
            <span style={D.lbl}>navy</span>
            <ErusoButton variant="navy">추모관 열기</ErusoButton>
            <ErusoButton variant="navy">저장하기</ErusoButton>
          </div>
          <div style={D.row}>
            <span style={D.lbl}>ghost</span>
            <ErusoButton variant="ghost">공유하기</ErusoButton>
            <ErusoButton variant="ghost">취소</ErusoButton>
          </div>
          <div style={D.row}>
            <span style={D.lbl}>text</span>
            <ErusoButton variant="text">도움말</ErusoButton>
            <ErusoButton variant="text">더 보기</ErusoButton>
          </div>
          <div style={D.note}>
            hover 시: primary/navy = translateY(-1px) + 색상 진해짐 · ghost = 배경 크림 + 테두리 진해짐 · text = 네이비 색상
          </div>
        </section>

        {/* ② size */}
        <section style={D.section}>
          <div style={D.sectionTitle}>② size</div>
          <div style={D.row}>
            <ErusoButton variant="navy" size="sm">sm · 34px</ErusoButton>
            <ErusoButton variant="navy" size="md">md · 42px (기본)</ErusoButton>
            <ErusoButton variant="navy" size="lg">lg · 50px</ErusoButton>
          </div>
          <div style={D.row}>
            <ErusoButton variant="primary" size="sm">sm</ErusoButton>
            <ErusoButton variant="primary" size="md">md</ErusoButton>
            <ErusoButton variant="primary" size="lg">lg</ErusoButton>
          </div>
          <div style={D.row}>
            <ErusoButton variant="ghost" size="sm">sm</ErusoButton>
            <ErusoButton variant="ghost" size="md">md</ErusoButton>
            <ErusoButton variant="ghost" size="lg">lg</ErusoButton>
          </div>
        </section>

        {/* ③ Phosphor 아이콘 */}
        <section style={D.section}>
          <div style={D.sectionTitle}>③ Phosphor Icons (@phosphor-icons/react, weight: light)</div>
          <div style={D.row}>
            <ErusoButton variant="primary" icon={<Sparkle size={16} weight="light" />}>
              AI로 만들기
            </ErusoButton>
            <ErusoButton variant="navy" icon={<PencilLine size={16} weight="light" />}>
              메시지 남기기
            </ErusoButton>
            <ErusoButton variant="ghost"
              icon={<ShareNetwork size={16} weight="light" />}
              iconEnd={<ArrowRight size={14} weight="light" />}>
              공유하기
            </ErusoButton>
          </div>
          <div style={D.row}>
            <ErusoButton variant="primary" size="sm" icon={<FlowerLotus size={14} weight="light" />}>
              헌화하기
            </ErusoButton>
            <ErusoButton variant="ghost" size="sm" icon={<Fire size={14} weight="light" />}>
              추모 촛불
            </ErusoButton>
          </div>
          <div style={D.note}>
            Phosphor 사용법: weight="light" 기본 · 강조 상태만 weight="fill"
          </div>
        </section>

        {/* ④ disabled */}
        <section style={D.section}>
          <div style={D.sectionTitle}>④ disabled 상태</div>
          <div style={D.row}>
            <ErusoButton variant="primary" disabled>primary disabled</ErusoButton>
            <ErusoButton variant="navy"    disabled>navy disabled</ErusoButton>
            <ErusoButton variant="ghost"   disabled>ghost disabled</ErusoButton>
            <ErusoButton variant="text"    disabled>text disabled</ErusoButton>
          </div>
          <div style={D.note}>opacity: 0.46 · cursor: not-allowed · pointer-events: none (클릭 차단)</div>
        </section>

        {/* ⑤ loading */}
        <section style={D.section}>
          <div style={D.sectionTitle}>⑤ loading 상태</div>
          <div style={D.row}>
            <ErusoButton variant="primary" loading>처리 중...</ErusoButton>
            <ErusoButton variant="navy"    loading>저장 중...</ErusoButton>
            <ErusoButton variant="ghost"   loading>불러오는 중...</ErusoButton>
          </div>
          <div style={D.row}>
            <ErusoButton
              variant="primary"
              loading={loading1}
              onClick={() => { setLoading1(true); setTimeout(() => setLoading1(false), 2200); }}
            >
              {loading1 ? "전송 중..." : "클릭하여 로딩 테스트"}
            </ErusoButton>
          </div>
          <div style={D.note}>스피너: 선형 회전 (bounce 없음 — 추모 맥락 규칙)</div>
        </section>

        <div style={D.divider} />

        {/* ⑥ 실사용 맥락 */}
        <section style={D.section}>
          <div style={D.sectionTitle}>⑥ 실제 사용 맥락 A — 추모관 상세 액션</div>
          <div style={{
            padding: 28, background: "#fff",
            borderRadius: "var(--eruso-r-lg)",
            border: "1px solid var(--eruso-ink-200)",
            boxShadow: "var(--eruso-shadow-md)",
          }}>
            <div style={D.overline}>MEMORIAL ACTIONS</div>
            <p style={{ fontSize: 15, color: "var(--eruso-ink-900)", margin: "10px 0 20px", lineHeight: 1.65 }}>
              故 김민서 님의 추모관에 마음을 남겨 주세요.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <ErusoButton variant="primary" icon={<PencilLine size={16} weight="light" />}>
                메시지 남기기
              </ErusoButton>
              <ErusoButton variant="ghost" icon={<ShareNetwork size={16} weight="light" />}>
                공유하기
              </ErusoButton>
              <ErusoButton variant="text">더 보기</ErusoButton>
            </div>
          </div>
        </section>

        <section style={D.section}>
          <div style={D.sectionTitle}>⑥ 실제 사용 맥락 B — 다크 배경 (NAV/히어로)</div>
          <div style={{
            padding: 28,
            background: "var(--eruso-navy-900)",
            borderRadius: "var(--eruso-r-lg)",
          }}>
            <p style={{ fontSize: 15, color: "rgba(245,241,232,0.8)", margin: "0 0 20px", lineHeight: 1.65 }}>
              다크 배경 위 버튼 — ghost는 style override로 대응
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <ErusoButton variant="primary" icon={<Sparkle size={16} weight="light" />}>
                AI로 만들기
              </ErusoButton>
              <ErusoButton variant="ghost"
                style={{
                  color: "rgba(245,241,232,0.85)",
                  borderColor: "rgba(245,241,232,0.28)",
                }}
                icon={<ShareNetwork size={16} weight="light" />}>
                공개 보기
              </ErusoButton>
            </div>
          </div>
        </section>

        <section style={D.section}>
          <div style={D.sectionTitle}>⑥ 실제 사용 맥락 C — 폼 하단 버튼 그룹</div>
          <div style={{
            padding: 28, background: "var(--eruso-cream-100)",
            borderRadius: "var(--eruso-r-lg)",
            border: "1px solid var(--eruso-ink-200)",
          }}>
            <p style={{ fontSize: 14, color: "var(--eruso-ink-600)", margin: "0 0 16px" }}>
              메시지 작성 완료 후 액션
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <ErusoButton variant="primary" style={{ flex: 1, justifyContent: "center" }}>
                등록하기
              </ErusoButton>
              <ErusoButton variant="ghost" style={{ flex: 1, justifyContent: "center" }}>
                임시 저장
              </ErusoButton>
              <ErusoButton variant="text">취소</ErusoButton>
            </div>
          </div>
        </section>

        {/* 체크리스트 */}
        <section style={{
          background: "var(--eruso-cream-100)",
          borderRadius: "var(--eruso-r-lg)",
          padding: "24px 28px",
          border: "1px solid var(--eruso-gold-100)",
        }}>
          <div style={D.sectionTitle}>✅ 검증 체크리스트</div>
          {[
            ["색상", "모든 색상 var(--eruso-*) 참조 — 하드코드 0개"],
            ["variant", "primary · navy · ghost · text 4종 정상 렌더"],
            ["size", "sm(34px) · md(42px) · lg(50px) 높이 차이 확인"],
            ["hover", "primary/navy: translateY(-1px) + 색 진해짐 / ghost: 크림 배경 + 테두리"],
            ["active", "누르는 순간 translateY(0) 복귀"],
            ["disabled", "opacity 0.46 + 클릭 차단"],
            ["loading", "스피너 표시 + 아이콘 숨김 + 클릭 차단"],
            ["icon", "Phosphor weight=light 정상 렌더 (좌측/우측)"],
            ["override", "style prop으로 다크 배경 ghost 오버라이드 동작"],
            ["font", "Pretendard · letter-spacing -0.008em"],
            ["radius", "var(--eruso-r-sm) = 8px"],
          ].map(([cat, desc]) => (
            <div key={cat} style={{ display: "flex", gap: 12, marginBottom: 8, alignItems: "flex-start" }}>
              <span style={{
                fontSize: 11, fontWeight: 600, color: "var(--eruso-gold-700)",
                background: "var(--eruso-gold-100)", borderRadius: 2,
                padding: "2px 6px", flexShrink: 0, marginTop: 1,
              }}>{cat}</span>
              <span style={{ fontSize: 13, color: "var(--eruso-ink-700)", lineHeight: 1.5 }}>{desc}</span>
            </div>
          ))}
        </section>

      </div>
    </div>
  );
}
