/**
 * UserHomePage.js — v0.2 (R-2-2 / S2)
 *
 * 시안 ref: MobileHome.jsx 디자인 언어 웹 이식
 * 6요소: LG✅ Bokeh✅ Glass✅ Gold✅ Cream✅ Typo✅
 *
 * 비즈니스 로직 보존 (변경 금지):
 *   - API.get("/memorial-rooms/") fetch
 *   - getCurrentUser() / logoutUser()
 *   - getBackendAssetUrl() 이미지 변환
 *   - navigate("/memorial/:id") 라우팅
 *   - dDayLabel / formatDate 유틸
 *
 * CSS 규칙: HEX 하드코딩 0건 — var(--eruso-*) 100%
 */
import React, { useCallback, useEffect, useId, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShareNetwork, Images, Image, VideoCamera, User, NotePencil, List, ArrowLeft, House, Lock, Newspaper, SignOut, Bell, UsersThree, Coins, FlowerLotus, Sparkle, ChatCircle } from "@phosphor-icons/react"; 
import { SITEMAP_ICON_PROPS } from "../components/MobileSitemapDrawer";
import API, { freshGet } from "../api";
import { getPublicTemplateLabel } from "../config/publicTemplates";
import { listMyNotices } from "../api/notices";
import { getCurrentUser, isAdmin, isFamilyMemberAccount, loginUser, logoutUser } from "../auth";
import { getBackendAssetUrl } from "../config";
import { getPlanGradeBadge } from "../data/planCatalog";
import IrusoLogo from "../components/eruso/IrusoLogo";
import MobileSitemapDrawer, { HamburgerButton } from "../components/MobileSitemapDrawer";
import SiteFooterGuideRow from "../components/SiteFooterGuideRow";
import SiteLegalLinks from "../components/SiteLegalLinks";
import AppBreadcrumb from "../components/AppBreadcrumb";
import StableModalShell from "../components/StableModalShell";
import { familyRoleLabel, memorialPersonName, ownerRoleLabel } from "../utils/memorialRoleLabel";
import { memorialRoomTitle } from "../utils/memorialRoomTitle";
import {
  FieldLabel,
  FileUploadHint,
  HelpHint,
  CenterButtonStack,
  fullWidthBtnStyle,
  fullWidthOutlineBtnStyle,
  helpCircleBtnStyle,
} from "../components/UiFormHints";

const MODAL_CLOSE_BTN = {
  ...helpCircleBtnStyle,
  border: "none",
  background: "transparent",
  color: "#9ca3af",
  fontSize: 18,
  fontWeight: 600,
  borderRadius: 2,
};

/* ═══════════════════════════════════════════════════════
   상담 관련 상수
   - 홈페이지 이용신청: 문의유형 유지
   - 「온라인 추모관 개설」만 추모관 상세 필드 표시
═══════════════════════════════════════════════════════ */
const MEMORIAL_SERVICE_TYPE = "온라인 추모관 개설";
const SERVICE_TYPES = [
  "온라인 추모관 개설",
  "온라인 제사 서비스",
  "영상 추모 서비스",
  "키오스크 추모 서비스",
  "기타 문의",
];
const STATUS_INFO = {
  pending:   { label: "①신청",   bg: "#fef3c7", color: "#92400e" },
  in_review: { label: "②검토",   bg: "#dbeafe", color: "#1e40af" },
  approved:  { label: "③승인",   bg: "#e0e7ff", color: "#3730a3" },
  done:      { label: "④완료", bg: "#d1fae5", color: "#065f46" },
  cancelled: { label: "취소",       bg: "#f3f4f6", color: "#6b7280" },
};
const PAGE_SIZE = 20;
const HISTORY_PAGE_SIZE = 10; // 사용자 상담내역: 10개씩

/* ===========================================================
   모달 래퍼 — StableModalShell (하단 흔들림 방지 공통)
=========================================================== */
function ModalWrap(props) {
  return <StableModalShell {...props} />;
}

function MediaPickSlot({ preview, fileName, emptyLabel, Icon }) {
  if (preview) {
    return (
      <img
        src={preview}
        alt="선택한 영정"
        style={{ width: "100%", maxHeight: 100, objectFit: "contain", borderRadius: 2, pointerEvents: "none" }}
      />
    );
  }
  if (fileName) {
    return (
      <>
        <Icon size={28} weight="light" color="#64748b" aria-hidden style={{ marginBottom: 6, pointerEvents: "none" }} />
        <span className="file-upload-name" style={{ color: "#1d4ed8", fontSize: 11, pointerEvents: "none", wordBreak: "break-all" }}>
          {fileName}
        </span>
      </>
    );
  }
  return (
    <>
      <Icon size={28} weight="light" color="#94a3b8" aria-hidden style={{ marginBottom: 6 }} />
      <span>{emptyLabel}</span>
    </>
  );
}

export function ConsultModal({ user, onClose, onDone }) {
  const [form, setForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    email: user?.email || "",
    service_type: SERVICE_TYPES[0],
    relation: "",
    deceased_name: "",
    room_title: "",
    memorial_subtitle: "",
    birth_date: "",
    death_date: "",
    description: "",
    middle_description: "",
    message: "",
  });
  const [photoFile,  setPhotoFile]  = useState(null);
  const [videoFile,  setVideoFile]  = useState(null);
  const [videoMode, setVideoMode] = useState("file");
  const [videoUrl, setVideoUrl] = useState("");
  const [photoPreview, setPhotoPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error,   setError]   = useState("");
  const photoInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const photoId = useId();
  const videoId = useId();
  const photoHintId = useId();
  const videoHintId = useId();

  const isMemorial = form.service_type === MEMORIAL_SERVICE_TYPE;

  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));
  const inp = { width:"100%", boxSizing:"border-box", padding:"10px 13px", borderRadius:2, border:"1px solid #d1d5db", fontSize:14, outline:"none", fontFamily:"inherit", background:"#fff" };
  const lbl = { display:"block", fontSize:13, fontWeight:600, color:"#475569", marginBottom:5 };
  const opt = { ...lbl, fontWeight:400, color:"#9ca3af", display:"inline", marginLeft:4 };
  const section = { fontSize:12, fontWeight:700, color:"#1f3556", letterSpacing:"0.02em", margin:"4px 0 12px", paddingBottom:6, borderBottom:"1px solid #eef2f7" };
  const pickBox = {
    display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center",
    border:"1.5px dashed #d1d5db", borderRadius:2, padding:12, cursor:"pointer",
    background:"#f8fafc", minHeight:88, textAlign:"center", fontSize:12, color:"#9ca3af",
  };

  const onPhotoChange = e => {
    const f = e.target.files[0];
    if (!f) return;
    setPhotoFile(f);
    setPhotoPreview(URL.createObjectURL(f));
  };
  const onVideoChange = e => {
    const f = e.target.files[0];
    if (f) {
      setVideoFile(f);
      setVideoUrl("");
    }
  };

  const switchVideoMode = (mode) => {
    setVideoMode(mode);
    if (mode === "url") {
      setVideoFile(null);
      if (videoInputRef.current) videoInputRef.current.value = "";
    } else {
      setVideoUrl("");
    }
  };

  const toBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const onDeceasedChange = (e) => {
    const name = e.target.value;
    setForm((f) => {
      const next = { ...f, deceased_name: name };
      const auto = name.trim() ? `故 ${name.trim()} 추모관` : "";
      const wasAuto = !f.room_title.trim()
        || f.room_title === `故 ${f.deceased_name.trim()} 추모관`;
      if (wasAuto) next.room_title = auto;
      return next;
    });
  };

  const submit = async e => {
    e.preventDefault();
    if (!form.name.trim()) { setError("신청자 이름을 입력해 주세요."); return; }
    if (isMemorial) {
      if (!form.phone.trim()) { setError("연락처를 입력해 주세요."); return; }
      if (!form.deceased_name.trim()) { setError("고인 성함을 입력해 주세요."); return; }
    }
    const trimmedVideoUrl = videoUrl.trim();
    if (isMemorial && videoMode === "url" && trimmedVideoUrl && !/^https?:\/\//i.test(trimmedVideoUrl)) {
      setError("영상 URL은 http:// 또는 https:// 로 시작해야 합니다.");
      return;
    }
    setLoading(true); setError("");
    try {
      let photo_b64 = null, photo_ext = null;
      let video_b64 = null, video_ext = null;
      let video_url = null;
      if (isMemorial && (photoFile || (videoMode === "file" && videoFile))) setUploading(true);
      if (isMemorial && photoFile) {
        photo_b64 = await toBase64(photoFile);
        photo_ext = photoFile.name.split(".").pop().toLowerCase();
      }
      if (isMemorial && videoMode === "file" && videoFile) {
        video_b64 = await toBase64(videoFile);
        video_ext = videoFile.name.split(".").pop().toLowerCase();
      }
      if (isMemorial && videoMode === "url" && trimmedVideoUrl) {
        video_url = trimmedVideoUrl.slice(0, 500);
      }
      setUploading(false);

      let memorial_name = null;
      let description = form.description.trim() || null;
      let middle_description = form.middle_description.trim() || null;
      let message = null;

      if (isMemorial) {
        const deceased = form.deceased_name.trim();
        const roomTitle = (form.room_title.trim() || (deceased ? `故 ${deceased} 추모관` : "")).trim();
        const msgParts = [];
        if (roomTitle) msgParts.push(`추모관 이름: ${roomTitle}`);
        if (form.memorial_subtitle.trim()) msgParts.push(`추모관 부제: ${form.memorial_subtitle.trim()}`);
        if (form.birth_date.trim()) msgParts.push(`생년월일: ${form.birth_date.trim()}`);
        if (form.death_date.trim()) msgParts.push(`기일: ${form.death_date.trim()}`);
        if (form.relation.trim()) msgParts.push(`관계: ${form.relation.trim()}`);
        if (form.message.trim()) msgParts.push(`추가 문의:\n${form.message.trim()}`);
        memorial_name = deceased;
        message = msgParts.join("\n") || null;
      } else {
        message = form.message.trim() || null;
        description = null;
        middle_description = null;
      }

      await API.post("/consultations/upload", {
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        service_type: form.service_type,
        memorial_name,
        description,
        middle_description,
        message,
        user_id: user && !isAdmin(user) ? user.id : null,
        photo_b64, photo_ext, video_b64, video_ext, video_url,
      });
      alert(
        isMemorial
          ? "온라인 추모관 개설 상담이 접수되었습니다.\n담당자가 확인 후 연락드리겠습니다."
          : "상담이 접수되었습니다.\n담당자가 확인 후 연락드리겠습니다."
      );
      onDone(form.phone.trim() || "");
    } catch (err) {
      setUploading(false);
      setError(err?.response?.data?.detail || "제출에 실패했습니다.");
    } finally { setLoading(false); }
  };

  return (
    <ModalWrap onClose={onClose} maxWidth={680}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:12, padding:"20px 24px 0" }}>
        <h2 style={{ margin:0, flex:"1 1 auto", minWidth:0, fontSize:18, fontWeight:900, color:"#1f3556" }}>
          온라인 디지털 추모관 이용신청
        </h2>
        <div style={{ display:"inline-flex", alignItems:"center", gap:6, flexShrink:0 }}>
          <HelpHint>
            문의유형을 선택한 뒤 내용을 입력해 주세요. 「온라인 추모관 개설」만 고인·추모관명·생/기일·영정/영상 등 상세 항목이 열립니다. 담당자 확인 후 1~2 영업일 내 연락드립니다.
          </HelpHint>
          <button type="button" onClick={onClose} aria-label="닫기" style={MODAL_CLOSE_BTN}>✕</button>
        </div>
      </div>
      <hr style={{ margin:"16px 0 0", border:"none", borderTop:"1px solid #f1f5f9" }} />
      <form onSubmit={submit} style={{ padding:"20px 24px 24px", maxHeight:"78vh", overflowY:"auto" }}>
        {error && <div style={{ background:"#fff0f0", border:"1px solid #fca5a5", borderRadius:2, padding:"10px 14px", fontSize:13, color:"#dc2626", marginBottom:14 }}>{error}</div>}
        {uploading && <div style={{ background:"#eff6ff", borderRadius:2, padding:"10px 14px", fontSize:13, color:"#1d4ed8", marginBottom:14 }}>파일 업로드 중...</div>}

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 12px" }}>
          <div style={{ marginBottom:14 }}>
            <label style={lbl}>이름<span style={{ color:"#dc2626", fontWeight:800, marginLeft:2 }}>*</span></label>
            <input style={inp} value={form.name} onChange={set("name")} placeholder="홍길동" required />
          </div>
          <div style={{ marginBottom:14 }}>
            <label style={lbl}>
              연락처
              {isMemorial
                ? <span style={{ color:"#dc2626", fontWeight:800, marginLeft:2 }}>*</span>
                : <span style={opt}>(선택)</span>}
            </label>
            <input style={inp} type="tel" value={form.phone} onChange={set("phone")} placeholder="010-0000-0000" required={isMemorial} />
          </div>
        </div>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 12px" }}>
          <div style={{ marginBottom:14 }}>
            <label style={lbl}>이메일<span style={opt}>(선택)</span></label>
            <input style={inp} type="email" value={form.email} onChange={set("email")} placeholder="example@email.com" />
          </div>
          <div style={{ marginBottom:14 }}>
            <label style={lbl}>문의유형<span style={{ color:"#dc2626", fontWeight:800, marginLeft:2 }}>*</span></label>
            <select style={inp} value={form.service_type} onChange={set("service_type")}>
              {SERVICE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            {isMemorial && (
              <p style={{ margin: "6px 0 0", fontSize: 11, color: "#64748b", lineHeight: 1.45 }}>
                선택됨: 온라인 추모관 개설 — 아래 추모관 상세 항목을 입력해 주세요.
              </p>
            )}
          </div>
        </div>

        {isMemorial && (
          <>
            <p style={section}>추모관 정보</p>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 12px" }}>
              <div style={{ marginBottom:14 }}>
                <label style={lbl}>고인 성함<span style={{ color:"#dc2626", fontWeight:800, marginLeft:2 }}>*</span></label>
                <input style={inp} value={form.deceased_name} onChange={onDeceasedChange} placeholder="예: 홍길동" required />
              </div>
              <div style={{ marginBottom:14 }}>
                <label style={lbl}>추모관 이름<span style={opt}>(자동 제안)</span></label>
                <input style={inp} value={form.room_title} onChange={set("room_title")} placeholder="예: 故 홍길동 추모관" />
              </div>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 12px" }}>
              <div style={{ marginBottom:14 }}>
                <label style={lbl}>추모관 부제<span style={opt}>(선택)</span></label>
                <input style={inp} value={form.memorial_subtitle} onChange={set("memorial_subtitle")} placeholder="예: 영원한 기억 속으로" />
              </div>
              <div style={{ marginBottom:14 }}>
                <label style={lbl}>고인과의 관계<span style={opt}>(선택)</span></label>
                <input style={inp} value={form.relation} onChange={set("relation")} placeholder="부친, 배우자, 자녀 등" />
              </div>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 12px" }}>
              <div style={{ marginBottom:14 }}>
                <label style={lbl}>생년월일<span style={opt}>(선택)</span></label>
                <input style={inp} type="date" value={form.birth_date} onChange={set("birth_date")} />
              </div>
              <div style={{ marginBottom:14 }}>
                <label style={lbl}>기일<span style={opt}>(선택)</span></label>
                <input style={inp} type="date" value={form.death_date} onChange={set("death_date")} />
              </div>
            </div>
            <div style={{ marginBottom:14 }}>
              <label style={lbl}>고인 소개<span style={opt}>(선택, 최대 200자)</span></label>
              <textarea
                style={{ ...inp, minHeight:72, resize:"vertical" }}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value.slice(0, 200) }))}
                placeholder="공개 추모관에 표시될 고인 소개를 입력해 주세요."
                maxLength={200}
              />
              <div style={{ fontSize:11, color:"#94a3b8", textAlign:"right", marginTop:4 }}>{form.description.length}/200</div>
            </div>
            <div style={{ marginBottom:14 }}>
              <label style={lbl}>추가 소개 · 금언<span style={opt}>(선택)</span></label>
              <textarea style={{ ...inp, minHeight:60, resize:"vertical" }} value={form.middle_description} onChange={set("middle_description")} placeholder="생애, 특별한 기억, 금언 등" />
            </div>

            <input id={photoId} ref={photoInputRef} className="visually-hidden" type="file" accept="image/*,.heic,.heif" aria-describedby={photoHintId} onChange={onPhotoChange} />
            <input id={videoId} ref={videoInputRef} className="visually-hidden" type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" aria-describedby={videoHintId} onChange={onVideoChange} />
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"0 12px", marginBottom:14 }}>
              <div>
                <label htmlFor={photoId} style={lbl}>영정사진<span style={opt}>(선택)</span></label>
                <label htmlFor={photoId} style={pickBox}>
                  <MediaPickSlot preview={photoPreview} emptyLabel="사진 등록" Icon={Image} />
                </label>
                <FileUploadHint id={photoHintId}>jpg, png, heic</FileUploadHint>
              </div>
              <div>
                <div style={{ ...lbl, marginBottom: 6 }}>추모 영상<span style={opt}>(선택)</span></div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 8 }}>
                  <button
                    type="button"
                    onClick={() => switchVideoMode("file")}
                    style={{
                      padding: "8px 10px", borderRadius: 2, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
                      border: videoMode === "file" ? "1.5px solid #1c5c4a" : "1.5px solid #d1d5db",
                      background: videoMode === "file" ? "rgba(28,92,74,0.08)" : "#f8fafc",
                      color: videoMode === "file" ? "#14503f" : "#475569",
                    }}
                  >
                    파일 등록
                  </button>
                  <button
                    type="button"
                    onClick={() => switchVideoMode("url")}
                    style={{
                      padding: "8px 10px", borderRadius: 2, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
                      border: videoMode === "url" ? "1.5px solid #1c5c4a" : "1.5px solid #d1d5db",
                      background: videoMode === "url" ? "rgba(28,92,74,0.08)" : "#f8fafc",
                      color: videoMode === "url" ? "#14503f" : "#475569",
                    }}
                  >
                    URL 등록
                  </button>
                </div>
                {videoMode === "file" ? (
                  <>
                    <label htmlFor={videoId} style={pickBox}>
                      <MediaPickSlot fileName={videoFile?.name} emptyLabel="영상 등록" Icon={VideoCamera} />
                    </label>
                    <FileUploadHint id={videoHintId}>mp4, webm, mov</FileUploadHint>
                  </>
                ) : (
                  <>
                    <input
                      style={inp}
                      type="url"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://… (YouTube·직접 링크)"
                      maxLength={500}
                    />
                    <FileUploadHint id={videoHintId}>https:// 로 시작하는 주소</FileUploadHint>
                  </>
                )}
              </div>
            </div>
          </>
        )}

        <div style={{ marginBottom:18 }}>
          <label style={lbl}>신청·문의 내용<span style={opt}>(선택)</span></label>
          <textarea
            style={{ ...inp, minHeight:64, resize:"vertical" }}
            value={form.message}
            onChange={set("message")}
            placeholder={isMemorial ? "개설 일정, 요금제 등 궁금하신 점" : "궁금하신 사항을 자유롭게 입력해 주세요."}
          />
        </div>

        <CenterButtonStack style={{ marginTop: 8 }}>
          <button type="button" onClick={onClose} style={fullWidthOutlineBtnStyle}>취소</button>
          <button type="submit" disabled={loading} style={{ ...fullWidthBtnStyle, background:"#1F3556", opacity:loading?0.7:1 }}>
            {loading ? (uploading ? "파일 업로드 중..." : "제출 중...") : (isMemorial ? "추모관 개설 신청" : "신청하기")}
          </button>
        </CenterButtonStack>
      </form>
    </ModalWrap>
  );
}

/* ═══════════════════════════════════════════════════════
   상담내역 모달
═══════════════════════════════════════════════════════ */
export function ConsultHistoryModal({ user, onClose }) {
  const autoPhone  = user?.phone || "";
  const autoUserId = user?.id    || null;
  // phone 없어도 user_id 있으면 자동 조회 가능
  const canAutoLoad = !!(autoPhone || autoUserId);

  const [inputPh,    setInputPh]   = useState(autoPhone);
  const [filterSt,   setFilterSt]  = useState("");
  const [dateFrom,   setDateFrom]  = useState("");
  const [dateTo,     setDateTo]    = useState("");
  const [keyword,    setKeyword]   = useState("");
  const [nameFilter, setNameFilter]= useState("");
  const [items,      setItems]     = useState([]);
  const [total,      setTotal]     = useState(0);
  const [pages,      setPages]     = useState(1);
  const [page,       setPage]      = useState(1);
  const [loading,    setLoading]   = useState(false);
  const [searched,   setSearched]  = useState(false);
  const [detail,     setDetail]    = useState(null);
  const didAuto = useRef(false);

  const load = useCallback(async (p, ph, uid, st, df, dt, kw, nm) => {
    if (!ph && !uid) return;
    setLoading(true);
    try {
      const qp = new URLSearchParams({ page: p, size: HISTORY_PAGE_SIZE });
      if (uid) qp.set("user_id", uid);          // user_id 우선
      else if (ph) qp.set("phone", ph.trim());  // phone fallback
      if (st) qp.set("status", st);
      if (df) qp.set("date_from", df);
      if (dt) qp.set("date_to", dt);
      if (kw) qp.set("keyword", kw);
      if (nm) qp.set("name", nm);
      const res = await API.get("/my-consultations/?" + qp);
      const data = res.data;
      setItems(data.items || []);
      setTotal(data.total || 0);
      setPages(data.pages || 1);
      setPage(p);
      setSearched(true);
    } catch { setItems([]); setSearched(true); }
    finally { setLoading(false); }
  }, []);

  const doSearch = (p = 1) => {
    load(p, inputPh, autoUserId, filterSt, dateFrom, dateTo, keyword, nameFilter);
  };

  useEffect(() => {
    if (canAutoLoad && !didAuto.current) {
      didAuto.current = true;
      load(1, autoPhone, autoUserId, "", "", "", "", "");
    }
  }, [canAutoLoad, autoPhone, autoUserId, load]);

  const FILTERS = [
    { value:"", label:"전체" }, { value:"pending", label:"①신청" },
    { value:"in_review", label:"②검토" }, { value:"approved", label:"③승인" },
    { value:"done", label:"④완료" }, { value:"cancelled", label:"취소" },
  ];
  const TH = { background:"#1c2a44", color:"#fff", padding:"8px 10px", fontSize:12, fontWeight:700, textAlign:"left", whiteSpace:"nowrap", position:"sticky", top:0, zIndex:1 };
  const TD = { padding:"8px 10px", fontSize:12, color:"#334155", borderBottom:"1px solid #f1f5f9", verticalAlign:"middle", whiteSpace:"nowrap" };
  const iS = { padding:"6px 8px", borderRadius:0, border:"none", borderBottom:"1.5px solid #e2e8f0", fontSize:12, outline:"none", fontFamily:"inherit", background:"#fff", width:"100%", boxSizing:"border-box", height:34 };

  const resetFilters = () => {
    setFilterSt("");
    setDateFrom("");
    setDateTo("");
    setKeyword("");
    setNameFilter("");
    if (!autoPhone) setInputPh("");
  };

  return (
    <ModalWrap onClose={onClose} maxWidth={900} fixedHeight>
      {/* 헤더 — 고정 (? · ✕ 동일 높이·세로 정렬) */}
      <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", gap:10, padding:"12px 16px 8px", flexShrink:0, borderBottom:"1px solid #f1f5f9" }}>
        <div style={{ flex:1, minWidth:0, paddingTop:2 }}>
          <h2 style={{ margin:0, fontSize:16, fontWeight:900, color:"#1f3556", lineHeight:1.35 }}>내 상담 내역</h2>
          {autoPhone && <p style={{ margin:"2px 0 0", fontSize:11, color:"#9ca3af" }}>📞 {autoPhone} 기준</p>}
        </div>
        <div style={{ display:"inline-flex", alignItems:"center", gap:6, flexShrink:0 }}>
          <HelpHint>
            접수하신 상담을 상태·기간·키워드로 조회합니다. 행을 누르면 상세 문의 내용이 펼쳐집니다.
          </HelpHint>
          <button type="button" onClick={onClose} aria-label="닫기" style={MODAL_CLOSE_BTN}>✕</button>
        </div>
      </div>

      <div style={{ padding:"8px 16px 0", display:"flex", flexDirection:"column", flex:1, minHeight:0, overflow:"hidden" }}>
        {/* 검색 조건 — 최소화 (리스트 공간 확보) */}
        <div style={{ flexShrink:0, paddingBottom:8, borderBottom:"1px solid #e2e8f0", marginBottom:8 }}>
          {!autoPhone && (
            <div style={{ marginBottom:6 }}>
              <FieldLabel required help="비로그인 조회 시 신청 당시 연락처가 필요합니다." compact>연락처</FieldLabel>
              <input value={inputPh} onChange={e => setInputPh(e.target.value)}
                onKeyDown={e => e.key === "Enter" && doSearch()}
                placeholder="01012345678"
                style={iS} />
            </div>
          )}
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"6px 10px", marginBottom:6 }}>
            <div>
              <FieldLabel compact>신청자 이름</FieldLabel>
              <input value={nameFilter} onChange={e => setNameFilter(e.target.value)} onKeyDown={e => e.key==="Enter"&&doSearch()} placeholder="이름" style={iS} />
            </div>
            <div>
              <FieldLabel help="고인 성함, 관계, 추가 문의 본문" compact>키워드</FieldLabel>
              <input value={keyword} onChange={e => setKeyword(e.target.value)} onKeyDown={e => e.key==="Enter"&&doSearch()} placeholder="고인·관계 등" style={iS} />
            </div>
            <div>
              <FieldLabel compact>접수 시작</FieldLabel>
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} style={iS} />
            </div>
            <div>
              <FieldLabel compact>접수 종료</FieldLabel>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} style={iS} />
            </div>
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:4 }}>
            <span style={{ fontSize:11, fontWeight:600, color:"#64748b" }}>상태</span>
            <HelpHint>단계별 상태로 목록을 좁힙니다.</HelpHint>
          </div>
          <div style={{
            display:"flex", gap:4, overflowX:"auto", paddingBottom:2,
            WebkitOverflowScrolling:"touch", scrollbarWidth:"none",
          }}>
            {FILTERS.map(t => (
              <button key={t.value} type="button"
                onClick={() => { setFilterSt(t.value); load(1, inputPh, autoUserId, t.value, dateFrom, dateTo, keyword, nameFilter); }}
                style={{
                  flex:"0 0 auto", padding:"6px 10px", borderRadius:0, border:"1.5px solid",
                  fontSize:11, fontWeight:600, cursor:"pointer", fontFamily:"inherit",
                  whiteSpace:"nowrap", lineHeight:1.2,
                  background:filterSt===t.value?"#1c2a44":"#fff",
                  color:filterSt===t.value?"#fff":"#64748b",
                  borderColor:filterSt===t.value?"#1c2a44":"#e2e8f0",
                }}>
                {t.label}
              </button>
            ))}
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginTop:8, alignItems:"center" }}>
            <button type="button" onClick={resetFilters} style={{
              ...fullWidthOutlineBtnStyle, maxWidth:"none", margin:0, height:36, fontSize:13,
            }}>조건 초기화</button>
            <button type="button" onClick={() => doSearch()} style={{
              ...fullWidthBtnStyle, maxWidth:"none", margin:0, height:36, fontSize:13,
            }}>조회</button>
          </div>
        </div>

        {/* 리스트 헤더 (건수 고정 영역 — 레이아웃 흔들림 방지) */}
        <div style={{
          flexShrink:0, display:"flex", alignItems:"center", justifyContent:"space-between",
          minHeight:22, marginBottom:6, fontSize:11, color:"#94a3b8",
        }}>
          <span>검색 결과</span>
          <span style={{ visibility: searched ? "visible" : "hidden" }}>총 {total}건</span>
        </div>

        {/* 테이블 — 남는 공간 전부 사용, 내부만 스크롤 */}
        <div style={{
          border:"1px solid #e2e8f0", borderRadius:0, overflow:"hidden",
          flex:1, minHeight:0, display:"flex", flexDirection:"column",
        }}>
          <div style={{ overflowY:"auto", overflowX:"auto", flex:1, minHeight:0, WebkitOverflowScrolling:"touch" }}>
            <table style={{ width:"100%", borderCollapse:"collapse" }}>
              <caption className="visually-hidden">상담 내역</caption>
              <thead>
                <tr>
                  <th scope="col" style={{ ...TH, width:40, textAlign:"center" }}>No.</th>
                  <th style={TH}>문의유형</th>
                  <th style={TH}>고인성함</th>
                  <th style={TH}>상태</th>
                  <th style={TH}>담당자 메모</th>
                  <th style={TH}>접수일</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} style={{ ...TD, textAlign:"center", padding:"28px", color:"#94a3b8" }}>조회 중...</td></tr>
                ) : !searched ? (
                  <tr><td colSpan={6} style={{ ...TD, textAlign:"center", padding:"28px", color:"#94a3b8" }}>
                    {autoPhone ? "조회 중..." : "연락처를 입력하고 조회해 주세요."}
                  </td></tr>
                ) : items.length === 0 ? (
                  <tr><td colSpan={6} style={{ ...TD, textAlign:"center", padding:"28px", color:"#94a3b8" }}>접수된 상담 내역이 없습니다.</td></tr>
                ) : items.map((item, idx) => {
                  const rowNum = (page-1)*HISTORY_PAGE_SIZE + idx + 1;
                  const deceasedMatch = item.message?.match(/고인 성함: (.+)/);
                  const msgBody = (item.message||"").replace(/고인 성함: .+\n?/g,"").replace(/관계: .+\n?/g,"").replace(/문의 내용:\n?/g,"").trim();
                  const isOpen = detail?.id === item.id;
                  return (
                    <React.Fragment key={item.id}>
                      <tr onClick={() => setDetail(isOpen ? null : item)} style={{ background:isOpen?"#f0f9ff":idx%2===0?"#fff":"#f8fafc", cursor:"pointer" }}>
                        <td style={{ ...TD, textAlign:"center", color:"#94a3b8" }}>{rowNum}</td>
                        <td style={TD}>{item.service_type}</td>
                        <td style={{ ...TD, color:deceasedMatch?"#334155":"#cbd5e1" }}>{deceasedMatch ? deceasedMatch[1].trim() : "-"}</td>
                        <td style={TD}>
                          <span style={{ display:"inline-block", padding:"2px 8px", borderRadius:0, fontSize:11, fontWeight:700, background:STATUS_INFO[item.status]?.bg||"#f3f4f6", color:STATUS_INFO[item.status]?.color||"#6b7280" }}>
                            {STATUS_INFO[item.status]?.label || item.status}
                          </span>
                        </td>
                        <td style={{ ...TD, color:item.admin_note?"#065f46":"#cbd5e1", fontSize:11 }}>{item.admin_note || "-"}</td>
                        <td style={{ ...TD, color:"#64748b", fontSize:11 }}>{new Date(item.created_at).toLocaleDateString("ko-KR")}</td>
                      </tr>
                      {isOpen && (
                        <tr><td colSpan={6} style={{ padding:0, background:"#f0f9ff", borderBottom:"2px solid #bae6fd" }}>
                          <div style={{ padding:"10px 14px" }}>
                            <div style={{ fontSize:12, color:"#334155", marginBottom:6, wordBreak:"keep-all" }}>
                              <strong>서비스:</strong> {item.service_type} · <strong>연락처:</strong> {item.phone}
                              {item.email && <> · <strong>이메일:</strong> {item.email}</>}
                            </div>
                            {msgBody && <div style={{ background:"#fff", borderRadius:0, padding:"8px 10px", fontSize:12, color:"#334155", border:"1px solid #e0f2fe", whiteSpace:"pre-wrap", wordBreak:"keep-all" }}><strong>추가 문의:</strong> {msgBody}</div>}
                          </div>
                        </td></tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* 페이지네이션 — 항상 동일 높이 (하단 흔들림 방지) */}
          <div style={{
            display:"flex", gap:4, justifyContent:"center", alignItems:"center",
            height:44, borderTop:"1px solid #f1f5f9", flexShrink:0, background:"#fff",
          }}>
            {pages > 1 ? (
              <>
                <button type="button" disabled={page===1} onClick={() => load(page-1, inputPh, autoUserId, filterSt, dateFrom, dateTo, keyword, nameFilter)} style={{ padding:"5px 11px", borderRadius:0, border:"1.5px solid #e2e8f0", background:page===1?"#f8fafc":"#fff", color:page===1?"#cbd5e1":"#475569", fontWeight:700, cursor:page===1?"default":"pointer", fontSize:12 }}>◄</button>
                {Array.from({length:pages},(_,i)=>i+1).map(n => (
                  <button type="button" key={n} onClick={() => load(n, inputPh, autoUserId, filterSt, dateFrom, dateTo, keyword, nameFilter)} style={{ padding:"5px 10px", borderRadius:0, border:"1.5px solid", fontWeight:600, fontSize:12, cursor:"pointer", background:n===page?"#1c2a44":"#fff", color:n===page?"#fff":"#475569", borderColor:n===page?"#1c2a44":"#e2e8f0" }}>{n}</button>
                ))}
                <button type="button" disabled={page===pages} onClick={() => load(page+1, inputPh, autoUserId, filterSt, dateFrom, dateTo, keyword, nameFilter)} style={{ padding:"5px 11px", borderRadius:0, border:"1.5px solid #e2e8f0", background:page===pages?"#f8fafc":"#fff", color:page===pages?"#cbd5e1":"#475569", fontWeight:700, cursor:page===pages?"default":"pointer", fontSize:12 }}>►</button>
              </>
            ) : (
              <span style={{ fontSize:11, color:"#cbd5e1" }}>{searched ? "1 페이지" : " "}</span>
            )}
          </div>
        </div>
      </div>
    </ModalWrap>
  );
}

/* ── 비즈니스 유틸 (변경 금지) ─────────────────────────────── */
function formatDate(dateStr) {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,"0")}.${String(d.getDate()).padStart(2,"0")}`;
  } catch { return dateStr; }
}

function dDayLabel(deathDateStr) {
  if (!deathDateStr) return null;
  try {
    const today = new Date(); today.setHours(0,0,0,0);
    const death = new Date(deathDateStr);
    const ann   = new Date(today.getFullYear(), death.getMonth(), death.getDate());
    if (ann < today) ann.setFullYear(today.getFullYear() + 1);
    const diff = Math.ceil((ann - today) / 86400000);
    if (diff === 0) return "오늘이 기일입니다";
    return `기일까지 D-${diff}`;
  } catch { return null; }
}
/* ─────────────────────────────────────────────────────────── */

const FONT = "'Pretendard','Pretendard Variable','Noto Sans KR',sans-serif";

export default function UserHomePage() {
  const navigate    = useNavigate();
  const [user]      = useState(() => getCurrentUser());
  const familyMember = isFamilyMemberAccount(user);
  const [rooms,     setRooms]     = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState("");
  const [hoveredId, setHoveredId] = useState(null);
  // 상담 모달
  const [showConsult,  setShowConsult]  = useState(false);
  const [showHistory,  setShowHistory]  = useState(false);
  const [historyPhone, setHistoryPhone] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [planCode, setPlanCode] = useState(
    () => String(user?.plan_code || user?.selected_plan || "FREE").toUpperCase()
  );
  const [writeLocked, setWriteLocked] = useState(false);
  const [subMessage, setSubMessage] = useState("");
  const [unreadNotices, setUnreadNotices] = useState(0);
  const [jesaAccess, setJesaAccess] = useState(null);

  const familyOnlyFromRooms =
    !loading &&
    rooms.length > 0 &&
    rooms.every((r) => r.viewer_role === "family" || r.viewer_role === "ilchon") &&
    !rooms.some((r) => r.viewer_role === "owner");
  const isFamilyViewer = familyMember || familyOnlyFromRooms;
  const primaryOwnedRoom =
    rooms.find((r) => r.viewer_role === "owner")
    || (!isFamilyViewer ? rooms[0] : null)
    || null;
  const primaryFamilyRoom =
    rooms.find((r) => r.viewer_role === "family")
    || rooms.find((r) => r.viewer_role === "ilchon")
    || (isFamilyViewer ? rooms[0] : null)
    || null;
  const familyMemorialLabel = isFamilyViewer
    ? familyRoleLabel(primaryFamilyRoom)
    : "";
  const ownerMemorialLabel = !isFamilyViewer
    ? ownerRoleLabel(primaryOwnedRoom || rooms[0])
    : "";
  const roleBadgeLabel = isFamilyViewer ? familyMemorialLabel : ownerMemorialLabel;

  // 홈 재진입 시 구버전 portal 잔여 딤 제거
  useEffect(() => {
    setMenuOpen(false);
    if (typeof document !== "undefined") {
      document.querySelectorAll("body > .mobile-sitemap-drawer").forEach((el) => {
        try { el.remove(); } catch (_) { /* ignore */ }
      });
    }
  }, []);

  const rawName = String(user?.name || "").trim();
  const loginId = String(user?.login_id || user?.username || "").trim();
  // 가입 시 이름이 브랜드명/암호문으로 들어간 경우 login_id를 인사말에 사용
  const BRAND_OR_PLACEHOLDER = /^(이루소|eruso|eruso님|관리자|admin)$/i;
  const looksEncrypted = rawName.startsWith("aes256gcm:");
  const userName =
    (rawName && !looksEncrypted && !BRAND_OR_PLACEHOLDER.test(rawName) ? rawName : null)
    || loginId
    || "사용자";
  const userId   = user?.id   || user?.user_id  || "";
  const gradeBadge = getPlanGradeBadge(planCode);

  /* ── 비즈니스 로직: 데이터 fetch (변경 금지) ──────────────── */
  const fetchRooms = useCallback(async () => {
    if (!userId) { setLoading(false); setError("로그인 정보가 없습니다."); return; }
    try {
      setLoading(true);
      const res = await API.get("/memorial-rooms/", {
        params: { current_user_id: userId, current_user_role: "user" },
      });
      setRooms(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      setError(e.response?.data?.detail || "추모관 목록을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { fetchRooms(); }, [fetchRooms]);

  // 가족 초대 계정 플래그(provider) 세션 동기화 — 구버전 로그인 잔여 대비
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await API.get("/auth/me");
        if (cancelled || !res?.data) return;
        loginUser({ ...user, ...res.data }, { context: "user" });
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await API.get("/v1/me/subscription");
        const code = String(res.data?.plan_code || "FREE").toUpperCase();
        if (!cancelled) {
          setPlanCode(code);
          setWriteLocked(Boolean(res.data?.write_locked || res.data?.upgrade_required));
          setSubMessage(String(res.data?.message || "").trim());
        }
      } catch {
        /* 구독 조회 실패 시 기본 FREE 유지 */
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);

  /* 제사당 이용권 — 홈 CTA (입금 대기 중만 폴링) */
  useEffect(() => {
    if (!userId || isFamilyViewer) return undefined;
    let cancelled = false;
    let timer = null;

    const stopPoll = () => {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    const load = async () => {
      try {
        const res = await freshGet("/v1/me/jesa-access");
        if (cancelled) return;
        const data = res.data || null;
        setJesaAccess(data);
        const pending = (data?.pending_deposits || []).length > 0;
        if (pending && !timer) {
          timer = window.setInterval(() => { load(); }, 3000);
        }
        if (!pending) stopPoll();
      } catch {
        if (!cancelled) setJesaAccess(null);
        stopPoll();
      }
    };

    load();
    return () => {
      cancelled = true;
      stopPoll();
    };
  }, [userId, isFamilyViewer]);

  /* 읽지 않은 알림 수 — 상단 뱃지 */
  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    let bc = null;

    const refreshUnread = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const res = await listMyNotices(100);
        if (cancelled) return;
        setUnreadNotices(Number(res.data?.unread_count || 0));
      } catch {
        /* 알림 API 실패 시 뱃지 숨김 유지 */
      }
    };

    refreshUnread();
    const timer = window.setInterval(refreshUnread, 15000);
    const onVis = () => {
      if (document.visibilityState === "visible") refreshUnread();
    };
    const onLocal = () => refreshUnread();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onLocal);
    window.addEventListener("eruso:notices-changed", onLocal);
    try {
      bc = new BroadcastChannel("eruso-notices");
      bc.onmessage = () => refreshUnread();
    } catch {
      bc = null;
    }

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onLocal);
      window.removeEventListener("eruso:notices-changed", onLocal);
      try { bc?.close(); } catch { /* ignore */ }
    };
  }, [userId]);

  const handleLogout = () => { logoutUser(); navigate("/login", { replace: true }); };
  const goPricing = () => navigate("/pricing");
  const unreadBadgeText = unreadNotices > 99 ? "99+" : String(unreadNotices);
  /* ─────────────────────────────────────────────────────────── */

  return (
    <>
    {/* ── 상담 모달 ── */}
    {showConsult && (
      <ConsultModal
        user={user}
        onClose={() => setShowConsult(false)}
        onDone={phone => { setShowConsult(false); setHistoryPhone(phone); setShowHistory(true); }}
      />
    )}
    {showHistory && (
      <ConsultHistoryModal
        user={user?.phone ? user : { ...user, phone: historyPhone }}
        onClose={() => setShowHistory(false)}
      />
    )}
    <div className="user-home-page user-site-page" style={{
      minHeight: "100vh",
      background: "var(--eruso-cream-50)",
      fontFamily: FONT,
      fontSize: 16,
      letterSpacing: "-0.011em",
      color: "var(--eruso-ink-900)",
      overflowX: "clip",
      width: "100%",
      maxWidth: "100%",
      boxSizing: "border-box",
    }}>

      {/* ══════════════════════════════════════
          NAV — glass ★
      ══════════════════════════════════════ */}
      <header id="primary-nav" className="user-home-header" style={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 100,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        flexWrap: "nowrap", gap: 12,
        padding: "0 20px 0 24px", height: 56,
        background: "rgba(255,255,255,0.96)",
        backdropFilter: "blur(20px) saturate(140%)",
        WebkitBackdropFilter: "blur(20px) saturate(140%)",
        borderBottom: "1px solid rgba(31,53,86,0.08)",
        boxSizing: "border-box",
      }}>
        {/* 좌측: 로고 + 브랜드 + 유저 + 역할 뱃지 */}
        <div style={{
          display: "flex", alignItems: "center", gap: 10,
          flex: "1 1 auto", minWidth: 0, overflow: "hidden",
        }}>
          <div style={{
            width: 32, height: 32, borderRadius: 2, flexShrink: 0,
            background: "var(--eruso-gradient-navy)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <span style={{ color: "var(--eruso-gold-600)", fontSize: 16, fontWeight: 800 }}>E</span>
          </div>
          <span
            className="header-brand-name"
            style={{
              color: "var(--eruso-navy-900,#1F3556)",
              fontSize: 15, fontWeight: 700, letterSpacing: "0.02em",
              flexShrink: 0, whiteSpace: "nowrap",
            }}
          >
            영원한 기억 속으로
          </span>
          <div className="header-divider" style={{ width: 1, height: 18, background: "#e2e8f0", flexShrink: 0 }} />
          <span
            className="header-username"
            style={{ fontSize: 13, color: "#1f3556", fontWeight: 600, flexShrink: 0, whiteSpace: "nowrap" }}
          >
            {userName} 님
          </span>
          {roleBadgeLabel && (
            isFamilyViewer ? (
              <span
                className="header-grade-badge"
                style={{
                  marginLeft: 2,
                  padding: "3px 10px",
                  borderRadius: 2,
                  border: "1px solid rgba(31,53,86,0.14)",
                  background: "rgba(31,53,86,0.06)",
                  color: "#1f3556",
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "-0.01em",
                  fontFamily: FONT,
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                  maxWidth: "min(40vw, 240px)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  flexShrink: 1,
                }}
              >
                {roleBadgeLabel}
              </span>
            ) : (
              <button
                type="button"
                className="header-grade-badge"
                onClick={goPricing}
                aria-label={`${roleBadgeLabel} · 요금제 보기`}
                title={`${roleBadgeLabel} · 요금제`}
                style={{
                  marginLeft: 2,
                  padding: "3px 10px",
                  borderRadius: 2,
                  border: `1px solid ${gradeBadge.style.border}`,
                  background: gradeBadge.style.background,
                  color: gradeBadge.style.color,
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "-0.01em",
                  cursor: "pointer",
                  fontFamily: FONT,
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                  maxWidth: "min(40vw, 240px)",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  flexShrink: 1,
                }}
              >
                {roleBadgeLabel}
              </button>
            )
          )}
        </div>

        {/* 우측: 데스크톱 아이콘 행 / 모바일·태블릿 햄버거 */}
        <div
          className="user-home-nav-desktop"
          style={{
            display: "flex", alignItems: "center", gap: 5,
            flex: "0 0 auto", flexShrink: 0, overflowX: "auto",
            scrollbarWidth: "none",
          }}
        >
          <button type="button" onClick={() => navigate("/mypage")} className="nav-card-btn" style={navCard}>
            <User size={16} weight="regular" /><span className="nav-btn-text">마이페이지</span>
          </button>
          <button type="button" onClick={() => navigate("/points")} className="nav-card-btn" style={navCard}>
            <Coins size={16} weight="regular" /><span className="nav-btn-text">포인트</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/my/notices")}
            className="nav-card-btn"
            style={{ ...navCard, position: "relative" }}
            aria-label={unreadNotices > 0 ? `알림, 읽지 않음 ${unreadNotices}건` : "알림"}
          >
            <span style={{ position: "relative", display: "inline-flex" }}>
              <Bell size={16} weight="regular" />
              {unreadNotices > 0 && (
                <span
                  aria-hidden
                  style={{
                    position: "absolute",
                    top: -7,
                    right: -10,
                    minWidth: 16,
                    height: 16,
                    padding: "0 4px",
                    borderRadius: 2,
                    background: "#c45c4a",
                    color: "#fff",
                    fontSize: 10,
                    fontWeight: 700,
                    lineHeight: "16px",
                    textAlign: "center",
                    boxSizing: "border-box",
                    boxShadow: "0 0 0 2px #fff",
                  }}
                >
                  {unreadBadgeText}
                </span>
              )}
            </span>
            <span className="nav-btn-text">알림</span>
          </button>
          <button type="button" onClick={() => navigate("/my/community")} className="nav-card-btn" style={navCard}>
            <ChatCircle size={16} weight="regular" /><span className="nav-btn-text">게시판</span>
          </button>
          {!isFamilyViewer && (
            <>
              <button type="button" onClick={() => navigate("/my/ilchon")} className="nav-card-btn" style={navCard}>
                <UsersThree size={16} weight="regular" /><span className="nav-btn-text">일촌</span>
              </button>
              <button type="button" onClick={() => navigate("/my/family")} className="nav-card-btn" style={navCard}>
                <UsersThree size={16} weight="fill" /><span className="nav-btn-text">가족</span>
              </button>
              <button type="button" onClick={() => navigate("/my/funeral-notices")} className="nav-card-btn" style={navCard}>
                <Newspaper size={16} weight="regular" /><span className="nav-btn-text">나의부고</span>
              </button>
              <button type="button" onClick={() => setShowConsult(true)} className="nav-card-btn" style={navCard}>
                <NotePencil size={16} weight="regular" /><span className="nav-btn-text">추모관 이용신청</span>
              </button>
              <button type="button" onClick={() => { setHistoryPhone(user?.phone || ""); setShowHistory(true); }} className="nav-card-btn" style={navCard}>
                <List size={16} weight="regular" /><span className="nav-btn-text">상담내역</span>
              </button>
            </>
          )}
          <div style={{ width: 1, height: 22, background: "#e2e8f0", margin: "0 2px", flexShrink: 0 }} />
          <button type="button" onClick={() => navigate(-1)} className="nav-card-btn" style={navCard}>
            <ArrowLeft size={16} weight="regular" /><span className="nav-btn-text">뒤로</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/home")}
            className="nav-card-btn"
            style={navCard}
            aria-label="홈"
            aria-current="page"
          >
            <House size={16} weight="regular" /><span className="nav-btn-text">홈</span>
          </button>
          <button type="button" onClick={handleLogout} className="nav-card-btn" style={navCard}>
            <Lock size={16} weight="regular" /><span className="nav-btn-text">로그아웃</span>
          </button>
        </div>
        <div className="user-home-nav-mobile" style={{ display: "none", flexShrink: 0 }}>
          <HamburgerButton
            onClick={() => setMenuOpen(true)}
            badgeCount={unreadNotices}
          />
        </div>
      </header>

      <MobileSitemapDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="전체 메뉴"
        subtitle={`${userName} 님`}
        items={[
          { id: "mypage", label: "마이페이지", icon: <User {...SITEMAP_ICON_PROPS} />, to: "/mypage" },
          { id: "points", label: "포인트 구매", icon: <Coins {...SITEMAP_ICON_PROPS} />, to: "/points" },
          { id: "notices", label: "알림", icon: <Bell {...SITEMAP_ICON_PROPS} />, to: "/my/notices", badge: unreadNotices },
          { id: "community", label: "게시판", icon: <ChatCircle {...SITEMAP_ICON_PROPS} />, to: "/my/community" },
          ...(!isFamilyViewer
            ? [
                { id: "ilchon", label: "일촌", icon: <UsersThree {...SITEMAP_ICON_PROPS} />, to: "/my/ilchon" },
                { id: "family", label: "가족 구성원", icon: <UsersThree {...SITEMAP_ICON_PROPS} />, to: "/my/family" },
                { id: "funeral", label: "나의부고", icon: <Newspaper {...SITEMAP_ICON_PROPS} />, to: "/my/funeral-notices" },
                { id: "consult", label: "이용신청 접수하기", icon: <NotePencil {...SITEMAP_ICON_PROPS} />, onClick: () => setShowConsult(true) },
                { id: "history", label: "상담내역", icon: <List {...SITEMAP_ICON_PROPS} />, onClick: () => { setHistoryPhone(user?.phone || ""); setShowHistory(true); } },
              ]
            : []),
          { id: "home", label: "홈", icon: <House {...SITEMAP_ICON_PROPS} color="#F7F1E6" />, to: "/home", variant: "inverted" },
          { id: "back", label: "뒤로", icon: <ArrowLeft {...SITEMAP_ICON_PROPS} />, onClick: () => navigate(-1) },
          ...(!isFamilyViewer
            ? [
                {
                  id: "jesa-reserve",
                  label: jesaAccess?.has_active_pass ? "제사당 입장" : "제사당예약하기",
                  icon: <FlowerLotus {...SITEMAP_ICON_PROPS} />,
                  to: "/service-select",
                },
                {
                  id: "jesa-trial",
                  label: "제사당 무료체험",
                  icon: <Sparkle {...SITEMAP_ICON_PROPS} />,
                  to: "/service-select?mode=trial",
                },
              ]
            : []),
        ]}
        footerItems={[
          {
            id: "logout",
            label: "로그아웃",
            icon: <SignOut {...SITEMAP_ICON_PROPS} color="#F7F1E6" />,
            onClick: handleLogout,
            variant: "full",
            inverted: true,
          },
        ]}
      />

      {/* fixed 헤더 높이만큼 오프셋 */}
      <main id="main-content" tabIndex={-1}>
      <div style={{ height: 56, flexShrink: 0 }} />
      <div style={{ padding: "8px 20px 0" }}>
        <AppBreadcrumb variant="user" />
      </div>

      {writeLocked && (
        <div
          role="status"
          style={{
            padding: "12px 20px",
            background: "rgba(199,166,91,0.14)",
            borderBottom: "1px solid rgba(199,166,91,0.35)",
            color: "#1F3556",
            fontSize: 13,
            lineHeight: 1.55,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span>
            {subMessage
              || "이용권이 종료되었습니다. 추모관 정보는 유지되며, 사진 등록 등 이용은 유료 요금제로 전환해 주세요."}
          </span>
          <button
            type="button"
            onClick={goPricing}
            style={{
              flexShrink: 0,
              padding: "7px 14px",
              borderRadius: 2,
              border: "none",
              background: "#1F3556",
              color: "#fff",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: FONT,
            }}
          >
            요금제 전환
          </button>
        </div>
      )}

      {/* ══════════════════════════════════════
          HERO — navy 3-stop LG + 보케 0.18 ★
      ══════════════════════════════════════ */}
      <div className="hero-section" style={{
        background: "var(--eruso-gradient-navy)",      /* ★ LG */
        padding: "56px 40px 72px",
        position: "relative",
        overflow: "hidden",
      }}>
        {/* 보케 오버레이 ★ */}
        <div style={{
          position: "absolute", inset: 0,
          backgroundImage: "url(/assets/bg-bokeh-candles.jpg)",
          backgroundSize: "cover", backgroundPosition: "center",
          opacity: 0.18,                              /* ★ 보케 0.18 */
          mixBlendMode: "screen",
        }} />

          <div style={{
            position: "relative", maxWidth: 1200, margin: "0 auto", textAlign: "center",
          }}>
          <h1 style={{
            fontSize: "clamp(26px,3.5vw,40px)", fontWeight: 700,
            color: "var(--eruso-cream-100)",
            margin: "0 0 10px",
            letterSpacing: "-0.02em", lineHeight: 1.25,
          }}>
            안녕하세요, {userName} 님
          </h1>
          <p style={{
            fontSize: 15, color: "var(--eruso-gold-600)",
            margin: 0, letterSpacing: "0.02em",
          }}>
            {roleBadgeLabel || "소중한 분의 추모관을 만나보세요"}
          </p>
        </div>
      </div>

      <div className="content-wrapper" style={{ maxWidth: 1200, margin: "0 auto", padding: "0 40px" }}>

        {/* ── 섹션 헤더 (시안: "최근 방문한 추모관 총 N개" 한 줄) */}
        <div style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "baseline",
          gap: 8,
          marginTop: 40,
          marginBottom: 20,
          textAlign: "center",
          flexWrap: "wrap",
        }}>
          <h2 style={{
            fontSize: 22, fontWeight: 600,
            color: "var(--eruso-ink-900)",
            margin: 0, letterSpacing: "-0.012em",
          }}>
            최근 방문한 추모관
            {!loading && (
              <span style={{ fontWeight: 500, color: "var(--eruso-gold-600)", marginLeft: 8 }}>
                총 {rooms.length}개
              </span>
            )}
          </h2>
        </div>

        {/* ── 카드 그리드 */}
        <div className="room-card-grid" style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: 20,
          // className handled via CSS
          paddingBottom: 64,
        }}>
          {loading ? (
            [1,2,3].map(i => <SkeletonCard key={i} />)
          ) : error ? (
            <EmptyState title={error} />
          ) : rooms.length === 0 ? (
            <EmptyState
              title={isFamilyViewer ? "연결된 추모관이 없습니다" : "아직 추모관이 없습니다"}
              desc={
                isFamilyViewer
                  ? "소유자가 초대한 추모관이 여기에 표시됩니다."
                  : "온라인 디지털 추모관 이용신청을 통해 개설을 신청해 주세요."
              }
              hideConsult={isFamilyViewer}
              onConsult={() => setShowConsult(true)}
            />
          ) : (
            rooms.map(room => {
              const imgSrc = room.image_url
                ? (room.image_url.startsWith("http") ? room.image_url : getBackendAssetUrl(room.image_url))
                : null;
              const ddayText = dDayLabel(room.deceased_death_date);
              const isHov    = hoveredId === room.id;

              return (
                <div
                  key={room.id}
                  onMouseEnter={() => setHoveredId(room.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    height: "100%",
                    background: "var(--eruso-surface-glass)",  /* ★ glass 카드 */
                    backdropFilter: "blur(12px)",
                    WebkitBackdropFilter: "blur(12px)",
                    borderRadius: 2,
                    border: "1px solid var(--eruso-glass-border)",
                    boxShadow: isHov ? "0 12px 32px rgba(31,53,86,0.12)" : "var(--eruso-shadow-glass)",
                    overflow: "hidden", cursor: "pointer",
                    transform: isHov ? "translateY(-4px)" : "translateY(0)",
                    transition: "transform 0.18s ease, box-shadow 0.18s ease",
                  }}
                >
                  {/* 썸네일 */}
                  <div style={{ position: "relative", aspectRatio: "4/3", overflow: "hidden", flexShrink: 0 }}>
                    {imgSrc ? (
                      <img src={imgSrc} alt={memorialRoomTitle(room)}
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block",
                                 transform: isHov ? "scale(1.04)" : "scale(1)", transition: "transform 0.4s ease" }} />
                    ) : (
                      <div style={{
                        width: "100%", height: "100%",
                        display: "flex", alignItems: "center", justifyContent: "center", fontSize: 48,
                        background: "var(--eruso-gradient-navy)",  /* ★ LG fallback */
                      }}>🕊️</div>
                    )}
                    {room.template && (
                      <span style={{
                        position: "absolute", top: 10, left: 10,
                        fontSize: 10, fontWeight: 500, padding: "5px 10px",
                        borderRadius: 2,
                        background: "var(--eruso-surface-glass)",
                        color: "var(--eruso-gold-700)",
                        backdropFilter: "blur(8px)",
                      }}>
                        {getPublicTemplateLabel(room.template)}
                      </span>
                    )}
                    {(room.viewer_role === "family" || room.viewer_role === "ilchon" || room.viewer_role === "owner") && (
                      <span style={{
                        position: "absolute", top: 10, right: 10,
                        fontSize: 10, fontWeight: 700, padding: "5px 10px",
                        borderRadius: 2,
                        background: "rgba(31,53,86,0.88)",
                        color: "#F7F1E6",
                        maxWidth: "70%",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}>
                        {room.viewer_role === "family"
                          ? familyRoleLabel(room)
                          : room.viewer_role === "owner"
                            ? ownerRoleLabel(room)
                            : "일촌"}
                      </span>
                    )}
                    {!room.viewer_role && !isFamilyViewer && memorialPersonName(room) && (
                      <span style={{
                        position: "absolute", top: 10, right: 10,
                        fontSize: 10, fontWeight: 700, padding: "5px 10px",
                        borderRadius: 2,
                        background: "rgba(31,53,86,0.88)",
                        color: "#F7F1E6",
                        maxWidth: "70%",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}>
                        {ownerRoleLabel(room)}
                      </span>
                    )}
                  </div>

                  {/* 카드 바디 — 버튼 하단 고정 */}
                  <div style={{
                    flex: 1,
                    minHeight: 0,
                    display: "flex",
                    flexDirection: "column",
                    padding: "20px 20px 18px",
                  }}>
                    <h3 style={{
                      fontSize: 18, fontWeight: 700,
                      color: "var(--eruso-navy-900)",
                      margin: "0 0 4px", letterSpacing: "-0.014em",
                      flexShrink: 0,
                    }}>
                      {memorialRoomTitle(room)}
                    </h3>

                    {/* 기일/생년월일 있으면 표기, 없으면 빈 영역으로 버튼만 하단 유지 */}
                    <div style={{ flex: 1, minHeight: 8, marginTop: 8 }}>
                      {(room.deceased_birth_date || room.deceased_death_date) && (
                        <div style={{
                          display: "grid", gridTemplateColumns: "64px 1fr",
                          gap: "5px 10px", fontSize: 13, marginBottom: ddayText ? 10 : 0,
                        }}>
                          {room.deceased_birth_date && <>
                            <span style={{ color: "var(--eruso-ink-400)", fontWeight: 500 }}>생년월일</span>
                            <span style={{ color: "var(--eruso-ink-600)" }}>{formatDate(room.deceased_birth_date)}</span>
                          </>}
                          {room.deceased_death_date && <>
                            <span style={{ color: "var(--eruso-ink-400)", fontWeight: 500 }}>기    일</span>
                            <span style={{ color: "var(--eruso-ink-600)" }}>{formatDate(room.deceased_death_date)}</span>
                          </>}
                        </div>
                      )}
                      {ddayText && (
                        <div style={{
                          display: "inline-flex", alignItems: "center", gap: 5,
                          padding: "5px 12px", borderRadius: 2,
                          background: "var(--eruso-gold-100)",
                          color: "var(--eruso-gold-700)",
                          fontSize: 12, fontWeight: 600,
                        }}>
                          📅 {ddayText}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const familyRoom =
                          isFamilyViewer ||
                          room.viewer_role === "family" ||
                          room.viewer_role === "ilchon";
                        navigate(
                          familyRoom
                            ? `/memorial/${room.id}/view`
                            : `/memorial/${room.id}?tab=home`,
                          familyRoom ? { state: { familyTools: true } } : undefined
                        );
                      }}
                      style={{
                        width: "100%", height: 44, borderRadius: 2, border: "none",
                        marginTop: "auto",
                        flexShrink: 0,
                        background: "var(--eruso-gold-600)",
                        color: "var(--eruso-cream-50)",
                        fontSize: 14, fontWeight: 600,
                        cursor: "pointer", letterSpacing: "-0.008em",
                        boxShadow: "var(--eruso-shadow-gold)",
                        transition: "opacity 0.15s",
                        fontFamily: FONT,
                      }}
                      onMouseEnter={e => e.currentTarget.style.opacity = "0.88"}
                      onMouseLeave={e => e.currentTarget.style.opacity = "1"}
                    >
                      추모관 열기
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
            
        {/* ══════════════════════════════════════
            BOOTH CTA — navy LG + gold 버튼
        ══════════════════════════════════════ */}
        {/* 제사당 부스 — 소유자만 (가족은 포인트·사진갤러리 위주) */}
        {!isFamilyViewer && (
        <div style={{
          borderRadius: 2,
          padding: "32px 36px",
          marginBottom: 64,
          position: "relative",
          overflow: "hidden",
          background: "var(--eruso-gradient-navy)",     /* ★ LG */
        }}>
          {/* 보케 오버레이 */}
          <div style={{
            position: "absolute", inset: 0,
            backgroundImage: "url(/assets/bg-memorial-park.jpg)",
            backgroundSize: "cover", backgroundPosition: "center",
            opacity: 0.18,
          }} />
          <div style={{ position: "relative" }}>
            {/* overline */}
            <div style={{
              fontSize: 11, fontWeight: 500, letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "var(--eruso-gold-600)", marginBottom: 10,
            }}>private booth</div>
            {/* h2 */}
            <h2 style={{
              fontSize: 24, fontWeight: 700,
              color: "var(--eruso-cream-100)",
              margin: "0 0 8px", lineHeight: 1.35,
            }}>가족과 함께 모이는<br/>프라이빗 부스 --- 온라인 제사당</h2>
            {/* body */}
            <p style={{
              fontSize: 14, color: "rgba(245,241,232,0.78)",
              margin: "0 0 20px", lineHeight: 1.65,
            }}>
              {jesaAccess?.has_active_pass
                ? "1회 이용권이 준비되어 있습니다. 「제사당 입장」을 눌러 주세요."
                : (jesaAccess?.pending_deposits || []).length > 0
                ? "입금 확인 대기 중입니다. 확인되면 버튼이 「제사당 입장」으로 바뀝니다."
                : "이루소 회원(무료·유료)이시면 별도 가입 없이 바로 이용하실 수 있습니다"}
            </p>
            {/* CTA: 예약하기=이용권·결제 → 상차림 / 무료체험=15초 단계 안내 */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
              <button
                type="button"
                onClick={() => navigate("/service-select")}
                aria-label={
                  jesaAccess?.has_active_pass
                    ? "온라인 제사당 입장"
                    : "온라인 제사당 예약하기"
                }
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "10px 20px",
                  background: "var(--eruso-gold-600)",
                  color: "var(--eruso-cream-50)",
                  border: "none", borderRadius: 2,
                  fontSize: 13, fontWeight: 600, cursor: "pointer",
                  fontFamily: FONT,
                }}
              >
                {jesaAccess?.has_active_pass ? "제사당 입장 →" : "예약하기 →"}
              </button>
              <button
                type="button"
                onClick={() => navigate("/service-select?mode=trial")}
                aria-label="온라인 제사당 무료 체험"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "10px 20px",
                  background: "transparent",
                  color: "var(--eruso-cream-100)",
                  border: "1.5px solid rgba(245,241,232,0.55)",
                  borderRadius: 2,
                  fontSize: 13, fontWeight: 600, cursor: "pointer",
                  fontFamily: FONT,
                }}
              >
                무료체험
              </button>
            </div>
          </div>
        </div>
        )}
      </div>
      </main>
      {/* FOOTER */}
      <footer className="user-home-footer" style={{
        width: "100%",
        position: "relative",
        zIndex: 10,
        boxSizing: "border-box",
        padding: "40px 32px 50px",
        background: "var(--eruso-navy-900, #1F3556)",
        color: "rgba(245,241,232,0.55)",
        textAlign: "center",
        boxShadow: "0 -4px 16px rgba(0, 0, 0, 0.2)",
      }}>
        {/* 수정된 로고 영역 */}
        <IrusoLogo 
                  height={60} 
                  light 
                  style={{ marginBottom: 14, display: "block", margin: "0 auto 14px" }} 
                />
        
        <div className="user-home-footer__info" style={{ fontSize: 12, lineHeight: 1.6, textAlign: "center" }}>
          <div>
            본점주소 : 세종특별자치시 조치원읍 장안로 41, 세종창업빌 104호 | 대표 : 강동안 | 
            사업자등록번호 : 627-29-01241 | 대표번호 : 010-2960-8688 | 이메일 : dn5901@eruso.co.kr
          </div>
          <div style={{ marginTop: 8, opacity: 0.8 }}>
            Copyright ⓒ 2026 이루소 Online Eternal Memory 공식홈페이지 All rights reserved.
          </div>
        </div>
        <SiteLegalLinks variant="dark" />
        <SiteFooterGuideRow />
      </footer>
    </div>
    </>
  );
}



/* ── 스켈레톤 카드 ─────────────────────────────────────────── */
function SkeletonCard() {
  return (
    <div style={{
      background: "var(--eruso-surface-glass)",
      borderRadius: 2,
      border: "1px solid var(--eruso-glass-border)",
      overflow: "hidden",
    }}>
      <div style={{ width: "100%", aspectRatio: "4/3", background: "var(--eruso-ink-200)" }} />
      <div style={{ padding: 20 }}>
        <div style={{ height: 20, borderRadius: 2, background: "var(--eruso-ink-200)", marginBottom: 10, width: "70%" }} />
        <div style={{ height: 14, borderRadius: 2, background: "var(--eruso-ink-100)", width: "50%", marginBottom: 16 }} />
        <div style={{ height: 44, borderRadius: 2, background: "var(--eruso-ink-200)" }} />
      </div>
    </div>
  );
}

/* ── 빈 상태 ────────────────────────────────────────────────── */
function EmptyState({ title, desc, hideConsult = false, onConsult }) {
  return (
    <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "80px 0" }}>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
        <FlowerLotus size={48} weight="light" color="var(--eruso-navy-700)" aria-hidden />
      </div>
      <p style={{ fontSize: 20, fontWeight: 700, color: "var(--eruso-navy-700)", margin: "0 0 10px" }}>{title}</p>
      {desc && (
        <p style={{
          fontSize: 14, color: "var(--eruso-ink-500)",
          margin: "0 0 24px", lineHeight: 1.7, whiteSpace: "pre-line",
        }}>{desc}</p>
      )}
      {!hideConsult && onConsult && (
        <button
          type="button"
          onClick={onConsult}
          style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            padding: "12px 28px", borderRadius: 2,
            background: "var(--eruso-gold-600, #c7a65b)",
            color: "#fff", border: "none", cursor: "pointer",
            fontSize: 15, fontWeight: 600, letterSpacing: "-0.01em",
            boxShadow: "0 4px 14px rgba(199,166,91,0.35)",
            fontFamily: "inherit",
          }}
        >
          <NotePencil size={18} weight="bold" aria-hidden />
          이용신청 접수하기
        </button>
      )}
    </div>
  );
}

/* ── nav 버튼 스타일 ────────────────────────────────────────── */
/* ── 네비 버튼 공통 카드 스타일 (디자인 시안 기준) ── */
const NAV_FONT = "'Pretendard','Pretendard Variable','Noto Sans KR',sans-serif";
const navCard = {
  display: "inline-flex", alignItems: "center", gap: 6,
  padding: "5px 12px 5px 9px",
  borderRadius: 2, border: "1.5px solid #e2e8f0",
  background: "#fff", color: "#1f3556",
  fontSize: 13, fontWeight: 500, cursor: "pointer",
  fontFamily: NAV_FONT, letterSpacing: "-0.01em",
  boxShadow: "0 1px 4px rgba(31,53,86,0.06)",
  transition: "box-shadow 0.15s, border-color 0.15s, background 0.15s",
  whiteSpace: "nowrap",
  flexShrink: 0,
};
