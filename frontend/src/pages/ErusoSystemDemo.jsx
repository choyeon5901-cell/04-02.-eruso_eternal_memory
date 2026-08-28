/**
 * ErusoSystemDemo.jsx — 디자인 시스템 전체 컴포넌트 쇼케이스
 * 라우팅: /eruso-demo/system
 * 개발 환경 전용 — 배포 전 App.js 라우트 제거
 */
import { useState } from "react";
import { MagnifyingGlass, PencilLine, ShareNetwork, Sparkle,
         Eye, EyeSlash, ArrowRight, Fire, FlowerLotus } from "@phosphor-icons/react";

import ErusoButton        from "../components/ErusoButton";
import ErusoCard          from "../components/ErusoCard";
import ErusoChip          from "../components/ErusoChip";
import ErusoOverline      from "../components/ErusoOverline";
import ErusoGoldDivider   from "../components/ErusoGoldDivider";
import ErusoFooter        from "../components/ErusoFooter";
import ErusoInput, { ErusoTextarea } from "../components/ErusoInput";

/* ── 레이아웃 토큰 ── */
const T = {
  cream:   "var(--eruso-cream-50)",
  navy900: "var(--eruso-navy-900)",
  gold600: "var(--eruso-gold-600)",
  ink900:  "var(--eruso-ink-900)",
  ink500:  "var(--eruso-ink-500)",
};

const D = {
  page:  { minHeight: "100vh", background: T.cream, fontFamily: "var(--eruso-font-sans)" },
  hero:  {
    background: "var(--eruso-navy-900)",
    padding: "64px 40px",
    textAlign: "center",
  },
  heroOverline: { color: "var(--eruso-gold-600)", textAlign: "center" },
  heroTitle: {
    fontSize: 36, fontWeight: 700, color: "#fff",
    letterSpacing: "-0.02em", margin: "12px 0 8px",
  },
  heroSub: { fontSize: 16, color: "rgba(245,241,232,0.7)", margin: 0 },
  body:  { maxWidth: 1040, margin: "0 auto", padding: "64px 40px 0" },
  section: { marginBottom: 60 },
  sectionTitle: {
    fontSize: 12, fontWeight: 600,
    letterSpacing: "0.10em", textTransform: "uppercase",
    color: "var(--eruso-ink-400)",
    marginBottom: 24, paddingBottom: 10,
    borderBottom: "1px solid var(--eruso-ink-200)",
  },
  row:   { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBottom: 16 },
  col2:  { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 },
  note:  {
    fontSize: 12, color: "var(--eruso-ink-400)",
    background: "var(--eruso-ink-100)",
    borderRadius: "var(--eruso-r-sm)", padding: "10px 14px", marginTop: 8,
  },
};

export default function ErusoSystemDemo() {
  const [filter, setFilter] = useState("all");
  const [showPw, setShowPw] = useState(false);
  const [inputVal, setInputVal] = useState("");
  const [msgVal, setMsgVal] = useState("");
  const [loadingBtn, setLoadingBtn] = useState(false);

  const filters = ["all", "이미지", "영상", "메시지", "방명록"];

  return (
    <div style={D.page}>

      {/* ── 히어로 ── */}
      <div style={D.hero}>
        <ErusoOverline style={D.heroOverline}>eruso Design System v0.2</ErusoOverline>
        <h1 style={D.heroTitle}>공통 컴포넌트 쇼케이스</h1>
        <p style={D.heroSub}>8개 컴포넌트 · 전체 variant · 실사용 맥락</p>
      </div>

      <div style={D.body}>

        {/* ─ 1. ErusoOverline + ErusoGoldDivider ─ */}
        <section style={D.section}>
          <div style={D.sectionTitle}>1 — ErusoOverline · ErusoGoldDivider</div>

          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div>
              <ErusoOverline>Memorial Actions</ErusoOverline>
              <div style={{ marginTop: 4, fontSize: 13, color: T.ink500 }}>기본 (divider 없음)</div>
            </div>
            <div>
              <ErusoOverline divider>My Memorial</ErusoOverline>
              <div style={{ marginTop: 4, fontSize: 13, color: T.ink500 }}>divider=true</div>
            </div>
            <div>
              <ErusoOverline color="var(--eruso-navy-500)">Admin Dashboard</ErusoOverline>
              <div style={{ marginTop: 4, fontSize: 13, color: T.ink500 }}>color 커스텀</div>
            </div>

            <div>
              <div style={{ fontSize: 13, color: T.ink500, marginBottom: 10 }}>GoldDivider 변형</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <ErusoGoldDivider />
                <ErusoGoldDivider width={120} />
                <ErusoGoldDivider center />
                <ErusoGoldDivider width={80} opacity={0.35} />
              </div>
              <div style={D.note}>순서: 전체 너비 좌→우 / 120px / center(양쪽 페이드) / 80px opacity 35%</div>
            </div>
          </div>
        </section>

        {/* ─ 2. ErusoCard ─ */}
        <section style={D.section}>
          <div style={D.sectionTitle}>2 — ErusoCard</div>
          <div style={D.col2}>
            <ErusoCard padding={20}>
              <ErusoOverline>Default</ErusoOverline>
              <p style={{ fontSize: 14, color: T.ink500, margin: "8px 0 0", lineHeight: 1.6 }}>
                흰 배경, 기본 shadow-md
              </p>
            </ErusoCard>

            <ErusoCard glass padding={20}>
              <ErusoOverline>Glass</ErusoOverline>
              <p style={{ fontSize: 14, color: T.ink500, margin: "8px 0 0", lineHeight: 1.6 }}>
                rgba white 82% + blur 20px
              </p>
            </ErusoCard>

            <ErusoCard hover onClick={() => {}} padding={20}>
              <ErusoOverline>Hover + Click</ErusoOverline>
              <p style={{ fontSize: 14, color: T.ink500, margin: "8px 0 0", lineHeight: 1.6 }}>
                마우스 진입 시 translateY(-4px) + shadow 강화
              </p>
            </ErusoCard>

            <div style={{ background: "var(--eruso-navy-900)", borderRadius: "var(--eruso-r-lg)", padding: 4 }}>
              <ErusoCard dark padding={20}>
                <ErusoOverline color="var(--eruso-gold-600)">Dark Glass</ErusoOverline>
                <p style={{ fontSize: 14, color: "rgba(245,241,232,0.75)", margin: "8px 0 0", lineHeight: 1.6 }}>
                  navy 65% + blur 16px
                </p>
              </ErusoCard>
            </div>
          </div>
        </section>

        {/* ─ 3. ErusoChip ─ */}
        <section style={D.section}>
          <div style={D.sectionTitle}>3 — ErusoChip</div>

          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 12, color: T.ink500, marginBottom: 10 }}>filter variant (클릭형)</div>
            <div style={D.row}>
              {filters.map(f => (
                <ErusoChip key={f} active={filter === f} onClick={() => setFilter(f)}>
                  {f === "all" ? "전체" : f}
                </ErusoChip>
              ))}
            </div>
            <div style={{ fontSize: 12, color: T.ink500 }}>활성: <strong>{filter}</strong></div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 12, color: T.ink500, marginBottom: 10 }}>badge variant (읽기 전용)</div>
            <div style={D.row}>
              <ErusoChip variant="badge" color="gold" active>프리미엄</ErusoChip>
              <ErusoChip variant="badge" color="navy" active>관리자</ErusoChip>
              <ErusoChip variant="badge" color="lavender" active>베타</ErusoChip>
              <ErusoChip variant="badge" color="sage" active>운영 중</ErusoChip>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, color: T.ink500, marginBottom: 10 }}>status variant (dot 포함)</div>
            <div style={D.row}>
              <ErusoChip variant="status" color="sage" active dot>온라인</ErusoChip>
              <ErusoChip variant="status" color="rose" active dot>오류</ErusoChip>
              <ErusoChip variant="status" dot>비활성</ErusoChip>
            </div>
          </div>
        </section>

        {/* ─ 4. ErusoButton ─ */}
        <section style={D.section}>
          <div style={D.sectionTitle}>4 — ErusoButton (기존 /eruso-demo/button 에서 계속)</div>
          <div style={D.row}>
            <ErusoButton variant="primary" icon={<Sparkle size={16} weight="light" />}>AI로 만들기</ErusoButton>
            <ErusoButton variant="navy"    icon={<PencilLine size={16} weight="light" />}>메시지 남기기</ErusoButton>
            <ErusoButton variant="ghost"   icon={<ShareNetwork size={16} weight="light" />} iconEnd={<ArrowRight size={14} weight="light" />}>공유하기</ErusoButton>
            <ErusoButton variant="text">더 보기</ErusoButton>
          </div>
          <div style={D.row}>
            <ErusoButton variant="primary" loading={loadingBtn}
              onClick={() => { setLoadingBtn(true); setTimeout(() => setLoadingBtn(false), 2000); }}>
              {loadingBtn ? "처리 중..." : "로딩 테스트"}
            </ErusoButton>
            <ErusoButton variant="navy" disabled>비활성</ErusoButton>
          </div>
        </section>

        {/* ─ 5. ErusoInput / ErusoTextarea ─ */}
        <section style={D.section}>
          <div style={D.sectionTitle}>5 — ErusoInput · ErusoTextarea</div>
          <div style={D.col2}>
            <ErusoInput
              label="이름"
              placeholder="홍길동"
              value={inputVal}
              onChange={e => setInputVal(e.target.value)}
            />
            <ErusoInput
              label="이메일"
              type="email"
              placeholder="example@eruso.kr"
              hint="필수"
              error={inputVal === "error" ? "유효하지 않은 이메일입니다." : ""}
            />
            <ErusoInput
              label="검색"
              placeholder="추모관 이름, 고인명 검색"
              icon={<MagnifyingGlass size={16} />}
            />
            <ErusoInput
              label="비밀번호"
              type={showPw ? "text" : "password"}
              placeholder="비밀번호 입력"
              iconEnd={
                <span style={{ cursor: "pointer" }} onClick={() => setShowPw(v => !v)}>
                  {showPw
                    ? <EyeSlash size={16} color="var(--eruso-ink-400)" />
                    : <Eye      size={16} color="var(--eruso-ink-400)" />}
                </span>
              }
            />
            <ErusoInput
              label="비활성 필드"
              placeholder="편집 불가"
              disabled
              defaultValue="편집할 수 없는 값"
            />
          </div>

          <div style={{ marginTop: 20 }}>
            <ErusoTextarea
              label="추모 메시지"
              hint={`${msgVal.length}/500`}
              placeholder="고인을 기억하며 남기는 마음을 적어 주세요..."
              rows={5}
              maxLength={500}
              value={msgVal}
              onChange={e => setMsgVal(e.target.value)}
            />
          </div>
          <div style={D.note}>
            * 오류 상태 테스트: 이름 필드에 "error" 입력 시 이메일 필드에 오류 표시
          </div>
        </section>

        {/* ─ 6. 실사용 맥락 — 추모관 카드 ─ */}
        <section style={D.section}>
          <div style={D.sectionTitle}>6 — 실사용 맥락: 추모관 홈 섹션</div>
          <ErusoCard padding={32}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16 }}>
              <div>
                <ErusoOverline divider>Memorial Actions</ErusoOverline>
                <h2 style={{ fontSize: 22, fontWeight: 700, color: T.ink900, letterSpacing: "-0.018em", margin: "14px 0 4px" }}>
                  故 김민서 님의 추모관
                </h2>
                <p style={{ fontSize: 14, color: T.ink500, margin: 0 }}>2020. 03. 11 — 광주 승화원</p>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <ErusoChip variant="badge" color="gold" active>프리미엄</ErusoChip>
                <ErusoChip variant="status" color="sage" active dot>운영 중</ErusoChip>
              </div>
            </div>

            <ErusoGoldDivider margin="20px 0" opacity={0.4} />

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <ErusoButton variant="primary" icon={<PencilLine size={16} weight="light" />}>메시지 남기기</ErusoButton>
              <ErusoButton variant="ghost"   icon={<Fire size={16} weight="light" />}>추모 촛불</ErusoButton>
              <ErusoButton variant="ghost"   icon={<FlowerLotus size={16} weight="light" />}>헌화하기</ErusoButton>
              <ErusoButton variant="text">더 보기</ErusoButton>
            </div>
          </ErusoCard>
        </section>

        {/* ─ 7. 실사용 맥락 — 메시지 폼 ─ */}
        <section style={D.section}>
          <div style={D.sectionTitle}>7 — 실사용 맥락: 메시지 작성 폼</div>
          <ErusoCard glass padding={32} style={{ maxWidth: 560 }}>
            <ErusoOverline divider>메시지 남기기</ErusoOverline>
            <div style={{ height: 20 }} />
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <ErusoInput label="이름 (익명 가능)" placeholder="이름을 입력하거나 빈칸으로 두세요" />
              <ErusoTextarea
                label="추모 메시지"
                hint="최대 500자"
                rows={4}
                placeholder="고인을 기억하며 남기는 마음을 적어 주세요..."
              />
            </div>
            <div style={{ marginTop: 20, display: "flex", gap: 10 }}>
              <ErusoButton variant="primary" style={{ flex: 1, justifyContent: "center" }}>
                등록하기
              </ErusoButton>
              <ErusoButton variant="ghost" style={{ flex: 1, justifyContent: "center" }}>
                임시 저장
              </ErusoButton>
            </div>
          </ErusoCard>
        </section>

      </div>

      {/* ─ ErusoFooter ─ */}
      <ErusoFooter />
    </div>
  );
}
