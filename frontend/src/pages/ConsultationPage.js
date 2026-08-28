/**
 * ConsultationPage.js
 * - 상담 신청: 버튼 → 모달 팝업
 * - 내 상담 내역: 로그인 회원(user_id)만 조회 — 휴대폰 조회 불가
 */
import React, { useState, useEffect, useCallback, useId, useRef } from "react";
import { Link } from "react-router-dom";
import { Image, VideoCamera } from "@phosphor-icons/react";
import { getCurrentUser, isAdmin } from "../auth";
import API from "../api";
import { FileUploadHint } from "../components/UiFormHints";

const PAGE_SIZE = 20;

const STATUS_INFO = {
  pending:   { label: "①이용신청",   bg: "#fef3c7", color: "#92400e" },
  in_review: { label: "②승인검토",   bg: "#dbeafe", color: "#1e40af" },
  approved:  { label: "③사용승인",   bg: "#e0e7ff", color: "#3730a3" },
  done:      { label: "④추모방완료", bg: "#d1fae5", color: "#065f46" },
  cancelled: { label: "취소",       bg: "#f3f4f6", color: "#6b7280" },
};

function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  const nums = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 2) nums.push(i);
    else if (nums[nums.length - 1] !== "...") nums.push("...");
  }
  return (
    <div style={{ display: "flex", gap: 4, justifyContent: "center", padding: "14px 0" }}>
      <button disabled={page === 1} onClick={() => onChange(page - 1)}
        style={{ padding: "5px 11px", borderRadius: 2, border: "1.5px solid #e2e8f0", background: page === 1 ? "#f8fafc" : "#fff", color: page === 1 ? "#cbd5e1" : "#475569", fontWeight: 700, cursor: page === 1 ? "default" : "pointer", fontSize: 13 }}>◄</button>
      {nums.map((n, i) =>
        n === "..."
          ? <span key={i} style={{ padding: "5px 4px", color: "#94a3b8", fontSize: 12 }}>…</span>
          : <button key={n} onClick={() => onChange(n)}
              style={{ padding: "5px 11px", borderRadius: 2, border: "1.5px solid", fontWeight: 600, fontSize: 12, cursor: "pointer", background: n === page ? "#c7a65b" : "#fff", color: n === page ? "#fff" : "#475569", borderColor: n === page ? "#c7a65b" : "#e2e8f0" }}>
              {n}
            </button>
      )}
      <button disabled={page === pages} onClick={() => onChange(page + 1)}
        style={{ padding: "5px 11px", borderRadius: 2, border: "1.5px solid #e2e8f0", background: page === pages ? "#f8fafc" : "#fff", color: page === pages ? "#cbd5e1" : "#475569", fontWeight: 700, cursor: page === pages ? "default" : "pointer", fontSize: 13 }}>►</button>
    </div>
  );
}

/* ── 상담 신청 모달 — 온라인 추모관 개설 전용 ── */
const MEMORIAL_SERVICE_TYPE = "온라인 추모관 개설";

function ConsultationModal({ onClose, onDone }) {
  const curUser = getCurrentUser();
  const [form, setForm] = useState({
    name:          curUser?.name  || "",
    phone:         curUser?.phone || "",
    email:         curUser?.email || "",
    relation:      "",
    deceased_name: "",
    room_title:    "",
    memorial_subtitle: "",
    birth_date:    "",
    death_date:    "",
    description:   "",
    middle_description: "",
    message:       "",
  });
  const [photoFile, setPhotoFile] = useState(null);
  const [videoFile, setVideoFile] = useState(null);
  const [videoMode, setVideoMode] = useState("file"); // file | url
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

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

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

  const onPhotoChange = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setPhotoFile(f);
    setPhotoPreview(URL.createObjectURL(f));
  };
  const onVideoChange = (e) => {
    const f = e.target.files?.[0];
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim())  { setError("신청자 이름을 입력해 주세요."); return; }
    if (!form.phone.trim()) { setError("연락처를 입력해 주세요."); return; }
    if (!form.deceased_name.trim()) { setError("고인 성함을 입력해 주세요."); return; }
    const trimmedVideoUrl = videoUrl.trim();
    if (videoMode === "url" && trimmedVideoUrl && !/^https?:\/\//i.test(trimmedVideoUrl)) {
      setError("영상 URL은 http:// 또는 https:// 로 시작해야 합니다.");
      return;
    }
    setLoading(true);
    try {
      let photo_b64 = null;
      let photo_ext = null;
      let video_b64 = null;
      let video_ext = null;
      let video_url = null;
      if (photoFile || (videoMode === "file" && videoFile)) setUploading(true);
      if (photoFile) {
        photo_b64 = await toBase64(photoFile);
        photo_ext = photoFile.name.split(".").pop().toLowerCase();
      }
      if (videoMode === "file" && videoFile) {
        video_b64 = await toBase64(videoFile);
        video_ext = videoFile.name.split(".").pop().toLowerCase();
      }
      if (videoMode === "url" && trimmedVideoUrl) {
        video_url = trimmedVideoUrl.slice(0, 500);
      }
      setUploading(false);

      const deceased = form.deceased_name.trim();
      const roomTitle = (form.room_title.trim() || `故 ${deceased} 추모관`).trim();
      const msgParts = [];
      if (roomTitle) msgParts.push(`추모관 이름: ${roomTitle}`);
      if (form.memorial_subtitle.trim()) msgParts.push(`추모관 부제: ${form.memorial_subtitle.trim()}`);
      if (form.birth_date.trim()) msgParts.push(`생년월일: ${form.birth_date.trim()}`);
      if (form.death_date.trim()) msgParts.push(`기일: ${form.death_date.trim()}`);
      if (form.relation.trim()) msgParts.push(`관계: ${form.relation.trim()}`);
      if (form.message.trim()) msgParts.push(`추가 문의:\n${form.message.trim()}`);

      await API.post("/consultations/upload", {
        name:         form.name.trim(),
        phone:        form.phone.trim(),
        email:        form.email.trim() || null,
        service_type: MEMORIAL_SERVICE_TYPE,
        memorial_name: deceased,
        description: form.description.trim() || null,
        middle_description: form.middle_description.trim() || null,
        message:      msgParts.join("\n") || null,
        user_id:      curUser && !isAdmin(curUser) ? curUser.id : null,
        photo_b64,
        photo_ext,
        video_b64,
        video_ext,
        video_url,
      });
      alert("온라인 추모관 개설 상담이 접수되었습니다.\n담당자가 확인 후 연락드리겠습니다.");
      onDone();
    } catch (err) {
      setUploading(false);
      setError(err?.response?.data?.detail || "제출에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  };

  const inp = {
    width: "100%", boxSizing: "border-box", padding: "10px 13px",
    borderRadius: 2, border: "1px solid #d1d5db", fontSize: 14,
    outline: "none", fontFamily: "inherit", background: "#fff",
  };
  const lbl = { display: "block", fontSize: 13, fontWeight: 600, color: "#475569", marginBottom: 5 };
  const fld = { marginBottom: 14 };
  const opt = { color: "#9ca3af", fontWeight: 400 };
  const section = { fontSize: 12, fontWeight: 700, color: "#1f3556", margin: "4px 0 12px", paddingBottom: 6, borderBottom: "1px solid #eef2f7" };

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)",
      zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center",
      padding: "16px",
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: "#fff", borderRadius: 2,
        width: "100%", maxWidth: 560,
        maxHeight: "90vh", overflowY: "auto",
        boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 24px 0" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: "#1f3556" }}>온라인 추모관 개설 신청</h2>
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "#9ca3af" }}>추모관에 필요한 정보를 입력해 주세요 · 평균 1~2 영업일</p>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, color: "#9ca3af", cursor: "pointer", lineHeight: 1, padding: 4 }}>✕</button>
        </div>
        <hr style={{ margin: "16px 0 0", border: "none", borderTop: "1px solid #f1f5f9" }} />

        <form onSubmit={handleSubmit} style={{ padding: "20px 24px 24px" }}>
          {error && (
            <div style={{ background: "#fff0f0", border: "1px solid #fca5a5", borderRadius: 2, padding: "10px 14px", fontSize: 13, color: "#dc2626", marginBottom: 14 }}>
              {error}
            </div>
          )}
          {uploading && (
            <div style={{ background: "#eff6ff", borderRadius: 2, padding: "10px 14px", fontSize: 13, color: "#1d4ed8", marginBottom: 14 }}>
              파일 업로드 중…
            </div>
          )}

          <p style={section}>신청자 정보</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 12px" }}>
            <div style={fld}>
              <label style={lbl}>이름 <span style={{ color: "#e53e3e" }}>*</span></label>
              <input style={inp} value={form.name} onChange={set("name")} placeholder="홍길동" />
            </div>
            <div style={fld}>
              <label style={lbl}>연락처 <span style={{ color: "#e53e3e" }}>*</span></label>
              <input style={inp} type="tel" value={form.phone} onChange={set("phone")} placeholder="010-0000-0000" />
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 12px" }}>
            <div style={fld}>
              <label style={lbl}>이메일 <span style={opt}>(선택)</span></label>
              <input style={inp} type="email" value={form.email} onChange={set("email")} placeholder="example@email.com" />
            </div>
            <div style={fld}>
              <label style={lbl}>고인과의 관계 <span style={opt}>(선택)</span></label>
              <input style={inp} value={form.relation} onChange={set("relation")} placeholder="부친, 배우자 등" />
            </div>
          </div>

          <p style={section}>추모관 정보</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 12px" }}>
            <div style={fld}>
              <label style={lbl}>고인 성함 <span style={{ color: "#e53e3e" }}>*</span></label>
              <input style={inp} value={form.deceased_name} onChange={onDeceasedChange} placeholder="예: 홍길동" />
            </div>
            <div style={fld}>
              <label style={lbl}>추모관 이름 <span style={opt}>(자동 제안)</span></label>
              <input style={inp} value={form.room_title} onChange={set("room_title")} placeholder="예: 故 홍길동 추모관" />
            </div>
          </div>
          <div style={fld}>
            <label style={lbl}>추모관 부제 <span style={opt}>(선택)</span></label>
            <input style={inp} value={form.memorial_subtitle} onChange={set("memorial_subtitle")} placeholder="예: 영원한 기억 속으로" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 12px" }}>
            <div style={fld}>
              <label style={lbl}>생년월일 <span style={opt}>(선택)</span></label>
              <input style={inp} type="date" value={form.birth_date} onChange={set("birth_date")} />
            </div>
            <div style={fld}>
              <label style={lbl}>기일 <span style={opt}>(선택)</span></label>
              <input style={inp} type="date" value={form.death_date} onChange={set("death_date")} />
            </div>
          </div>
          <div style={fld}>
            <label style={lbl}>고인 소개 <span style={opt}>(선택, 최대 200자)</span></label>
            <textarea
              style={{ ...inp, resize: "vertical", minHeight: 72 }}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value.slice(0, 200) }))}
              placeholder="공개 추모관에 표시될 고인 소개"
              maxLength={200}
            />
          </div>
          <div style={fld}>
            <label style={lbl}>추가 소개 · 금언 <span style={opt}>(선택)</span></label>
            <textarea style={{ ...inp, resize: "vertical", minHeight: 60 }} value={form.middle_description} onChange={set("middle_description")} placeholder="생애, 특별한 기억 등" />
          </div>

          <input
            id={photoId}
            ref={photoInputRef}
            className="visually-hidden"
            type="file"
            accept="image/*,.heic,.heif"
            aria-describedby={photoHintId}
            onChange={onPhotoChange}
          />
          <input
            id={videoId}
            ref={videoInputRef}
            className="visually-hidden"
            type="file"
            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
            aria-describedby={videoHintId}
            onChange={onVideoChange}
          />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 12px", marginBottom: 14 }}>
            <div>
              <label htmlFor={photoId} style={lbl}>영정사진 <span style={opt}>(선택)</span></label>
              <label
                htmlFor={photoId}
                style={{
                  display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                  border: "1.5px dashed #d1d5db", borderRadius: 2, padding: 12, cursor: "pointer",
                  background: "#f8fafc", minHeight: 88, textAlign: "center", fontSize: 12, color: "#9ca3af",
                }}
              >
                {photoPreview
                  ? <img src={photoPreview} alt="선택한 영정" style={{ width: "100%", maxHeight: 100, objectFit: "contain", borderRadius: 2, pointerEvents: "none" }} />
                  : (
                    <>
                      <Image size={28} weight="light" color="#94a3b8" aria-hidden style={{ marginBottom: 6 }} />
                      <span>사진 등록</span>
                    </>
                  )}
              </label>
              <FileUploadHint id={photoHintId}>jpg, png, heic</FileUploadHint>
            </div>
            <div>
              <div style={{ ...lbl, marginBottom: 6 }}>추모 영상 <span style={opt}>(선택)</span></div>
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
                  <label
                    htmlFor={videoId}
                    style={{
                      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                      border: "1.5px dashed #d1d5db", borderRadius: 2, padding: 12, cursor: "pointer",
                      background: "#f8fafc", minHeight: 88, textAlign: "center", fontSize: 12, color: "#9ca3af",
                    }}
                  >
                    {videoFile
                      ? (
                        <>
                          <VideoCamera size={28} weight="light" color="#64748b" aria-hidden style={{ marginBottom: 6, pointerEvents: "none" }} />
                          <span style={{ color: "#1d4ed8", fontSize: 11, pointerEvents: "none", wordBreak: "break-all" }}>{videoFile.name}</span>
                        </>
                      )
                      : (
                        <>
                          <VideoCamera size={28} weight="light" color="#94a3b8" aria-hidden style={{ marginBottom: 6 }} />
                          <span>영상 등록</span>
                        </>
                      )}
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

          <div style={fld}>
            <label style={lbl}>추가 문의 <span style={opt}>(선택)</span></label>
            <textarea style={{ ...inp, resize: "vertical", minHeight: 64 }} value={form.message} onChange={set("message")} placeholder="개설 일정, 요금제 등" />
          </div>

          <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
            <button type="button" onClick={onClose}
              style={{ flex: 1, padding: "12px", borderRadius: 2, background: "#f1f5f9", border: "none", fontSize: 14, fontWeight: 600, color: "#475569", cursor: "pointer", fontFamily: "inherit" }}>
              취소
            </button>
            <button type="submit" disabled={loading}
              style={{ flex: 2, padding: "12px", borderRadius: 2, background: "#c7a65b", border: "none", color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", opacity: loading ? 0.7 : 1 }}>
              {loading ? (uploading ? "파일 업로드 중…" : "제출 중…") : "추모관 개설 신청"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── 내 상담 내역 테이블 ── */
function MyConsultations({ userId, loginId }) {
  const [filterSt, setFilterSt] = useState("");
  const [items,    setItems]    = useState([]);
  const [total,    setTotal]    = useState(0);
  const [pages,    setPages]    = useState(1);
  const [page,     setPage]     = useState(1);
  const [loading,  setLoading]  = useState(false);
  const [searched, setSearched] = useState(false);
  const [error,    setError]    = useState("");
  const [detail,   setDetail]   = useState(null);

  const load = useCallback(async (p, st) => {
    if (!userId) return;
    setLoading(true); setError("");
    try {
      const qp = new URLSearchParams({ page: p, size: PAGE_SIZE });
      if (st) qp.set("status", st);
      const res = await API.get("/my-consultations/?" + qp);
      const data = res.data;
      setItems(data.items || []);
      setTotal(data.total || 0);
      setPages(data.pages || 1);
      setPage(p);
      setSearched(true);
    } catch (err) {
      const detailMsg = err?.response?.data?.detail;
      const msg = typeof detailMsg === "string" ? detailMsg : "";
      if (err?.response?.status === 401) {
        setError("로그인이 필요합니다. 회원 계정으로 로그인한 뒤 조회해 주세요.");
      } else if (msg) {
        setError(msg);
      } else {
        setError("조회에 실패했습니다. 잠시 후 다시 시도해 주세요.");
      }
      setItems([]);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (userId) load(1, "");
  }, [userId, load]);

  const handleFilter = (st) => { setFilterSt(st); load(1, st); };

  const FILTERS = [
    { value: "", label: "전체" },
    { value: "pending",   label: "①이용신청" },
    { value: "in_review", label: "②승인검토" },
    { value: "approved",  label: "③사용승인" },
    { value: "done",      label: "④추모방완료" },
    { value: "cancelled", label: "취소" },
  ];

  const TH = { background: "#1c2a44", color: "#fff", padding: "10px 14px", fontSize: 13, fontWeight: 700, textAlign: "left", whiteSpace: "nowrap" };
  const TD = { padding: "10px 14px", fontSize: 13, color: "#334155", borderBottom: "1px solid #f1f5f9", verticalAlign: "middle" };

  if (!userId) {
    return (
      <div style={{
        background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 2,
        padding: "20px 18px", textAlign: "center",
      }}>
        <p style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 700, color: "#1f3556" }}>
          상담 내역은 회원 로그인 후 조회할 수 있습니다.
        </p>
        <p style={{ margin: "0 0 16px", fontSize: 13, color: "#64748b", lineHeight: 1.55 }}>
          휴대폰 번호로는 조회할 수 없습니다. 로그인하시면 본인 계정(아이디)의 상담 내역이 표시됩니다.
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <Link to="/login" style={{
            padding: "10px 18px", borderRadius: 2, background: "#1c2a44", color: "#fff",
            fontSize: 13, fontWeight: 600, textDecoration: "none",
          }}>
            로그인
          </Link>
          <Link to="/signup" style={{
            padding: "10px 18px", borderRadius: 2, border: "1.5px solid #e2e8f0",
            color: "#1c2a44", fontSize: 13, fontWeight: 600, textDecoration: "none", background: "#fff",
          }}>
            회원가입
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 2, padding: "14px 16px", marginBottom: 16 }}>
        <p style={{ margin: 0, fontSize: 13, color: "#475569" }}>
          회원 ID : <strong>{loginId || `#${userId}`}</strong> 
        </p>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 10 }}>
          {FILTERS.map(t => (
            <button key={t.value} onClick={() => handleFilter(t.value)}
              style={{ padding: "4px 14px", borderRadius: 2, border: "1.5px solid", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", background: filterSt === t.value ? "#1c2a44" : "#fff", color: filterSt === t.value ? "#fff" : "#64748b", borderColor: filterSt === t.value ? "#1c2a44" : "#e2e8f0" }}>
              {t.label}
            </button>
          ))}
          {searched && <span style={{ marginLeft: "auto", fontSize: 12, color: "#94a3b8" }}>총 {total}건</span>}
        </div>
      </div>

      {error && <div style={{ color: "#dc2626", fontSize: 13, marginBottom: 10 }}>{error}</div>}

      <div style={{ border: "1px solid #e2e8f0", borderRadius: 2, overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <caption className="visually-hidden">상담 내역</caption>
          <thead>
            <tr>
              <th scope="col" style={{ ...TH, width: 44, textAlign: "center" }}>No.</th>
              <th style={TH}>이름</th>
              <th style={TH}>문의유형</th>
              <th style={TH}>고인성함</th>
              <th style={TH}>상태</th>
              <th style={TH}>접수일</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} style={{ ...TD, textAlign: "center", padding: "40px", color: "#94a3b8" }}>조회 중...</td></tr>
            ) : !searched ? (
              <tr><td colSpan={6} style={{ ...TD, textAlign: "center", padding: "40px", color: "#94a3b8" }}>조회 중...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={6} style={{ ...TD, textAlign: "center", padding: "40px", color: "#94a3b8" }}>
                접수된 상담 내역이 없습니다.
              </td></tr>
            ) : items.map((item, idx) => {
              const rowNum = (page - 1) * PAGE_SIZE + idx + 1;
              const deceasedMatch = item.message?.match(/고인 성함: (.+)/);
              const relationMatch  = item.message?.match(/관계: (.+)/);
              const msgBody = (item.message || "")
                .replace(/고인 성함: .+\n?/g, "")
                .replace(/관계: .+\n?/g, "")
                .replace(/문의 내용:\n?/g, "")
                .trim();
              const isOpen = detail?.id === item.id;
              return (
                <React.Fragment key={item.id}>
                  <tr onClick={() => setDetail(isOpen ? null : item)}
                    style={{ background: isOpen ? "#f0f9ff" : idx % 2 === 0 ? "#fff" : "#f8fafc", cursor: "pointer" }}>
                    <td style={{ ...TD, textAlign: "center", color: "#94a3b8" }}>{rowNum}</td>
                    <td style={{ ...TD, fontWeight: 700, color: "#1e293b" }}>{item.name}</td>
                    <td style={TD}>{item.service_type}</td>
                    <td style={{ ...TD, color: deceasedMatch ? "#334155" : "#cbd5e1" }}>
                      {deceasedMatch ? deceasedMatch[1].trim() : "-"}
                    </td>
                    <td style={TD}>
                      <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 2, fontSize: 11, fontWeight: 700, background: STATUS_INFO[item.status]?.bg || "#f3f4f6", color: STATUS_INFO[item.status]?.color || "#6b7280" }}>
                        {STATUS_INFO[item.status]?.label || item.status}
                      </span>
                    </td>
                    <td style={{ ...TD, color: "#64748b", fontSize: 12 }}>
                      {new Date(item.created_at).toLocaleDateString("ko-KR")}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr>
                      <td colSpan={6} style={{ padding: 0, background: "#f0f9ff", borderBottom: "2px solid #bae6fd" }}>
                        <div style={{ padding: "14px 20px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                            <strong style={{ color: "#0369a1", fontSize: 13 }}>
                              {item.name} 님 — {new Date(item.created_at).toLocaleString("ko-KR")} 접수
                            </strong>
                            <button onClick={() => setDetail(null)} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 16 }}>✕</button>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "6px 20px", fontSize: 13 }}>
                            {[
                              ["서비스", item.service_type],
                              ["연락처", item.phone],
                              item.email && ["이메일", item.email],
                              deceasedMatch && ["고인성함", deceasedMatch[1].trim()],
                              relationMatch  && ["관계",   relationMatch[1].trim()],
                            ].filter(Boolean).map(([l, v]) => (
                              <div key={l}>
                                <span style={{ color: "#64748b", fontWeight: 600, marginRight: 6 }}>{l}</span>
                                <span style={{ color: "#1e293b" }}>{v}</span>
                              </div>
                            ))}
                          </div>
                          {msgBody && (
                            <div style={{ marginTop: 8, background: "#fff", borderRadius: 2, padding: "8px 12px", fontSize: 13, color: "#334155", border: "1px solid #e0f2fe", whiteSpace: "pre-wrap" }}>
                              <span style={{ color: "#64748b", fontWeight: 600 }}>추가 문의: </span>{msgBody}
                            </div>
                          )}
                          {item.admin_note && (
                            <div style={{ marginTop: 6, background: "#d1fae5", borderRadius: 2, padding: "7px 12px", fontSize: 13, color: "#065f46" }}>
                              담당자 메모: {item.admin_note}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
        <Pagination page={page} pages={pages} onChange={p => load(p, filterSt)} />
      </div>
    </div>
  );
}

/* ── 메인 ── */
export default function ConsultationPage() {
  const curUser  = getCurrentUser();
  const [showModal, setShowModal] = useState(false);
  const userId = curUser?.id || curUser?.user_id || null;
  const loginId = curUser?.login_id || curUser?.loginId || "";

  const handleDone = () => {
    setShowModal(false);
  };

  return (
    <div style={{
      minHeight: "100vh",
      background: "var(--eruso-cream-50, #faf7f0)",
      fontFamily: "Pretendard, 'Noto Sans KR', sans-serif",
      padding: "32px 32px 60px",
    }}>
      {/* 모달 */}
      {showModal && <ConsultationModal onClose={() => setShowModal(false)} onDone={handleDone} />}

      {/* 헤더 */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 28, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 900, color: "#1f3556", margin: "0 0 4px" }}>온라인 추모관 개설</h1>
          <p style={{ fontSize: 13, color: "#6b7280", margin: 0 }}>추모관 개설에 필요한 정보를 신청해 주세요 · 평균 1~2 영업일</p>
        </div>
        <button onClick={() => setShowModal(true)}
          style={{
            padding: "13px 28px", borderRadius: 2, border: "none",
            background: "#c7a65b", color: "#fff", fontSize: 15, fontWeight: 700,
            cursor: "pointer", fontFamily: "inherit",
            boxShadow: "0 4px 14px rgba(199,166,91,0.35)",
            whiteSpace: "nowrap",
          }}>
          추모관 개설 신청
        </button>
      </div>

      {/* 내 상담 내역 */}
      <div style={{ background: "#fff", borderRadius: 2, boxShadow: "0 4px 20px rgba(31,53,86,0.09)", padding: "28px 28px" }}>
        <h2 style={{ fontSize: 16, fontWeight: 800, color: "#1f3556", margin: "0 0 18px" }}>내 상담 내역</h2>
        <MyConsultations userId={userId} loginId={loginId} />
      </div>
    </div>
  );
}
