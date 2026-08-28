/**
 * ErusoDemo.jsx — 컴포넌트 검증용 임시 페이지
 * 라우팅: /eruso-demo (App.js에 임시 추가 필요)
 * 승인 후 삭제
 */
import { useState } from "react";
import ErusoButton from "../components/eruso/ErusoButton";

export default function ErusoDemo() {
  const [loading, setLoading] = useState(false);

  const handleLoadingTest = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 2000);
  };

  const S = {
    page: {
      minHeight: "100vh",
      background: "var(--eruso-cream-50)",
      fontFamily: "var(--eruso-font-sans)",
      padding: "64px 40px",
    },
    heading: {
      fontSize: 11, fontWeight: 500, letterSpacing: "0.18em",
      textTransform: "uppercase", color: "var(--eruso-gold-700)",
      marginBottom: 8,
    },
    title: {
      fontSize: 28, fontWeight: 700, color: "var(--eruso-navy-900)",
      letterSpacing: "-0.018em", margin: "0 0 8px",
    },
    sub: {
      fontSize: 14, color: "var(--eruso-ink-500)", margin: "0 0 48px",
    },
    section: {
      marginBottom: 48,
    },
    sectionTitle: {
      fontSize: 13, fontWeight: 600, color: "var(--eruso-ink-600)",
      letterSpacing: "-0.008em", marginBottom: 16,
      paddingBottom: 8, borderBottom: "1px solid var(--eruso-ink-200)",
    },
    row: {
      display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12,
      marginBottom: 12,
    },
    label: {
      fontSize: 11, color: "var(--eruso-ink-400)", width: 80, flexShrink: 0,
    },
    divider: {
      height: 1,
      background: "linear-gradient(90deg, transparent, var(--eruso-gold-600) 50%, transparent)",
      margin: "48px 0",
    },
    tokenChip: {
      display: "inline-flex", alignItems: "center", gap: 8,
      padding: "6px 12px", borderRadius: "var(--eruso-r-full)",
      background: "#fff", border: "1px solid var(--eruso-ink-200)",
      fontSize: 12, color: "var(--eruso-ink-700)",
    },
    colorDot: (bg) => ({
      width: 16, height: 16, borderRadius: "50%",
      background: bg, border: "1px solid rgba(0,0,0,0.08)", flexShrink: 0,
    }),
  };

  return (
    <div style={S.page}>
      <div style={{ maxWidth: 860, margin: "0 auto" }}>

        {/* 헤더 */}
        <div style={S.heading}>eruso Design System v0.2</div>
        <h1 style={S.title}>ErusoButton 검증</h1>
        <p style={S.sub}>승인 후 나머지 컴포넌트를 순서대로 추가합니다.</p>

        {/* ① 토큰 색상 확인 */}
        <section style={S.section}>
          <div style={S.sectionTitle}>① 토큰 색상 확인</div>
          <div style={S.row}>
            {[
              { label: "navy-700",  bg: "var(--eruso-navy-700)",  hex: "#304D73" },
              { label: "gold-600",  bg: "var(--eruso-gold-600)",  hex: "#C7A65B" },
              { label: "cream-50",  bg: "var(--eruso-cream-50)",  hex: "#FAF8F5" },
              { label: "lavender", bg: "var(--eruso-lavender-500)", hex: "#A68EC7" },
              { label: "cyan-500", bg: "var(--eruso-cyan-500)",   hex: "#20BFEE" },
            ].map(t => (
              <div key={t.label} style={S.tokenChip}>
                <div style={S.colorDot(t.bg)} />
                <span>{t.label}</span>
                <span style={{ color: "var(--eruso-ink-400)" }}>{t.hex}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ② 폰트 확인 */}
        <section style={S.section}>
          <div style={S.sectionTitle}>② 폰트 확인 (Pretendard Variable)</div>
          <p style={{ fontSize: 17, color: "var(--eruso-ink-900)", letterSpacing: "-0.011em", lineHeight: 1.65, margin: "0 0 8px" }}>
            소중한 기억을 영원히 간직합니다. 가족과 함께 모이는 디지털 추모의 자리입니다.
          </p>
          <p style={{ fontSize: 13, color: "var(--eruso-ink-400)", margin: 0 }}>
            font-family: Pretendard Variable · letter-spacing: -0.011em · line-height: 1.65
          </p>
        </section>

        <div style={S.divider} />

        {/* ③ ErusoButton — variant */}
        <section style={S.section}>
          <div style={S.sectionTitle}>③ ErusoButton — variant (size: md)</div>

          <div style={S.row}>
            <span style={S.label}>primary</span>
            <ErusoButton variant="primary">메시지 남기기</ErusoButton>
            <ErusoButton variant="primary">추모하러 가기</ErusoButton>
          </div>
          <div style={S.row}>
            <span style={S.label}>navy</span>
            <ErusoButton variant="navy">추모관 열기</ErusoButton>
            <ErusoButton variant="navy">저장하기</ErusoButton>
          </div>
          <div style={S.row}>
            <span style={S.label}>ghost</span>
            <ErusoButton variant="ghost">공유하기</ErusoButton>
            <ErusoButton variant="ghost">취소</ErusoButton>
          </div>
          <div style={S.row}>
            <span style={S.label}>text</span>
            <ErusoButton variant="text">도움말</ErusoButton>
            <ErusoButton variant="text">더 보기</ErusoButton>
          </div>
        </section>

        {/* ④ ErusoButton — size */}
        <section style={S.section}>
          <div style={S.sectionTitle}>④ ErusoButton — size</div>
          <div style={S.row}>
            <ErusoButton variant="navy" size="sm">small</ErusoButton>
            <ErusoButton variant="navy" size="md">medium (기본)</ErusoButton>
            <ErusoButton variant="navy" size="lg">large</ErusoButton>
          </div>
          <div style={S.row}>
            <ErusoButton variant="primary" size="sm">small</ErusoButton>
            <ErusoButton variant="primary" size="md">medium</ErusoButton>
            <ErusoButton variant="primary" size="lg">large</ErusoButton>
          </div>
        </section>

        {/* ⑤ 아이콘 (텍스트 이모지 임시 — Phosphor 설치 전) */}
        <section style={S.section}>
          <div style={S.sectionTitle}>⑤ ErusoButton — icon (이모지 임시, Phosphor 설치 후 교체)</div>
          <div style={S.row}>
            <ErusoButton variant="primary" icon={<span>✨</span>}>AI로 만들기</ErusoButton>
            <ErusoButton variant="navy"    icon={<span>✏️</span>}>메시지 남기기</ErusoButton>
            <ErusoButton variant="ghost"   icon={<span>🔗</span>} iconEnd={<span>↗</span>}>공유하기</ErusoButton>
          </div>
        </section>

        {/* ⑥ 상태 */}
        <section style={S.section}>
          <div style={S.sectionTitle}>⑥ ErusoButton — 상태</div>
          <div style={S.row}>
            <ErusoButton variant="primary" disabled>비활성 (disabled)</ErusoButton>
            <ErusoButton variant="navy"    disabled>비활성 (disabled)</ErusoButton>
            <ErusoButton variant="ghost"   disabled>비활성 (disabled)</ErusoButton>
          </div>
          <div style={S.row}>
            <ErusoButton variant="primary" loading>처리 중...</ErusoButton>
            <ErusoButton variant="navy"    loading>저장 중...</ErusoButton>
            <ErusoButton
              variant="primary"
              loading={loading}
              onClick={handleLoadingTest}
            >
              {loading ? "처리 중..." : "로딩 테스트 (클릭)"}
            </ErusoButton>
          </div>
        </section>

        {/* ⑦ 실제 사용 맥락 */}
        <section style={S.section}>
          <div style={S.sectionTitle}>⑦ 실제 사용 맥락 — 버튼 그룹</div>
          <div style={{ padding: 24, background: "#fff", borderRadius: "var(--eruso-r-lg)", border: "1px solid var(--eruso-ink-200)" }}>
            <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--eruso-gold-700)", marginBottom: 10 }}>
              MEMORIAL ACTIONS
            </div>
            <p style={{ fontSize: 15, color: "var(--eruso-ink-900)", margin: "0 0 20px", lineHeight: 1.65 }}>
              故 김민서 님의 추모관에 마음을 남겨 주세요.
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <ErusoButton variant="primary" size="md">메시지 남기기</ErusoButton>
              <ErusoButton variant="ghost"   size="md">공유하기</ErusoButton>
              <ErusoButton variant="text"    size="md">더 보기</ErusoButton>
            </div>
          </div>

          {/* 다크 배경 */}
          <div style={{
            marginTop: 12, padding: 24,
            background: "var(--eruso-navy-900)",
            borderRadius: "var(--eruso-r-lg)",
          }}>
            <p style={{ fontSize: 15, color: "rgba(245,241,232,0.8)", margin: "0 0 20px", lineHeight: 1.65 }}>
              다크 배경 위에서 ghost 버튼
            </p>
            <div style={{ display: "flex", gap: 10 }}>
              <ErusoButton variant="primary">추모관 열기</ErusoButton>
              <ErusoButton variant="ghost"
                style={{ color: "rgba(245,241,232,0.85)", borderColor: "rgba(245,241,232,0.28)" }}>
                공개 보기
              </ErusoButton>
            </div>
          </div>
        </section>

        {/* 검증 체크리스트 */}
        <section style={{ background: "var(--eruso-cream-100)", borderRadius: "var(--eruso-r-lg)", padding: 24 }}>
          <div style={S.sectionTitle}>✅ 검증 체크리스트</div>
          {[
            "모든 색상이 --eruso-* 변수 참조 (하드코드 없음)",
            "4가지 variant (primary/navy/ghost/text) 정상 렌더",
            "3가지 size (sm/md/lg) 높이 차이 확인",
            "hover 시 translateY(-1px) + 색상 변화",
            "disabled 상태 opacity 0.48 + pointer-events none",
            "loading 상태 스피너 + 기존 아이콘 숨김",
            "icon / iconEnd prop 정상 동작",
            "style prop 오버라이드 (다크 배경 ghost 예시)",
            "Pretendard 폰트 적용 확인",
            "borderRadius = var(--eruso-r-sm) = 8px",
          ].map((item, i) => (
            <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
              <span style={{ color: "var(--eruso-success)", fontSize: 14, flexShrink: 0, marginTop: 1 }}>□</span>
              <span style={{ fontSize: 14, color: "var(--eruso-ink-700)", lineHeight: 1.5 }}>{item}</span>
            </div>
          ))}
        </section>

      </div>
    </div>
  );
}
