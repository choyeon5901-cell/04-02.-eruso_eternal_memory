/**
 * ServiceSelectPage — 온라인 제사당 서비스 선택
 *
 * ?mode=trial  → 무료체험 (일반·프리미엄) → 15초 단계 안내
 * (기본)       → 이용권 보유 시 상차림 입장 / 없으면 결제 → 상차림
 */
import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import API, { freshGet } from "../api";
import { getCurrentUser, resolveHomePath } from "../auth";
import { useLayoutSurface } from "../layout";
import { launchPaidJesa, resolveJesaSession } from "../utils/jesaLaunch";
import { openInNewTab } from "../utils/safeWindowOpen";
import SiteLegalLinks from "../components/SiteLegalLinks";

const URL_STANDARD =
  process.env.REACT_APP_JESA_STANDARD_URL || "https://jesa-g.erum2026.co.kr";
const URL_PREMIUM =
  process.env.REACT_APP_JESA_PREMIUM_URL || "https://jesa-p.erum2026.co.kr";
const URL_HYANGU_3D =
  process.env.REACT_APP_JESA_3D_URL || "https://jesa-3p.erum2026.co.kr";

const FONT = "'Noto Sans KR', sans-serif";

function normalizeFeature(f) {
  if (typeof f === "string") return { label: f, essential: false };
  return { label: f?.label || "", essential: !!f?.essential };
}

/** 예약하기(유료) = 따뜻한 성심 톤 / 무료체험 = 무채색(예약보다 절제) */
const THEME = {
  paid: {
    pageBg: "linear-gradient(160deg, #F5EFE0 0%, #EAE0CC 50%, #F5EFE0 100%)",
    headerBg: "rgba(251, 247, 237, 0.92)",
    headerBorder: "rgba(26,22,19,0.10)",
    eyebrow: "#A83232",
    ink: "#1A1613",
    muted: "#5C554E",
    link: "#A83232",
    helpBg: "rgba(26,22,19,0.04)",
    helpBorder: "rgba(26,22,19,0.08)",
    helpText: "#7A716A",
    footerBg: "#1A1613",
  },
  trial: {
    pageBg: "linear-gradient(165deg, #F4F4F5 0%, #E8E8EA 48%, #F2F2F3 100%)",
    headerBg: "rgba(250, 250, 251, 0.94)",
    headerBorder: "rgba(40,40,45,0.10)",
    eyebrow: "#6B6B73",
    ink: "#2A2A2E",
    muted: "#6E6E76",
    link: "#5A5A62",
    helpBg: "rgba(40,40,45,0.04)",
    helpBorder: "rgba(40,40,45,0.08)",
    helpText: "#7A7A82",
    footerBg: "#2A2A2E",
  },
};

/** 체험 모드 카드 색 — 유채색(갈색·적) 제거, 회색 단계만 */
const TRIAL_CARD = {
  standard: {
    badgeColor: "#5C5C64",
    badgeBg: "#ECECEF",
    ctaBg: "#5C5C64",
    ctaHover: "#484850",
    border: "1.5px solid rgba(40,40,45,0.14)",
    cardBg: "#FAFAFB",
    highlightBorder: "1.5px solid rgba(40,40,45,0.22)",
    shadow: "0 4px 16px rgba(40,40,45,0.06)",
    shadowHover: "0 14px 40px rgba(40,40,45,0.12)",
  },
  premium: {
    badgeColor: "#3D3D44",
    badgeBg: "#E4E4E8",
    ctaBg: "#3D3D44",
    ctaHover: "#2E2E34",
    border: "2px solid #3D3D44",
    cardBg: "#FFFFFF",
    highlightBorder: "2px solid #3D3D44",
    shadow: "0 6px 24px rgba(40,40,45,0.08)",
    shadowHover: "0 16px 44px rgba(40,40,45,0.14)",
  },
  hyangu3d: {
    badgeColor: "#6E6E76",
    badgeBg: "#EDEDF0",
    ctaBg: "#8A8A92",
    ctaHover: "#8A8A92",
    border: "1.5px dashed rgba(90,90,98,0.45)",
    cardBg: "rgba(250,250,251,0.75)",
    highlightBorder: "1.5px dashed rgba(90,90,98,0.45)",
    shadow: "0 4px 16px rgba(40,40,45,0.05)",
    shadowHover: "0 4px 16px rgba(40,40,45,0.05)",
  },
};

const PLANS = [
  {
    key: "standard",
    moduleId: "CORE_RITUAL",
    productId: "SEONGSIM_GENERAL",
    badge: "성심 일반",
    badgeColor: "#5C4330",
    badgeBg: "#F3EDE6",
    title: "성심(成心) 일반 제사당",
    subtitlePaid: "General · 1회 이용권",
    subtitleTrial: "General · 15초 체험",
    descPaid:
      "가족과 함께 온라인으로 제사를 모시는 기본 서비스입니다. 결제 후 상차림부터 전체 예식을 1회 이용합니다.",
    descTrial:
      "제사 시작 후 약 15초 동안 절차를 순서대로 안내하는 짧은 체험입니다. 일반·프리미엄 모두 체험할 수 있습니다.",
    featuresPaid: [
      { label: "게스트 최대 5인 참여", essential: true },
      { label: "제사 시간 최대 60분", essential: true },
      { label: "실시간 영상 제사 진행", essential: false },
      { label: "제사 절차 단계별 안내", essential: false },
      { label: "기본 상차림 · 예식 진행", essential: false },
    ],
    featuresTrial: [
      { label: "15초 단계 안내 체험", essential: true },
      { label: "입장 → 상차림 → 분향 → 잔올리기 → 재배", essential: false },
      { label: "실이용과 동일한 흐름 미리보기", essential: false },
    ],
    priceKrw: 1100,
    priceLabel: "1,100원 / 1회",
    ctaPaid: "1회 이용권 결제",
    ctaTrial: "15초 체험 시작",
    ctaBg: "#5C4330",
    ctaHover: "#4A3526",
    url: URL_STANDARD,
    mark: "主",
    highlight: false,
    comingSoon: false,
  },
  {
    key: "premium",
    moduleId: "PREMIUM_RITUAL",
    productId: "SEONGSIM_PREMIUM",
    badge: "성심 프리미엄",
    badgeColor: "#A83232",
    badgeBg: "#FBF0F0",
    title: "성심(成心) 프리미엄 제사당",
    subtitlePaid: "Premium · 1회 이용권",
    subtitleTrial: "Premium · 15초 체험",
    descPaid:
      "한지 Formal 디자인과 정통 차례 연출로 더욱 경건하게 모시는 프리미엄 서비스입니다. 결제 후 상차림부터 전체 예식을 1회 이용합니다.",
    descTrial:
      "프리미엄 연출(고인 연동·음성멘트·지방 3D)의 핵심 단계를 약 15초 동안 순서대로 안내합니다.",
    featuresPaid: [
      { label: "게스트 최대 20인 참여", essential: true },
      { label: "제사 시간 최대 100분", essential: true },
      { label: "고인선택 · 추모 연동", essential: false },
      { label: "음성멘트 프리셋 · 업로드", essential: false },
      { label: "지방 3D 소각 · 향 연기", essential: false },
      { label: "15단계 예식 · 시간 설정", essential: false },
    ],
    featuresTrial: [
      { label: "15초 프리미엄 단계 안내", essential: true },
      { label: "고인 연동 · 상차림 · 음성 · 3D 미리보기", essential: false },
      { label: "실이용 예약 후 전체 예식 이용", essential: false },
    ],
    priceKrw: 11000,
    priceLabel: "11,000원 / 1회",
    ctaPaid: "1회 이용권 결제",
    ctaTrial: "15초 체험 시작",
    ctaBg: "#A83232",
    ctaHover: "#8A2020",
    url: URL_PREMIUM,
    mark: "成",
    highlight: true,
    comingSoon: false,
  },
  {
    key: "hyangu3d",
    moduleId: "HYANGU_3D",
    productId: "HYANGU_3D_PREMIUM",
    badge: "향우 3D",
    badgeColor: "#2F5D50",
    badgeBg: "#EAF3F0",
    title: "향우(香友) 3D 프리미엄",
    subtitlePaid: "3D Premium · Coming Soon",
    subtitleTrial: "3D Premium · Coming Soon",
    descPaid:
      "3D 제사 공간과 향우 전용 씬·에셋으로 몰입감을 높이는 확장 서비스입니다.",
    descTrial:
      "3D 제사 공간과 향우 전용 씬·에셋으로 몰입감을 높이는 확장 서비스입니다.",
    featuresPaid: [
      { label: "3D 제사 공간 (향우)", essential: true },
      { label: "전용 씬 · 에셋 팩", essential: false },
      { label: "성심 프리미엄 연출과 조합", essential: false },
      { label: "구현 완료 후 바로 연결 예정", essential: false },
    ],
    featuresTrial: [
      { label: "3D 제사 공간 (향우)", essential: true },
      { label: "전용 씬 · 에셋 팩", essential: false },
      { label: "구현 완료 후 바로 연결 예정", essential: false },
    ],
    priceKrw: null,
    priceLabel: null,
    ctaPaid: "곧 공개됩니다",
    ctaTrial: "곧 공개됩니다",
    ctaBg: "#7A716A",
    ctaHover: "#7A716A",
    url: URL_HYANGU_3D,
    mark: "香",
    highlight: false,
    comingSoon: true,
  },
];

export default function ServiceSelectPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isTrial = searchParams.get("mode") === "trial";
  const returnPath = isTrial ? "/service-select?mode=trial" : "/service-select";
  const theme = isTrial ? THEME.trial : THEME.paid;
  const { surface, isApp, tokens, compactFeatures } = useLayoutSurface();
  const [showHeroDetail, setShowHeroDetail] = useState(false);

  const [access, setAccess] = useState(null);
  const [accessLoading, setAccessLoading] = useState(!isTrial);
  const [launchingKey, setLaunchingKey] = useState(null);
  const [jesaLaunch, setJesaLaunch] = useState(null);
  const [launchError, setLaunchError] = useState("");
  const [passUsedNotice, setPassUsedNotice] = useState(false);

  const loadAccess = useCallback(async () => {
    if (isTrial) {
      setAccessLoading(false);
      return;
    }
    const session = resolveJesaSession();
    if (!session?.user) {
      setAccess(null);
      setAccessLoading(false);
      return;
    }
    setAccessLoading(true);
    try {
      const res = await freshGet("/v1/me/jesa-access");
      setAccess(res.data || null);
    } catch {
      setAccess(null);
    } finally {
      setAccessLoading(false);
    }
  }, [isTrial]);

  useEffect(() => {
    loadAccess();
  }, [loadAccess]);

  useEffect(() => {
    if (searchParams.get("pass_used") !== "1") return;
    let cancelled = false;
    (async () => {
      setPassUsedNotice(true);
      const svcRaw = (searchParams.get("svc") || "").trim().toLowerCase();
      const types =
        svcRaw === "general" || svcRaw === "premium"
          ? [svcRaw]
          : ["premium", "general"];
      for (const t of types) {
        try {
          const res = await API.post(
            "/v1/me/jesa-pass/consume",
            { service_type: t },
            { skipAuthRedirect: true }
          );
          if (res.data?.consumed) break;
        } catch {
          /* 멱등 — 이미 소진됐거나 네트워크 오류 */
        }
      }
      if (!cancelled) await loadAccess();
      try {
        const next = new URLSearchParams(searchParams);
        next.delete("pass_used");
        // svc 는 남겨도 무방하지만 URL 정리
        next.delete("svc");
        navigate(
          { pathname: "/service-select", search: next.toString() ? `?${next}` : "" },
          { replace: true }
        );
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [searchParams, loadAccess, navigate]);

  // 입금 대기 중이면 이용권 활성화 폴링 → 「상차림 입장」으로 전환
  useEffect(() => {
    if (isTrial) return undefined;
    const pending = access?.pending_deposits || [];
    if (!pending.length && access?.has_active_pass) return undefined;
    if (!pending.length) return undefined;
    const timer = window.setInterval(() => {
      loadAccess();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [isTrial, access?.pending_deposits?.length, access?.has_active_pass, loadAccess]);

  /** 메인: 비로그인 → 회원가입 / 로그인 → 나의 추모서비스(/home) */
  const handleGoMain = () => {
    const loggedIn = !!(
      getCurrentUser({ context: "user" })
      || getCurrentUser({ context: "admin" })
    );
    if (!loggedIn) {
      const q = isTrial
        ? "?from=service-select&mode=trial"
        : "?from=service-select";
      navigate(`/signup${q}`, {
        state: { from: returnPath, reason: "signup_required" },
      });
      return;
    }
    navigate(resolveHomePath());
  };

  const passForPlan = (plan) => {
    const passes = access?.passes || [];
    if (!passes.length) return null;
    // 일반↔프리미엄 교차 사용 금지 — 결제한 상품만 상차림 입장
    const svc = plan.key === "premium" ? "premium" : "general";
    return passes.find((p) => p.service_type === svc) || null;
  };

  const pendingForPlan = (plan) => {
    const list = access?.pending_deposits || [];
    const svc = plan.key === "premium" ? "premium" : "general";
    return list.find((p) => p.service_type === svc) || null;
  };

  const enterSangcharim = async (plan) => {
    setLaunchError("");
    setLaunchingKey(plan.key);
    try {
      const serviceType = plan.key === "premium" ? "premium" : "general";
      const result = await launchPaidJesa({
        url: plan.url,
        serviceType,
        title: plan.title,
      });
      // 1회권은 제사 종료 시 소진 — 목록은 유지(재입장 가능)
      await loadAccess();
      if (result.ok) return;
      if (result.needLogin) {
        navigate("/login", {
          state: { from: returnPath, reason: "login_required" },
        });
        return;
      }
      if (result.launchUrl) {
        setJesaLaunch({ url: result.launchUrl, title: result.title || plan.title });
        return;
      }
      if (result.reason === "sso_failed" || result.reason === "sso_timeout" || result.reason === "JESA_DEPOSIT_PENDING" || result.reason === "JESA_PASS_REQUIRED") {
        setLaunchError(
          result.message
          || (result.reason === "JESA_DEPOSIT_PENDING"
            ? "입금은 접수됐지만 아직 확인 전입니다. 확인이 완료되면 상차림에 입장할 수 있습니다."
            : result.reason === "sso_timeout"
            ? "입장 준비가 시간 초과되었습니다. 네트워크 확인 후 다시 시도해 주세요."
            : "사용 가능한 1회 이용권이 없습니다. 이용권을 구매한 뒤 다시 시도해 주세요.")
        );
      } else {
        setLaunchError("상차림 입장을 준비하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      }
    } finally {
      setLaunchingKey(null);
    }
  };

  const handleSelect = async (plan) => {
    if (plan.comingSoon) return;

    if (isTrial) {
      const svc = plan.key === "premium" ? "premium" : "general";
      navigate(`/jesa-trial/demo?svc=${svc}`);
      return;
    }

    const session = resolveJesaSession();
    if (!session?.user) {
      navigate("/login", {
        state: { from: returnPath, reason: "login_required" },
      });
      return;
    }

    // 이미 결제·입금 확인된 이용권 → 결제 화면 대신 바로 입장
    if (passForPlan(plan)) {
      await enterSangcharim(plan);
      return;
    }

    if (pendingForPlan(plan) || (access?.pending_deposits || []).length) {
      const pending = pendingForPlan(plan) || access.pending_deposits[0];
      setLaunchError(
        pending
          ? "입금은 접수됐지만 아직 관리자 확인 전입니다. 확인이 완료되면 이 화면에서 바로 입장할 수 있습니다."
          : "입금 확인 대기 중입니다."
      );
      return;
    }

    const serviceType = plan.key === "premium" ? "premium" : "general";
    navigate("/payment/points", {
      state: {
        kind: "points",
        product: {
          code: plan.productId,
          unit: "jesa",
          quantity: 1,
          price: plan.priceKrw,
          price_krw: plan.priceKrw,
          label: `${plan.title} 1회 이용권`,
          jesaUrl: plan.url,
          jesaSvc: serviceType,
          jesaTitle: plan.title,
        },
        paymentMethod: "bank_transfer",
        returnTo: "/service-select",
      },
    });
  };

  return (
    <div
      className="user-site-page"
      data-layout-surface={surface}
      data-web-tier={isApp ? undefined : tokens.webTier}
      style={{
        minHeight: "100vh",
        background: theme.pageBg,
        fontFamily: FONT,
        display: "flex",
        flexDirection: "column",
        overflowX: "clip",
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      <header
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: isApp ? 52 : 56,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: `0 ${tokens.pagePadX}px`,
          background: theme.headerBg,
          backdropFilter: "blur(12px)",
          borderBottom: `1px solid ${theme.headerBorder}`,
          zIndex: 100,
          boxSizing: "border-box",
        }}
      >
        <button
          type="button"
          onClick={handleGoMain}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            fontSize: 13,
            color: theme.muted,
            fontFamily: FONT,
            display: "flex",
            alignItems: "center",
            gap: 4,
            flex: "0 0 auto",
            minWidth: 64,
            padding: 0,
            lineHeight: 1.4,
          }}
        >
          ← 메인
        </button>
        <span
          style={{
            flex: 1,
            textAlign: "center",
            fontSize: 15,
            fontWeight: 700,
            color: theme.ink,
            fontFamily: "'Noto Serif KR', serif",
            letterSpacing: "0.04em",
            lineHeight: 1.45,
            padding: "0 8px",
          }}
        >
          이루소 온라인 제사당
        </span>
        <div style={{ flex: "0 0 auto", minWidth: 64 }} aria-hidden />
      </header>

      <main
        style={{
          flex: 1,
          maxWidth: tokens.contentMax,
          margin: "0 auto",
          width: "100%",
          padding: `${tokens.pagePadTop}px ${tokens.pagePadX}px ${tokens.pagePadBottom}px`,
          boxSizing: "border-box",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: isApp ? 24 : tokens.gap * 2 }}>
          <p
            style={{
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: "0.18em",
              color: theme.eyebrow,
              textTransform: "uppercase",
              marginBottom: 12,
            }}
          >
            {isTrial ? "ONLINE JESA · FREE TRIAL" : "ONLINE JESA · TICKET"}
          </p>
          <h1
            style={{
              fontSize: tokens.hero,
              fontWeight: 700,
              color: theme.ink,
              fontFamily: "'Noto Serif KR', serif",
              lineHeight: 1.45,
              margin: "0 0 14px",
              letterSpacing: "-0.01em",
            }}
          >
            {isTrial ? (
              <>
                일반 · 프리미엄
                <br />
                무료체험을 경험하세요
              </>
            ) : access?.has_active_pass ? (
              <>
                1회 이용권이 준비되었습니다
                <br />
                상차림으로 입장하세요
              </>
            ) : (
              <>
                첫째, 1회 이용권 신청하고
                <br />
                둘째, 온라인 제사당 서비스<br />이용하세요
              </>
            )}
          </h1>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 12,
              width: "100%",
            }}
          >
            {compactFeatures && !showHeroDetail ? (
              <button
                type="button"
                onClick={() => setShowHeroDetail(true)}
                aria-label="이용 안내 자세히 보기"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  margin: 0,
                  padding: "8px 4px",
                  border: "none",
                  background: "transparent",
                  color: theme.muted,
                  fontSize: 14,
                  fontWeight: 700,
                  fontFamily: FONT,
                  cursor: "pointer",
                }}
              >
                <span
                  style={{
                    boxSizing: "border-box",
                    width: 32,
                    height: 32,
                    minWidth: 32,
                    maxWidth: 32,
                    minHeight: 32,
                    maxHeight: 32,
                    aspectRatio: "1 / 1",
                    borderRadius: "50%",
                    border: `2px solid ${theme.eyebrow}`,
                    color: theme.eyebrow,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 18,
                    fontWeight: 800,
                    lineHeight: 1,
                    flex: "0 0 32px",
                    flexShrink: 0,
                    padding: 0,
                    overflow: "hidden",
                  }}
                >
                  ?
                </span>
                이용 안내
              </button>
            ) : (
              <>
                <p
                  style={{
                    fontSize: isApp ? 13 : 15,
                    color: theme.muted,
                    lineHeight: 1.85,
                    maxWidth: 560,
                    margin: 0,
                    wordBreak: "keep-all",
                    overflowWrap: "break-word",
                  }}
                >
                  {isTrial ? (
                    <>
                      제사 시작 후 <strong style={{ color: theme.ink }}>약 15초</strong> 동안
                      <br />
                      각 단계를 순서대로 설명하며 마무리합니다.
                      <br />
                      실이용은 홈의 「예약하기」에서 이용권 결제 후 이용하세요.
                    </>
                  ) : access?.has_active_pass ? (
                    <>
                      결제·입금이 확인된 1회 이용권으로 바로 입장하실 수 있습니다.
                      <br />
                      이용권은 제사 종료 시 소멸됩니다. 실수로 나가도
                      <br />
                      제사 종료 전이면 다시 입장하실 수 있습니다.
                    </>
                  ) : (access?.pending_deposits || []).length > 0 ? (
                    <>
                      계좌이체 입금이 접수되었습니다.
                      <br />
                      <strong>관리자 확인 후</strong> 이용권이 활성화됩니다.
                      <br />
                      확인이 끝나면 이 화면에서 결제 없이 상차림으로 입장할 수 있습니다.
                    </>
                  ) : (
                    <>
                      성심 일반 <strong>1,100원</strong> · 성심 프리미엄 <strong>11,000원</strong> (1회).
                      <br />
                      카드·계좌이체·간편결제·<strong>포인트 결제</strong>가 가능합니다.
                      <br />
                      결제 후 상차림으로 이어집니다.
                    </>
                  )}
                </p>
                {compactFeatures && (
                  <button
                    type="button"
                    onClick={() => setShowHeroDetail(false)}
                    style={{
                      margin: 0,
                      border: "none",
                      background: "transparent",
                      color: theme.helpText || theme.muted,
                      fontSize: 12,
                      fontFamily: FONT,
                      cursor: "pointer",
                    }}
                  >
                    접기
                  </button>
                )}
              </>
            )}
            {!isTrial && passUsedNotice && (
              <p
                role="status"
                style={{
                  margin: 0,
                  maxWidth: 520,
                  padding: "14px 16px",
                  borderRadius: 2,
                  background: "rgba(27,94,59,0.08)",
                  border: "1px solid rgba(27,94,59,0.22)",
                  color: "#1B5E3B",
                  fontSize: 13,
                  lineHeight: 1.8,
                  wordBreak: "keep-all",
                }}
              >
                제사가 종료되어 1회 이용권이 소멸되었습니다.
                <br />
                다시 이용하시려면 이용권을 구매해 주세요.
              </p>
            )}
            {!isTrial && launchError && (
              <p
                role="alert"
                style={{
                  margin: 0,
                  maxWidth: 520,
                  padding: "12px 16px",
                  borderRadius: 2,
                  background: "rgba(168,50,50,0.08)",
                  border: "1px solid rgba(168,50,50,0.22)",
                  color: "#8A2020",
                  fontSize: 13,
                  lineHeight: 1.6,
                }}
              >
                {launchError}
              </p>
            )}
            {!isTrial && accessLoading && (
              <p style={{ margin: 0, fontSize: 13, color: theme.muted }}>이용권 확인 중…</p>
            )}
            {!isTrial && (
              <button
                type="button"
                onClick={() => navigate("/service-select?mode=trial")}
                aria-label="무료체험 경험하세요"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  margin: 0,
                  padding: isApp ? "12px 18px" : "12px 20px",
                  borderRadius: 2,
                  border: `1.5px solid ${theme.link}`,
                  background: "rgba(255,255,255,0.72)",
                  color: theme.link,
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                  fontFamily: FONT,
                  boxShadow: "0 2px 8px rgba(26,22,19,0.06)",
                }}
              >
                <span
                  aria-hidden
                  style={{
                    boxSizing: "border-box",
                    width: 28,
                    height: 28,
                    minWidth: 28,
                    maxWidth: 28,
                    minHeight: 28,
                    maxHeight: 28,
                    aspectRatio: "1 / 1",
                    borderRadius: "50%",
                    background: theme.link,
                    color: "#FBF7ED",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 12,
                    fontWeight: 800,
                    letterSpacing: "-0.02em",
                    flex: "0 0 28px",
                    flexShrink: 0,
                    padding: 0,
                    overflow: "hidden",
                  }}
                >
                  15
                </span>
                초 무료체험
              </button>
            )}
            {isTrial && (
              <button
                type="button"
                onClick={() => navigate("/service-select")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  margin: 0,
                  padding: "12px 18px",
                  borderRadius: 2,
                  border: `1.5px solid ${theme.link}`,
                  background: "rgba(255,255,255,0.72)",
                  color: theme.link,
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                  fontFamily: FONT,
                }}
              >
                실이용 · 이용권 예약하기 →
              </button>
            )}
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: isApp
              ? "1fr"
              : `repeat(auto-fit, minmax(${tokens.gridMin}px, 1fr))`,
            gap: tokens.gap,
            alignItems: "stretch",
          }}
        >
          {PLANS.map((plan) => (
            <PlanCard
              key={plan.key}
              plan={plan}
              isTrial={isTrial}
              onSelect={handleSelect}
              owned={!isTrial && !!passForPlan(plan)}
              pendingDeposit={!isTrial && !!pendingForPlan(plan)}
              launching={launchingKey === plan.key}
              tokens={tokens}
              compactFeatures={compactFeatures}
              isApp={isApp}
            />
          ))}
        </div>

        <div
          style={{
            marginTop: 40,
            textAlign: "center",
            padding: "20px 24px",
            background: theme.helpBg,
            borderRadius: 2,
            border: `1px solid ${theme.helpBorder}`,
          }}
        >
          <p style={{ fontSize: 13, color: theme.helpText, lineHeight: 1.7, margin: 0 }}>
            서비스 선택에 어려움이 있으시면{" "}
            <button
              onClick={() => navigate("/consultation")}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                color: theme.link,
                fontWeight: 600,
                fontSize: 13,
                fontFamily: FONT,
                textDecoration: "underline",
              }}
            >
              상담 신청
            </button>
            을 통해 문의해 주십시오.
            <br />
            운영 시간 내 담당자가 안내해 드리겠습니다. (평일 09:00 – 18:00)
          </p>
        </div>
      </main>

      <footer
        style={{
          background: theme.footerBg,
          color: "rgba(245,239,224,0.55)",
          textAlign: "center",
          fontSize: 12,
          padding: "20px 24px max(20px, env(safe-area-inset-bottom))",
          lineHeight: 1.7,
        }}
      >
        <p style={{ margin: 0 }}>
          © 2026 이루소 · Eruso Co., Ltd. &nbsp;|&nbsp; 이루소 온라인 추모 플랫폼
        </p>
        <SiteLegalLinks variant="dark" />
      </footer>

      {jesaLaunch && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            background: "rgba(26,22,19,0.45)",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 420,
              background: "#FFFCF7",
              borderRadius: 2,
              padding: "28px 24px",
              boxShadow: "0 16px 48px rgba(26,22,19,0.2)",
            }}
          >
            <h2 style={{ margin: "0 0 10px", fontSize: 18, color: "#1A1613" }}>
              상차림 입장 준비 완료
            </h2>
            <p style={{ margin: "0 0 20px", fontSize: 14, color: "#5C554E", lineHeight: 1.7 }}>
              브라우저가 자동으로 새 창을 열지 못했습니다. 아래 버튼으로{" "}
              <strong>{jesaLaunch.title}</strong>에 입장해 주세요.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setJesaLaunch(null)}
                style={{
                  minHeight: 44,
                  padding: "0 16px",
                  borderRadius: 2,
                  border: "1px solid rgba(26,22,19,0.15)",
                  background: "transparent",
                  color: "#5C554E",
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: FONT,
                }}
              >
                닫기
              </button>
              <button
                type="button"
                onClick={() => {
                  openInNewTab(jesaLaunch.url);
                  setJesaLaunch(null);
                }}
                style={{
                  minHeight: 44,
                  padding: "0 18px",
                  borderRadius: 2,
                  border: "none",
                  background: "#A83232",
                  color: "#fff",
                  fontWeight: 700,
                  cursor: "pointer",
                  fontFamily: FONT,
                }}
              >
                상차림 열기 →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PlanCard({
  plan,
  isTrial,
  onSelect,
  owned = false,
  pendingDeposit = false,
  launching = false,
  tokens,
  compactFeatures = false,
  isApp = false,
}) {
  const [hovered, setHovered] = React.useState(false);
  const [showMoreFeatures, setShowMoreFeatures] = React.useState(false);
  const disabled = !!plan.comingSoon || (!isTrial && !plan.url) || launching || pendingDeposit;
  const subtitle = isTrial ? plan.subtitleTrial : plan.subtitlePaid;
  const desc = isTrial
    ? plan.descTrial
    : owned
    ? "1회 이용권이 준비되어 있습니다. 제사 종료 전까지 다시 입장할 수 있습니다."
    : pendingDeposit
    ? "입금 접수 후 관리자 확인을 기다리고 있습니다. 확인이 끝나면 바로 입장할 수 있습니다."
    : plan.descPaid;
  const features = (isTrial ? plan.featuresTrial : plan.featuresPaid || []).map(normalizeFeature);
  // 앱: 가격까지만 노출, 혜택 전부는 ? 로 접기
  const visibleFeatures =
    compactFeatures && !showMoreFeatures ? [] : features;
  const hiddenCount =
    compactFeatures && !showMoreFeatures ? features.length : 0;
  const cta = isTrial
    ? plan.ctaTrial
    : launching
    ? "입장 준비 중…"
    : owned
    ? "상차림 입장"
    : pendingDeposit
    ? "입금 확인 대기 중"
    : plan.ctaPaid;

  const trialTone = isTrial ? (TRIAL_CARD[plan.key] || TRIAL_CARD.standard) : null;
  const badgeColor = trialTone ? trialTone.badgeColor : plan.badgeColor;
  const badgeBg = trialTone ? trialTone.badgeBg : plan.badgeBg;
  const ctaBg = trialTone ? trialTone.ctaBg : plan.ctaBg;
  const ctaHover = trialTone ? trialTone.ctaHover : plan.ctaHover;
  const ink = isTrial ? "#2A2A2E" : "#1A1613";
  const muted = isTrial ? "#6E6E76" : "#5C554E";
  const soft = isTrial ? "#8A8A92" : "#A39A92";
  const body = isTrial ? "#4A4A52" : "#3D3833";

  const cardBg = plan.comingSoon
    ? (trialTone ? trialTone.cardBg : "rgba(255,252,247,0.7)")
    : trialTone
    ? trialTone.cardBg
    : plan.highlight
    ? "#FFFFFF"
    : "#FFFCF7";

  const cardBorder = plan.comingSoon
    ? (trialTone ? trialTone.border : "1.5px dashed rgba(47,93,80,0.45)")
    : trialTone
    ? (plan.highlight ? trialTone.highlightBorder : trialTone.border)
    : plan.highlight
    ? "2px solid #A83232"
    : "1.5px solid rgba(26,22,19,0.12)";

  const cardShadow = hovered
    ? (trialTone ? trialTone.shadowHover : "0 16px 48px rgba(26,22,19,0.14)")
    : trialTone
    ? trialTone.shadow
    : plan.highlight
    ? "0 8px 32px rgba(168,50,50,0.12)"
    : "0 4px 16px rgba(26,22,19,0.06)";

  const showDesc = !compactFeatures || owned || pendingDeposit;
  const pad = tokens?.cardPad ?? 28;
  const titleSize = tokens?.title ?? 20;
  const priceSize = tokens?.price ?? 22;
  const bodySize = tokens?.body ?? 14;

  return (
    <div
      onMouseEnter={() => !disabled && setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      data-module-id={plan.moduleId}
      data-product-id={plan.productId}
      style={{
        background: cardBg,
        border: cardBorder,
        borderRadius: isApp ? 16 : 20,
        padding: pad,
        position: "relative",
        opacity: plan.comingSoon ? 0.92 : 1,
        boxShadow: cardShadow,
        transform: hovered && !isApp ? "translateY(-4px)" : "none",
        transition: "all 0.25s ease",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {plan.highlight && !plan.comingSoon && (
        <div
          style={{
            position: "absolute",
            top: -13,
            left: "50%",
            transform: "translateX(-50%)",
            background: isTrial ? "#3D3D44" : "#A83232",
            color: isTrial ? "#F5F5F6" : "#FBF7ED",
            fontSize: 11,
            fontWeight: 700,
            padding: "4px 16px",
            borderRadius: 2,
            letterSpacing: "0.1em",
            whiteSpace: "nowrap",
          }}
        >
          {isTrial ? "체험 · 프리미엄" : "✦ 추천 서비스"}
        </div>
      )}

      {plan.comingSoon && (
        <div
          style={{
            position: "absolute",
            top: -13,
            left: "50%",
            transform: "translateX(-50%)",
            background: isTrial ? "#6E6E76" : "#2F5D50",
            color: "#FBF7ED",
            fontSize: 11,
            fontWeight: 700,
            padding: "4px 16px",
            borderRadius: 2,
            letterSpacing: "0.1em",
            whiteSpace: "nowrap",
          }}
        >
          확장 슬롯 · 준비 중
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: isApp ? 10 : 16 }}>
        <span
          style={{
            width: isApp ? 32 : 36,
            height: isApp ? 32 : 36,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "'Noto Serif KR', serif",
            fontWeight: 700,
            fontSize: isApp ? 14 : 16,
            color: plan.comingSoon ? "#FBF7ED" : badgeColor,
            background: plan.comingSoon ? (isTrial ? "#6E6E76" : "#2F5D50") : "transparent",
            border: plan.comingSoon ? "none" : `1px solid ${badgeColor}`,
          }}
        >
          {plan.mark}
        </span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: badgeColor,
            background: badgeBg,
            padding: "3px 10px",
            borderRadius: 2,
            letterSpacing: "0.05em",
          }}
        >
          {plan.badge}
        </span>
      </div>

      <h2
        style={{
          fontSize: titleSize,
          fontWeight: 700,
          fontFamily: "'Noto Serif KR', serif",
          color: ink,
          margin: "0 0 4px",
          lineHeight: 1.3,
        }}
      >
        {plan.title}
      </h2>
      <p
        style={{
          fontSize: 12,
          color: soft,
          letterSpacing: "0.12em",
          margin: isApp ? "0 0 10px" : "0 0 14px",
          fontWeight: 500,
        }}
      >
        {subtitle}
      </p>

      {!isTrial && plan.priceLabel && (
        <p
          style={{
            margin: isApp ? "0 0 10px" : "0 0 14px",
            fontSize: priceSize,
            fontWeight: 700,
            color: plan.badgeColor,
            fontFamily: "'Noto Serif KR', serif",
          }}
        >
          {plan.priceLabel}
        </p>
      )}
      {isTrial && !plan.comingSoon && (
        <p
          style={{
            margin: isApp ? "0 0 10px" : "0 0 14px",
            fontSize: isApp ? 16 : 18,
            fontWeight: 700,
            color: badgeColor,
            fontFamily: "'Noto Serif KR', serif",
          }}
        >
          무료 · 15초
        </p>
      )}

      {showDesc && (
        <p
          style={{
            fontSize: bodySize,
            color: muted,
            lineHeight: 1.6,
            margin: isApp ? "0 0 12px" : "0 0 20px",
            ...(compactFeatures
              ? {
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }
              : null),
          }}
        >
          {desc}
        </p>
      )}

      <div
        style={{
          height: 1,
          background: isTrial ? "rgba(40,40,45,0.10)" : "rgba(26,22,19,0.08)",
          margin: isApp ? "0 0 12px" : "0 0 20px",
        }}
      />

      <ul style={{ listStyle: "none", padding: 0, margin: isApp ? "0 0 12px" : "0 0 24px", flex: 1 }}>
        {visibleFeatures.map((f, i) => (
          <li
            key={`${f.label}-${i}`}
            style={{
              fontSize: isApp ? 12 : 13,
              color: body,
              padding: isApp ? "3px 0" : "5px 0",
              display: "flex",
              alignItems: "flex-start",
              gap: 8,
              lineHeight: 1.5,
            }}
          >
            <span
              style={{
                color: badgeColor,
                fontWeight: 700,
                flexShrink: 0,
                marginTop: 1,
              }}
            >
              ✓
            </span>
            {f.label}
          </li>
        ))}
        {compactFeatures && hiddenCount > 0 && (
          <li style={{ listStyle: "none", padding: "6px 0 4px" }}>
            <button
              type="button"
              onClick={() => setShowMoreFeatures(true)}
              aria-label={`포함 혜택 ${hiddenCount}개 더보기`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 0",
                border: "none",
                background: "transparent",
                color: muted,
                fontSize: 14,
                fontWeight: 700,
                fontFamily: FONT,
                cursor: "pointer",
              }}
            >
              <span
                style={{
                  boxSizing: "border-box",
                  width: 32,
                  height: 32,
                  minWidth: 32,
                  maxWidth: 32,
                  minHeight: 32,
                  maxHeight: 32,
                  aspectRatio: "1 / 1",
                  borderRadius: "50%",
                  border: `2px solid ${badgeColor}`,
                  color: badgeColor,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 18,
                  fontWeight: 800,
                  lineHeight: 1,
                  flex: "0 0 32px",
                  flexShrink: 0,
                  padding: 0,
                  overflow: "hidden",
                }}
              >
                ?
              </span>
              포함 혜택 {hiddenCount}개
            </button>
          </li>
        )}
        {compactFeatures && showMoreFeatures && (
          <li style={{ listStyle: "none", padding: "2px 0 0" }}>
            <button
              type="button"
              onClick={() => setShowMoreFeatures(false)}
              style={{
                border: "none",
                background: "transparent",
                color: soft,
                fontSize: 11,
                fontFamily: FONT,
                cursor: "pointer",
                padding: 0,
              }}
            >
              접기
            </button>
          </li>
        )}
      </ul>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect(plan)}
        style={{
          width: "100%",
          padding: "13px 0",
          background: disabled
            ? (isTrial ? "#C8C8CE" : "#C9C2B8")
            : hovered
            ? ctaHover
            : ctaBg,
          color: isTrial ? "#F5F5F6" : "#FBF7ED",
          border: "none",
          borderRadius: 2,
          fontSize: 14,
          fontWeight: 700,
          cursor: disabled ? "not-allowed" : "pointer",
          fontFamily: FONT,
          transition: "background 0.2s",
          letterSpacing: "0.03em",
        }}
      >
        {cta}{disabled ? "" : " →"}
      </button>
    </div>
  );
}
