import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { useEffect } from "react";
import Layout                from "./components/Layout";
import MemorialRoomPage      from "./pages/MemorialRoomPage";
import UserHomePage          from "./pages/UserHomePage";
import MemorialDetail        from "./pages/MemorialDetail";
import FuneralFacilityPage   from "./pages/FuneralFacilityPage";
import NationalCemeteryPage  from "./pages/NationalCemeteryPage";
import MemorialPublicView    from "./pages/MemorialPublicView";
import FuneralNoticePage     from "./pages/FuneralNoticePage";
import FuneralNoticeAdminPage from "./pages/FuneralNoticeAdminPage";
import DeceasedMediaAdminPage from "./pages/DeceasedMediaAdminPage";
import DeceasedMediaUploadPage from "./pages/DeceasedMediaUploadPage";
import AdminUserAssignmentPage from "./pages/AdminUserAssignmentPage";
import AnniversaryNotifyAdminPage from "./pages/AnniversaryNotifyAdminPage";
import JesaSessionsAdminPage from "./pages/JesaSessionsAdminPage";
import MyFuneralNoticesPage  from "./pages/MyFuneralNoticesPage";
import MyNoticesPage         from "./pages/MyNoticesPage";
import MyIlchonPage          from "./pages/MyIlchonPage";
import MyFamilyPage          from "./pages/MyFamilyPage";
import IlchonInvitePage      from "./pages/IlchonInvitePage";
import FamilyInvitePage      from "./pages/FamilyInvitePage";
import AppInstallPage        from "./pages/AppInstallPage";
import CMSAdminPage          from "./pages/CMSAdminPage";
import { DashboardPopupPage } from "./components/admin/DashboardTab";
import { VisitUrlPopupPage } from "./components/admin/VisitUrlPanel";
import ConsultationAdminPage from "./pages/ConsultationAdminPage";
import ConsultationPage      from "./pages/ConsultationPage";
import UserSiteModalHost from "./components/UserSiteModalHost";
import LoginPage             from "./pages/LoginPage";
import AdminLoginPage        from "./pages/AdminLoginPage";
import SignupPage            from "./pages/SignupPage";
import LegalDocumentPage     from "./pages/LegalDocumentPage";
import MyPage                from "./pages/MyPage";
import FindAccountPage       from "./pages/FindAccountPage";
import HelpTopicPage         from "./pages/HelpTopicPage";
import DisplayGuidePage      from "./pages/DisplayGuidePage";
import AdminDisplayGuidePage from "./pages/AdminDisplayGuidePage";
import SchedulePage          from "./pages/SchedulePage";
import AIContentPage         from "./pages/AIContentPage";
import ProtectedAdminRoute   from "./components/ProtectedAdminRoute";
import KioskApp              from "./pages/kiosk/KioskApp";
import KioskHomePage         from "./pages/KioskHomePage";
import KioskLocationPage     from "./pages/KioskLocationPage";
import KioskMemorialPage     from "./pages/KioskMemorialPage";
import KioskAiContentPage    from "./pages/KioskAiContentPage";
import KioskFacilityInfoPage from "./pages/KioskFacilityInfoPage";
import PublicMemorialWallPage from "./pages/PublicMemorialWallPage";
import SocialCallbackPage    from "./pages/SocialCallbackPage";
import PricingPage           from "./pages/PricingPage";
import PointsPage            from "./pages/PointsPage";
import ServiceSelectPage     from "./pages/ServiceSelectPage";
import JesaTrialDemoPage     from "./pages/JesaTrialDemoPage";
import GlobalDisplayGuide    from "./components/GlobalDisplayGuide";
import SkipLinks             from "./components/SkipLinks";
import PilotNoticeModal      from "./components/PilotNoticeModal";
import PaymentCheckoutPage   from "./pages/payment/PaymentCheckoutPage";
import PaymentSuccessPage    from "./pages/payment/PaymentSuccessPage";
import PaymentFailPage       from "./pages/payment/PaymentFailPage";
import PublicHomePage        from "./pages/PublicHomePage";
import CommunityFeedbackPage from "./pages/CommunityFeedbackPage";
import { initStorageSync, getCurrentUser, isAdmin } from "./auth";
import { initContrastMode } from "./contrastMode";
import { initTextScale } from "./textScale";
import { trackPageVisit } from "./utils/pageVisit";
import { startElevisorPresence } from "./elevisorPresence";
/* 디자인 시스템 데모 (배포 전 제거됨) */
// import ErusoDemo            from "./pages/ErusoDemo";
// import ErusoButtonDemo      from "./components/ErusoButton.demo";
// import ErusoSystemDemo      from "./pages/ErusoSystemDemo";

// /home 은 사용자 홈. 관리자 세션이면 관리 목록(/admin/home)으로 보냄.
function AdminOrUserHome() {
  const userSession = getCurrentUser({ context: "user" });
  const adminSession = getCurrentUser({ context: "admin" });
  // 사용자로 로그인한 경우 → 사용자 홈
  if (userSession) {
    return (
      <ProtectedAdminRoute allowAdmin><UserHomePage /></ProtectedAdminRoute>
    );
  }
  // 관리자만 로그인된 상태로 /home 접근 → 관리 목록
  if (adminSession && isAdmin(adminSession)) {
    return <Navigate to="/admin/home" replace />;
  }
  return (
    <ProtectedAdminRoute allowAdmin><UserHomePage /></ProtectedAdminRoute>
  );
}

/** 무료체험(?mode=trial)은 비로그인 허용 · 유료 예약은 가입/로그인 필요 */
function ServiceSelectRoute() {
  const [params] = useSearchParams();
  if (params.get("mode") === "trial") {
    return <ServiceSelectPage />;
  }
  return (
    <ProtectedAdminRoute allowAdmin redirectTo="/signup">
      <ServiceSelectPage />
    </ProtectedAdminRoute>
  );
}

/** 탭 간 세션 동기화 — 같은 영역(관리자/사용자) 탭만 반응 */
function StorageSyncWatcher() {
  const navigate = useNavigate();
  useEffect(() => {
    const cleanup = initStorageSync({
      onLogout: () => {
        const path = window.location.pathname;
        const isAdminPath =
          path.startsWith("/admin") || path.startsWith("/consultations");
        navigate(isAdminPath ? "/admin-login" : "/login", { replace: true });
      },
    });
    return cleanup;
  }, [navigate]);
  return null;
}

/** Elevisor 동시접속: userId / guestId heartbeat */
function ElevisorPresence() {
  useEffect(() => startElevisorPresence(), []);
  return null;
}

/** 사용자·공개 페이지 URL 접속 기록 (관리자 경로 제외) */
function PageVisitTracker() {
  const location = useLocation();
  useEffect(() => {
    const path = location.pathname || "/";
    if (
      path.startsWith("/admin")
      || path.startsWith("/consultations")
      || path.startsWith("/admin-login")
    ) {
      return undefined;
    }
    trackPageVisit({ path });
    return undefined;
  }, [location.pathname]);
  return null;
}

function App() {
  useEffect(() => {
    initContrastMode();
    initTextScale();
  }, []);
  return (
    <Router>
      <SkipLinks />
      <StorageSyncWatcher />
      <ElevisorPresence />
      <PageVisitTracker />
      <GlobalDisplayGuide />
      <PilotNoticeModal />
      <UserSiteModalHost />
      <Routes>

        {/* ── 공개 메인 (검색등록: 로그인-only 거부 방지) ── */}
        <Route path="/" element={<PublicHomePage />} />

        {/* ── 공개 페이지 ── */}
        <Route path="/login"         element={<LoginPage />} />
        <Route path="/admin-login"   element={<AdminLoginPage />} />
        <Route path="/signup"        element={<SignupPage />} />
        <Route path="/legal/:docId"  element={<LegalDocumentPage />} />
        <Route path="/find-account"  element={<FindAccountPage />} />
        <Route path="/help/:topicId" element={<HelpTopicPage />} />
        <Route path="/guide/display" element={<DisplayGuidePage />} />
        <Route path="/guide/display/admin" element={<AdminDisplayGuidePage />} />
        {/* 소셜 로그인 콜백 */}
        <Route path="/auth/kakao/callback" element={<SocialCallbackPage />} />
        <Route path="/auth/naver/callback" element={<SocialCallbackPage />} />
        <Route path="/auth/google/callback" element={<SocialCallbackPage />} />

        {/* Phase 4 — 요금제·포인트 화면 */}
        <Route path="/pricing"         element={<PricingPage />} />
        <Route path="/points"          element={<PointsPage />} />
        <Route path="/service-select"  element={<ServiceSelectRoute />} />
        <Route path="/jesa-trial/demo" element={<JesaTrialDemoPage />} />

        {/* 결제 체크아웃 (구독 / 포인트) — PG 연동 전 mock confirm 지원 */}
        <Route path="/payment/subscription" element={<PaymentCheckoutPage kind="subscription" />} />
        <Route path="/payment/points"       element={<PaymentCheckoutPage kind="points" />} />
        <Route path="/payment/success"      element={<PaymentSuccessPage />} />
        <Route path="/payment/fail"         element={<PaymentFailPage />} />
        <Route path="/payment/points/success" element={<PaymentSuccessPage />} />
        <Route path="/payment/points/fail"    element={<PaymentFailPage />} />

        <Route path="/memorial/:id/view"   element={<MemorialPublicView />} />
        <Route path="/memorial/:id/public" element={<MemorialPublicView />} />
        <Route path="/memorial/:id/notice" element={<FuneralNoticePage />} />
        <Route path="/memorials/wall"      element={<PublicMemorialWallPage />} />
        <Route path="/kiosk/memorial-wall" element={<PublicMemorialWallPage />} />
        <Route path="/funeral-facility"    element={<FuneralFacilityPage />} />
        <Route path="/national-cemetery"   element={<NationalCemeteryPage />} />

        {/* ── 키오스크 (로그인 불필요) ── */}
        <Route path="/kiosk"               element={<KioskApp />} />
        <Route path="/kiosk/menu"          element={<KioskHomePage />} />
        <Route path="/kiosk/location"      element={<KioskLocationPage />} />
        <Route path="/kiosk/memorial"      element={<KioskMemorialPage />} />
        <Route path="/kiosk/ai-content"    element={<KioskAiContentPage />} />
        <Route path="/kiosk/facility-info" element={<KioskFacilityInfoPage />} />

        {/* ── /home: 관리자=Layout 포함, 일반사용자=레이아웃 없음 ── */}
        <Route path="/home" element={<AdminOrUserHome />} />

        <Route path="/admin/dashboard/popup/:card" element={
          <ProtectedAdminRoute adminOnly>
            <DashboardPopupPage />
          </ProtectedAdminRoute>
        } />
        <Route path="/admin/page-visits/popup" element={
          <ProtectedAdminRoute adminOnly>
            <VisitUrlPopupPage />
          </ProtectedAdminRoute>
        } />
        <Route element={
          <ProtectedAdminRoute adminOnly>
            <Layout />
          </ProtectedAdminRoute>
        }>
          <Route path="/admin/home" element={<MemorialRoomPage />} />
          <Route path="/admin/funeral-notices" element={<FuneralNoticeAdminPage />} />
          <Route path="/admin/deceased-media" element={<DeceasedMediaAdminPage />} />
          <Route path="/admin/user-assignments" element={<AdminUserAssignmentPage />} />
          <Route path="/admin/anniversary-notify" element={<AnniversaryNotifyAdminPage />} />
          <Route path="/admin/jesa-sessions" element={<JesaSessionsAdminPage />} />
          <Route path="/admin/dashboard" element={<CMSAdminPage section="dashboard" />} />
          <Route path="/admin/stats" element={<CMSAdminPage section="stats" />} />
          <Route path="/admin/page-visits" element={<CMSAdminPage section="page-visits" />} />
          <Route path="/admin/community" element={<CMSAdminPage section="community" board="all" />} />
          <Route path="/admin/community/user" element={<Navigate to="/admin/community" replace />} />
          <Route path="/admin/community/homepage" element={<Navigate to="/admin/community" replace />} />
          <Route path="/consultations" element={<ConsultationAdminPage />} />
          <Route path="/admin" element={<CMSAdminPage section="system" />} />
        </Route>

        {/* ── 상담 문의 (비로그인도 접근 가능) ── */}
        <Route path="/consultation" element={<ConsultationPage />} />
        <Route path="/community/*" element={<CommunityFeedbackPage board="homepage" />} />
        <Route path="/my/community/*" element={
          <ProtectedAdminRoute allowAdmin><CommunityFeedbackPage board="user" /></ProtectedAdminRoute>
        } />

        {/* ── 사용자 전용 페이지 (사이드바 없음) ── */}
        <Route path="/mypage" element={
          <ProtectedAdminRoute allowAdmin><MyPage /></ProtectedAdminRoute>
        } />
        <Route path="/my/funeral-notices" element={
          <ProtectedAdminRoute allowAdmin><MyFuneralNoticesPage /></ProtectedAdminRoute>
        } />
        <Route path="/my/notices" element={
          <ProtectedAdminRoute allowAdmin><MyNoticesPage /></ProtectedAdminRoute>
        } />
        <Route path="/my/ilchon" element={
          <ProtectedAdminRoute allowAdmin><MyIlchonPage /></ProtectedAdminRoute>
        } />
        <Route path="/my/family" element={
          <ProtectedAdminRoute allowAdmin><MyFamilyPage /></ProtectedAdminRoute>
        } />
        <Route path="/ilchon/invite/:code" element={<IlchonInvitePage />} />
        <Route path="/family/invite" element={<FamilyInvitePage />} />
        <Route path="/family/invite/:code" element={<FamilyInvitePage />} />
        <Route path="/app/install" element={<AppInstallPage />} />
        <Route path="/memorial/:id" element={
          <ProtectedAdminRoute allowAdmin><MemorialDetail /></ProtectedAdminRoute>
        } />
        <Route path="/memorial/:id/deceased-media" element={
          <ProtectedAdminRoute allowAdmin><DeceasedMediaUploadPage /></ProtectedAdminRoute>
        } />
        <Route path="/memorial/:id/schedule" element={
          <ProtectedAdminRoute allowAdmin><SchedulePage /></ProtectedAdminRoute>
        } />
        <Route path="/memorial/:id/ai-content" element={
          <ProtectedAdminRoute allowAdmin><AIContentPage /></ProtectedAdminRoute>
        } />

        {/* 구 /cms 경로 리다이렉트 */}
        <Route path="/cms" element={<Navigate to="/admin/home" replace />} />

        {/* 디자인 시스템 데모 라우트 제거됨 (배포 환경) */}

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
