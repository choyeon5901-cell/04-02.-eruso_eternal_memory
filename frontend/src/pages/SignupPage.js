import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { checkLoginId, signupUser } from "../api/authApi";
import { getCurrentUser, loginUser, loginUserWithToken } from "../auth";
import API from "../api";
import AuthShell from "../components/AuthShell";
import TermsAgreement, { validateRequiredTerms, termsPayloadFromAgreed } from "../components/TermsAgreement";
import "../App.css";
import { mergePlansForDisplay, PLAN_LIST } from "../data/planCatalog";

const LOGIN_ID_RE = /^[a-zA-Z0-9_]{4,20}$/;

function formatSignupError(error) {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    return detail.map((d) => d?.msg || d).filter(Boolean).join("\n") || "회원가입 중 오류가 발생했습니다.";
  }
  if (error?.response?.status === 409) {
    return "이미 사용 중인 아이디 또는 이메일입니다. 다른 정보로 다시 시도해 주세요.";
  }
  if (error?.message) return error.message;
  return "회원가입 중 오류가 발생했습니다.";
}

function SignupPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const presetPlan = (searchParams.get("plan") || "FREE").toUpperCase();
  const fromQuery = searchParams.get("from") || "";
  const returnPath = location.state?.from
    || (fromQuery === "service-select"
      ? (searchParams.get("mode") === "trial" ? "/service-select?mode=trial" : "/service-select")
      : (fromQuery === "jesa-premium" || fromQuery === "jesa-standard") ? "/service-select" : "");
  const signupGuide =
    returnPath.startsWith("/service-select") || fromQuery === "service-select"
      ? "온라인 제사당 이용을 위해 이루소 회원가입이 필요합니다. (무료·유료 모두 이용 가능)"
      : fromQuery === "jesa-premium" || fromQuery === "jesa-standard"
        ? "온라인 제사당 이용을 위해 이루소 회원가입이 필요합니다. 가입 후 제사당에서 로그인해 주세요."
      : fromQuery === "consultation"
        ? "온라인 추모관 개설 신청이 접수되었습니다. 회원가입을 완료하시면 관리자 확인 후 추모관을 개설해 드립니다."
      : fromQuery === "social"
        ? "카카오·네이버 로그인은 회원가입 완료 후 이용할 수 있습니다. 먼저 가입을 진행해 주세요."
        : location.state?.reason === "signup_required"
          ? "서비스 이용을 위해 회원가입이 필요합니다."
          : "";

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [plans, setPlans] = useState(PLAN_LIST);
  const [selectedPlan, setSelectedPlan] = useState(
    ["FREE", "PRESERVE", "SHARE", "ETERNAL"].includes(presetPlan) ? presetPlan : "FREE"
  );
  const [agreed, setAgreed] = useState({
    all: false,
    service: false,
    privacyPolicy: false,
    privacy: false,
    marketing: false,
  });
  const [step, setStep] = useState(1);
  const [loginId, setLoginId] = useState("");
  const [loginIdCheck, setLoginIdCheck] = useState({ status: "idle", message: "" });
  // status: idle | checking | available | taken | invalid
  const [checkingLoginId, setCheckingLoginId] = useState(false);

  const selectedPlanInfo = plans.find((p) => p.code === selectedPlan) || plans[0];

  const handleLoginIdChange = (value) => {
    const next = value.replace(/\s/g, "");
    setLoginId(next);
    setLoginIdCheck({ status: "idle", message: "", checkedId: "" });
  };

  const handleCheckLoginId = async () => {
    const lid = loginId.trim();
    if (!lid) {
      setLoginIdCheck({ status: "invalid", message: "아이디를 입력해 주세요." });
      return;
    }
    if (!LOGIN_ID_RE.test(lid)) {
      setLoginIdCheck({
        status: "invalid",
        message: "아이디는 영문/숫자/밑줄(_) 4~20자로 입력해 주세요.",
      });
      return;
    }
    setCheckingLoginId(true);
    setLoginIdCheck({ status: "checking", message: "확인 중…" });
    try {
      const res = await checkLoginId(lid);
      if (res?.available) {
        setLoginIdCheck({
          status: "available",
          message: res.message || "사용 가능한 아이디입니다.",
          checkedId: lid,
        });
      } else {
        setLoginIdCheck({
          status: res?.reason === "invalid_format" ? "invalid" : "taken",
          message: res?.message || "이미 사용 중인 아이디입니다.",
          checkedId: "",
        });
      }
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setLoginIdCheck({
        status: "invalid",
        message: typeof detail === "string" ? detail : "중복 확인에 실패했습니다. 잠시 후 다시 시도해 주세요.",
        checkedId: "",
      });
    } finally {
      setCheckingLoginId(false);
    }
  };

  useEffect(() => {
    const user = getCurrentUser({ context: "user" });
    if (!user) return;
    if (returnPath.startsWith("/service-select")) {
      navigate(returnPath, { replace: true });
    } else {
      navigate("/home", { replace: true });
    }
  }, [navigate, returnPath]);

  useEffect(() => {
    let cancelled = false;
    API.get("/v1/plans")
      .then((res) => {
        const list = res.data?.plans || [];
        if (!cancelled && list.length) setPlans(mergePlansForDisplay(list));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("password") || "");
    const passwordConfirm = String(formData.get("passwordConfirm") || "");
    const email = String(formData.get("email") || "").trim();
    const lid = loginId.trim();

    if (!LOGIN_ID_RE.test(lid)) {
      window.alert("아이디는 영문/숫자/밑줄(_) 4~20자로 입력해 주세요.");
      return;
    }
    if (loginIdCheck.status !== "available" || loginIdCheck.checkedId !== lid) {
      window.alert("아이디 중복확인을 완료해 주세요.");
      return;
    }
    if (password !== passwordConfirm) {
      window.alert("비밀번호가 일치하지 않습니다.");
      return;
    }
    if (!email) {
      window.alert("이메일을 입력해 주세요. (계정 구분에 필요합니다)");
      return;
    }
    const name = String(formData.get("name") || "").trim();
    const phone = String(formData.get("phone") || "").trim();
    const phoneDigits = phone.replace(/\D/g, "");
    if (!name) {
      window.alert("이름을 입력해 주세요.");
      return;
    }
    if (phoneDigits.length < 10) {
      window.alert("휴대폰 번호를 입력해 주세요. (상담 접수와 이름·연락처로 연결됩니다)");
      return;
    }
    if (!selectedPlan) {
      window.alert("요금제를 선택해 주세요.");
      return;
    }
    const termsError = validateRequiredTerms(agreed);
    if (termsError) {
      window.alert(termsError);
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await signupUser({
        loginId: lid,
        password,
        passwordConfirm,
        name,
        phone,
        email,
        userType: "visitor",
        verificationLevel: "level1_view",
        planCode: selectedPlan,
        ...termsPayloadFromAgreed(agreed),
      });

      const access = user?.access_token || null;
      const refresh = user?.refresh_token || null;
      if (access) {
        loginUserWithToken(user, access, refresh);
      } else {
        loginUser(user);
      }

      if (fromQuery === "consultation" && !user.payment_required) {
        window.alert(
          "회원가입이 완료되었습니다.\n관리자 승인 후 추모관이 개설되면 이메일·문자로 안내드립니다."
        );
        navigate("/home", { replace: true });
      } else if (user.payment_required) {
        window.alert("회원가입이 완료되었습니다.\n선택하신 유료 요금제 결제를 이어서 진행해 주세요.");
        navigate(`/pricing?plan=${encodeURIComponent(user.selected_plan || selectedPlan)}`, { replace: true });
      } else if (user.upsell_plan || selectedPlan === "FREE") {
        const upsell = user.upsell_plan || "PRESERVE";
        window.alert(
          "회원가입이 완료되었습니다.\n" +
          "회원 정보는 그대로 유지됩니다.\n" +
          "기억의 보존(9,900원/년) 요금제로 업그레이드하시면 더 넓은 추모 공간을 이용하실 수 있습니다."
        );
        navigate(`/pricing?plan=${encodeURIComponent(upsell)}&from=signup-free`, { replace: true });
      } else if (returnPath.startsWith("/service-select")) {
        window.alert("회원가입이 완료되었습니다.\n온라인 제사당 선택 화면으로 이동합니다.");
        navigate(returnPath, { replace: true });
      } else {
        window.alert("회원가입이 완료되었습니다.");
        navigate("/home", { replace: true });
      }
    } catch (error) {
      console.error("회원가입 실패:", error);
      window.alert(formatSignupError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      cardMaxWidth={null}
      cardClassName={`signup-glass-card signup-glass-card--compact${step === 1 ? " signup-glass-card--plans" : " signup-glass-card--account"}`}
      panelAlign="start"
      scrollMode={step === 1 ? "document" : "viewport"}
    >
      <div className={`signup-page${step === 1 ? " signup-page--plans" : " signup-page--account"}`}>
        <header className="signup-page__header">
          <div className="signup-page__steps" aria-label="회원가입 단계">
            <span className={`signup-page__step${step === 1 ? " is-active" : ""}`}>1. 요금제</span>
            <span className="signup-page__step-divider" aria-hidden="true" />
            <span className={`signup-page__step${step === 2 ? " is-active" : ""}`}>2. 계정정보</span>
          </div>
          <h1 className="signup-page__title">{step === 1 ? "회원가입" : "계정 정보 입력"}</h1>
          {signupGuide && (
            <p className="signup-page__guide" title={signupGuide}>{signupGuide}</p>
          )}
        </header>

        {step === 1 ? (
          <>
            <style>{`
              .login-main--doc-scroll .signup-page--plans,
              .signup-page--plans {
                display: flex !important;
                flex-direction: column !important;
                flex: none !important;
                height: auto !important;
                max-height: none !important;
                overflow: visible !important;
              }
              .signup-page--plans .signup-page__scroll {
                flex: none !important;
                overflow: visible !important;
                min-height: 0 !important;
                height: auto !important;
              }
              .signup-page--plans .pkg-top-cards--plans {
                display: flex !important;
                flex-direction: column !important;
                flex-wrap: nowrap !important;
                align-items: stretch !important;
                gap: 10px !important;
                width: 100% !important;
                height: auto !important;
                grid-template-columns: none !important;
              }
              @media (min-width: 901px) {
                .signup-page--plans .pkg-top-cards--plans {
                  display: grid !important;
                  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
                  gap: 12px !important;
                }
              }
              .signup-page--plans .package-card {
                display: flex !important;
                flex-direction: column !important;
                position: relative !important;
                width: 100% !important;
                max-width: 100% !important;
                height: auto !important;
                min-height: 0 !important;
                box-sizing: border-box !important;
              }
              .signup-page--plans .package-card .pkg-price {
                margin-top: 8px !important;
              }
              .signup-page--plans .signup-page__actions {
                position: relative !important;
                z-index: 2;
                margin-top: 14px !important;
                width: 100% !important;
              }
            `}</style>
            <div className="signup-page__scroll">
              <div className="signup-page__panel">
                <div className="package-selector-top" aria-label="요금제 선택">
                  <div className="pkg-top-copy">
                    <p className="eyebrow dark">Plans</p>
                    <h2>무료 1 · 유료 3 요금제</h2>
                    <p>3개월 무료 체험으로 전 기능을 경험해 보세요. 필요에 따라 기억의 보존·공유·영속으로 이어가실 수 있습니다.</p>
                  </div>

                  <div
                    className="pkg-top-cards pkg-top-cards--plans"
                    role="radiogroup"
                    aria-label="요금제 선택"
                  >
                    {plans.map((plan) => {
                      const code = plan.code;
                      const active = selectedPlan === code;
                      const isFree = !plan.is_paid && plan.price_krw === 0;
                      return (
                        <label
                          key={code}
                          className={`package-card${active ? " active" : ""}${plan.premium ? " package-card--premium" : ""}`}
                          style={{
                            width: "100%",
                            maxWidth: "100%",
                            height: "auto",
                            minHeight: 0,
                            display: "flex",
                            flexDirection: "column",
                            boxSizing: "border-box",
                          }}
                        >
                          <input
                            type="radio"
                            name="planCode"
                            value={code}
                            checked={active}
                            onChange={() => setSelectedPlan(code)}
                          />
                          <em className={`pkg-badge ${isFree ? "free" : "paid"}`}>
                            {isFree ? "무료" : "유료"}
                          </em>
                          <strong>{plan.name}</strong>
                          <span className="package-card__features">
                            {(plan.highlights || []).map((h) => (
                              <span key={h}>· {h}</span>
                            ))}
                          </span>
                          <b className="pkg-price" style={{ marginTop: 8 }}>
                            {plan.price_label || (isFree ? "0원/3개월 무료" : `${Number(plan.price_krw).toLocaleString()}원`)}
                          </b>
                        </label>
                      );
                    })}
                  </div>

                  <p className="pkg-top-cta">
                    <Link to="/pricing" className="pkg-pricing-link">요금제 자세히 보기</Link>
                  </p>
                </div>

                {signupGuide && (
                  <p className="signup-page__guide signup-page__guide--below-plans" title={signupGuide}>
                    {signupGuide}
                  </p>
                )}

                <p className="signup-page__note">유료 요금제는 가입 후 결제 화면으로 이어집니다.</p>
              </div>
            </div>
            <div className="signup-page__actions" style={{ position: "relative", zIndex: 2, marginTop: 14 }}>
              <button type="button" className="signup-page__primary" onClick={() => setStep(2)}>
                다음
              </button>
            </div>
          </>
        ) : (
          <>
            <form id="signup-account-form" className="signup-page__form-body auth-form signup-form-compact" onSubmit={handleSubmit} autoComplete="on">
              <div className="signup-selected-plan signup-selected-plan--inline">
                <span>
                  <strong>{selectedPlanInfo?.name}</strong>
                  <em> · {selectedPlanInfo?.price_label || "무료"}</em>
                </span>
                <button type="button" className="signup-selected-plan__change" onClick={() => setStep(1)}>
                  요금제 변경
                </button>
              </div>

              <div className="signup-form-grid signup-form-grid--account">
                <label className="signup-login-id-field">
                  아이디 <span className="req">*</span>
                  <div className="signup-login-id-row">
                    <input
                      name="loginId"
                      value={loginId}
                      onChange={(e) => handleLoginIdChange(e.target.value)}
                      autoComplete="username"
                      placeholder="영문/숫자 4~20자"
                      pattern="[a-zA-Z0-9_]{4,20}"
                      required
                    />
                    <button
                      type="button"
                      className="signup-login-id-check"
                      onClick={handleCheckLoginId}
                      disabled={checkingLoginId || isSubmitting}
                    >
                      {checkingLoginId ? "확인 중" : "중복확인"}
                    </button>
                  </div>
                  {loginIdCheck.message ? (
                    <span
                      className={`signup-login-id-msg signup-login-id-msg--${loginIdCheck.status}`}
                      role="status"
                    >
                      {loginIdCheck.message}
                    </span>
                  ) : null}
                </label>
                <label>
                  이름 <span className="req">*</span>
                  <input name="name" autoComplete="name" placeholder="실명" required />
                </label>
                <label>
                  비밀번호 <span className="req">*</span>
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="8자 이상"
                    minLength={8}
                    required
                  />
                </label>
                <label>
                  비밀번호 확인 <span className="req">*</span>
                  <input
                    name="passwordConfirm"
                    type="password"
                    autoComplete="new-password"
                    placeholder="재입력"
                    minLength={8}
                    required
                  />
                </label>
                <label>
                  이메일 <span className="req">*</span>
                  <input name="email" autoComplete="email" placeholder="example@eruso.com" type="email" required />
                </label>
                <label>
                  휴대폰 <span className="req">*</span>
                  <input name="phone" autoComplete="tel" placeholder="010-0000-0000" type="tel" required />
                </label>
              </div>

              <fieldset className="signup-terms-fieldset signup-terms-fieldset--dense">
                <legend className="signup-terms-fieldset__legend">약관 동의 <span className="req">*</span></legend>
                <TermsAgreement agreed={agreed} onChange={setAgreed} variant="dense" />
              </fieldset>
            </form>
            <div className="signup-page__actions signup-form-actions signup-page__actions--account">
              <button type="button" className="signup-page__ghost" onClick={() => setStep(1)}>
                이전
              </button>
              <button type="submit" form="signup-account-form" className="signup-page__primary" disabled={isSubmitting}>
                {isSubmitting
                  ? "가입 처리 중…"
                  : selectedPlan === "FREE"
                    ? "무료로 회원가입"
                    : "회원가입 후 결제하기"}
              </button>
            </div>
          </>
        )}

        <div className={`signup-page__footer${step === 2 ? " signup-page__footer--account" : ""}`}>
          이미 계정이 있으신가요?{" "}
          <Link to="/login">로그인</Link>
        </div>
      </div>
    </AuthShell>
  );
}

export default SignupPage;
