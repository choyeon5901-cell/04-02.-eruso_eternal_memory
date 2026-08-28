/**
 * PublicHomePage — Daum/검색엔진·비로그인 방문용 공개 메인
 * - `/` 가 로그인만 보이면 검색등록 거부(로그인 페이지 유형)
 * - 카카오톡 채널은 푸터에 링크·아이디만 노출 (히어로 노란 배너는 톤에 맞지 않아 제거)
 * - 일반 방문자는 즉시 /login 으로 이동 (검색봇은 공개 메인 유지)
 */
import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import SiteLegalLinks from "../components/SiteLegalLinks";

const KAKAO_CHANNEL_URL = (
  process.env.REACT_APP_KAKAO_CHANNEL_URL ||
  "https://pf.kakao.com/_jEqiX"
).trim();
const KAKAO_CHANNEL_ID = (
  process.env.REACT_APP_KAKAO_CHANNEL_ID ||
  "_jEqiX"
).trim();

const FONT = "'Pretendard','Pretendard Variable','Noto Sans KR',sans-serif";

function isCrawler() {
  if (typeof navigator === "undefined") return false;
  return /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|kakao|yeti|daum|googlebot|naver/i.test(
    navigator.userAgent || ""
  );
}

const SERVICES = [
  { title: "디지털 추모관", desc: "고인 사진, 약력, 가족 인사말, 추모글을 전용 페이지로 제공합니다." },
  { title: "부고·일정 공유", desc: "문자, 링크, QR로 장례식장 위치와 일정을 전달합니다." },
  { title: "온라인 조문", desc: "방문이 어려운 분도 추모글과 헌화로 조의를 전할 수 있습니다." },
  { title: "앨범·영상 보관", desc: "가족이 남긴 사진과 영상을 정리해 보존합니다." },
  { title: "공개 범위 관리", desc: "전체 공개, 링크 공개, 가족 공개 등 권한을 설정합니다." },
  { title: "장례 절차·시설 안내", desc: "표준 장례 절차와 장례식장·추모공원 검색을 안내합니다." },
];

export default function PublicHomePage() {
  const navigate = useNavigate();
  const channelUrl =
    KAKAO_CHANNEL_URL ||
    (KAKAO_CHANNEL_ID
      ? `https://pf.kakao.com/${KAKAO_CHANNEL_ID.replace(/^\//, "")}`
      : "");
  const channelLabel = KAKAO_CHANNEL_ID
    ? KAKAO_CHANNEL_ID.startsWith("_") || KAKAO_CHANNEL_ID.startsWith("@")
      ? KAKAO_CHANNEL_ID
      : `_${KAKAO_CHANNEL_ID.replace(/^_/, "")}`
    : channelUrl
      ? channelUrl.replace(/^https?:\/\/pf\.kakao\.com\//, "")
      : "";

  useEffect(() => {
    if (isCrawler()) return undefined;
    navigate("/login", { replace: true });
    return undefined;
  }, [navigate]);

  if (!isCrawler()) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "#F7F4EE",
          fontFamily: FONT,
        }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#F7F4EE", fontFamily: FONT, color: "#1A1613" }}>
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 20,
          background: "rgba(247,244,238,0.94)",
          borderBottom: "1px solid rgba(26,22,19,0.08)",
          backdropFilter: "blur(8px)",
        }}
      >
        <div
          style={{
            maxWidth: 1080,
            margin: "0 auto",
            padding: "14px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em" }}>이루소</div>
            <div style={{ fontSize: 12, color: "#6B645C" }}>온라인 추모관 · erum2026.co.kr</div>
          </div>
          <nav style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <a href="#services" style={navLink}>서비스</a>
            <a href="#guide" style={navLink}>이용안내</a>
            <Link to="/memorials/wall" style={navLink}>공개 추모관</Link>
            <Link to="/consultation" style={navLink}>상담</Link>
            <Link to="/community" style={navLink}>의견게시판</Link>
            <Link to="/login" style={btnGhost}>로그인</Link>
            <Link to="/signup" style={btnPrimary}>회원가입</Link>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        <section style={{ maxWidth: 1080, margin: "0 auto", padding: "48px 20px 28px" }}>
          <p style={{ margin: 0, color: "#A83232", fontWeight: 600, fontSize: 13 }}>이루소 추모 서비스</p>
          <h1 style={{ margin: "10px 0 14px", fontSize: "clamp(28px, 5vw, 42px)", lineHeight: 1.25, fontWeight: 750 }}>
            그리움과 함께 기록하고 기억하는
            <br />
            온라인 추모관
          </h1>
          <p style={{ margin: 0, maxWidth: 640, fontSize: 16, lineHeight: 1.7, color: "#4A433C" }}>
            장례 안내부터 온라인 조문, 추모글, 사진과 영상 보관까지 가족이 관리할 수 있는
            디지털 추모 시스템입니다. 로그인 없이도 서비스 소개·공개 추모관·상담 안내를 확인할 수 있습니다.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 22 }}>
            <Link to="/signup" style={btnPrimary}>추모관 이용 신청</Link>
            <Link to="/memorials/wall" style={btnGhost}>공개 추모관 보기</Link>
            <Link to="/pricing" style={btnGhost}>요금제</Link>
            <Link to="/consultation" style={btnGhost}>상담 문의</Link>
          </div>
        </section>

        <section id="services" style={{ maxWidth: 1080, margin: "0 auto", padding: "8px 20px 40px" }}>
          <h2 style={{ margin: "0 0 8px", fontSize: 24 }}>서비스 안내</h2>
          <p style={{ margin: "0 0 20px", color: "#5C554E", lineHeight: 1.6 }}>
            부고 공유, 온라인 조문, 생애 기록 보존, 가족 승인 기반 공개 설정을 한곳에서 제공합니다.
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 14,
            }}
          >
            {SERVICES.map((s) => (
              <article
                key={s.title}
                style={{
                  background: "#FFFDF8",
                  border: "1px solid rgba(26,22,19,0.08)",
                  borderRadius: 2,
                  padding: "16px 16px 18px",
                }}
              >
                <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>{s.title}</h3>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "#5C554E" }}>{s.desc}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="guide" style={{ maxWidth: 1080, margin: "0 auto", padding: "0 20px 48px" }}>
          <h2 style={{ margin: "0 0 8px", fontSize: 24 }}>이용 절차</h2>
          <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.9, color: "#4A433C" }}>
            <li>회원가입</li>
            <li>이용신청(상담·추모관 개설)</li>
            <li>관리자 사용승인</li>
            <li>추모관 생성 및 자료 등록</li>
            <li>마이페이지에서 추모관 이용</li>
          </ol>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
            <Link to="/consultation" style={btnPrimary}>상담·이용신청</Link>
            <Link to="/guide/display" style={btnGhost}>이용 길잡이</Link>
            <Link to="/login" style={btnGhost}>기존 회원 로그인</Link>
          </div>
        </section>
      </main>

      <footer style={{ background: "#1A1613", color: "#E8E0D4", padding: "28px 20px" }}>
        <div style={{ maxWidth: 1080, margin: "0 auto", fontSize: 13, lineHeight: 1.7 }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>이루소 (erum2026.co.kr)</div>
          <div>온라인 추모관 · 부고 공유 · 조문 · 기록 보존</div>
          <div style={{ marginTop: 10 }} id="kakao-channel">
            카카오톡 채널:{" "}
            {channelUrl ? (
              <a href={channelUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#E8D5A3" }}>
                {channelLabel || channelUrl}
              </a>
            ) : (
              <span>미설정</span>
            )}
            {channelUrl ? (
              <>
                {" · "}
                <a
                  href={`${channelUrl.replace(/\/$/, "")}/chat`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "#E8D5A3" }}
                >
                  채팅하기
                </a>
              </>
            ) : null}
          </div>
          <SiteLegalLinks variant="dark" />
          <div style={{ marginTop: 8, opacity: 0.75 }}>© 이루소. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}

const navLink = {
  color: "#4A433C",
  textDecoration: "none",
  fontSize: 14,
  fontWeight: 500,
};

const btnPrimary = {
  display: "inline-block",
  background: "#1F3556",
  color: "#FFF",
  textDecoration: "none",
  padding: "10px 14px",
  borderRadius: 2,
  fontSize: 14,
  fontWeight: 600,
};

const btnGhost = {
  display: "inline-block",
  background: "#FFF",
  color: "#1A1613",
  textDecoration: "none",
  padding: "10px 14px",
  borderRadius: 2,
  fontSize: 14,
  fontWeight: 600,
  border: "1px solid rgba(26,22,19,0.12)",
};
