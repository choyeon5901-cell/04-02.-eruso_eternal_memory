/**
 * SchedulePage — 추모 일정 관리
 * 경로: /memorial/:id/schedule
 */
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import API from "../api";
import { getCurrentUser } from "../auth";
import "../App.css";

const SCHEDULE_TYPES = [
  "기일/추모행사",
  "성묘",
  "현충일/국가행사",
  "가족 모임",
  "온라인 추모",
  "기타",
];

function formatDate(isoString) {
  if (!isoString) return "—";
  const d = new Date(isoString);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
}

function SchedulePage() {
  const { id: roomId } = useParams();
  const user = getCurrentUser();
  const userId = user?.id || user?.user_id || "";
  const userRole = user?.role || "user";

  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // 폼 상태
  const [form, setForm] = useState({
    title:         "",
    schedule_type: "기일/추모행사",
    schedule_at:   "",
    location:      "",
    memo:          "",
  });

  const fetchSchedules = useCallback(async () => {
    if (!roomId || !userId) return;
    try {
      setLoading(true);
      const res = await API.get("/memorial-schedules", {
        params: { room_id: roomId, current_user_id: userId, current_user_role: userRole },
      });
      setSchedules(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("일정 조회 오류:", err);
      setError(err.response?.data?.detail || "일정을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [roomId, userId, userRole]);

  useEffect(() => { fetchSchedules(); }, [fetchSchedules]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) { alert("제목을 입력해주세요."); return; }
    if (!form.schedule_at)  { alert("일정 날짜를 선택해주세요."); return; }

    setSubmitting(true);
    try {
      await API.post("/memorial-schedules", {
        memorial_room_id:  Number(roomId),
        title:             form.title.trim(),
        schedule_type:     form.schedule_type,
        schedule_at:       new Date(form.schedule_at).toISOString(),
        location:          form.location.trim(),
        memo:              form.memo.trim(),
        current_user_id:   userId,
        current_user_role: userRole,
      });
      setForm({ title: "", schedule_type: "기일/추모행사", schedule_at: "", location: "", memo: "" });
      setShowForm(false);
      await fetchSchedules();
      alert("일정이 등록되었습니다.");
    } catch (err) {
      console.error("일정 등록 오류:", err);
      alert(err.response?.data?.detail || "일정 등록에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (scheduleId) => {
    if (!window.confirm("이 일정을 삭제할까요?")) return;
    try {
      await API.delete(`/memorial-schedules/${scheduleId}`, {
        params: { current_user_id: userId, current_user_role: userRole },
      });
      await fetchSchedules();
    } catch (err) {
      alert(err.response?.data?.detail || "삭제에 실패했습니다.");
    }
  };

  const typeColor = (type) => {
    const map = {
      "기일/추모행사":  "#c9a961",
      "성묘":           "#7f9e7e",
      "현충일/국가행사":"#3d5a80",
      "가족 모임":       "#b8a9c9",
      "온라인 추모":     "#5b7fa6",
      "기타":            "#8c8680",
    };
    return map[type] || "#8c8680";
  };

  return (
    <main className="page-shell fade-in" style={{ maxWidth: 860, margin: "0 auto" }}>

      {/* 헤더 */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 28 }}>
        <div>
          <p className="eyebrow">Memorial Schedule</p>
          <h1 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "8px 0 6px", fontSize: 28 }}>
            추모 일정 관리
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: 13, margin: 0 }}>
            기일, 성묘, 행사 일정을 등록하고 관리합니다.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <Link className="btn btn-ghost btn-sm" to={`/memorial/${roomId}?tab=home`}>
            ← 추모관으로
          </Link>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowForm(!showForm)}>
            {showForm ? "취소" : "+ 일정 추가"}
          </button>
        </div>
      </div>

      {/* 일정 추가 폼 */}
      {showForm && (
        <div className="card fade-in" style={{ padding: 24, marginBottom: 24, border: "2px solid var(--gold)" }}>
          <h3 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "0 0 20px", fontSize: 18 }}>
            새 일정 등록
          </h3>
          <form onSubmit={handleSubmit} style={{ display: "grid", gap: 16 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div className="input-group">
                <label className="form-label">제목 <span style={{ color: "var(--danger)" }}>*</span></label>
                <input className="form-control" type="text" placeholder="예: 아버지 기일 추모제"
                  value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div className="input-group">
                <label className="form-label">유형</label>
                <select className="form-control" value={form.schedule_type}
                  onChange={(e) => setForm({ ...form, schedule_type: e.target.value })}>
                  {SCHEDULE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div className="input-group">
                <label className="form-label">날짜/시간 <span style={{ color: "var(--danger)" }}>*</span></label>
                <input className="form-control" type="datetime-local"
                  value={form.schedule_at} onChange={(e) => setForm({ ...form, schedule_at: e.target.value })} />
              </div>
              <div className="input-group">
                <label className="form-label">장소</label>
                <input className="form-control" type="text" placeholder="예: 국립서울현충원"
                  value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
              </div>
            </div>
            <div className="input-group">
              <label className="form-label">메모</label>
              <textarea className="form-control" rows={3} placeholder="일정에 대한 추가 안내를 입력하세요."
                value={form.memo} onChange={(e) => setForm({ ...form, memo: e.target.value })}
                style={{ resize: "vertical" }} />
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowForm(false)}>취소</button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                {submitting ? "등록 중…" : "일정 등록"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 에러 */}
      {error && <p style={{ color: "var(--danger)", marginBottom: 16 }}>{error}</p>}

      {/* 일정 목록 */}
      {loading ? (
        <div style={{ textAlign: "center", padding: 48 }}>
          <div className="spinner" style={{ margin: "0 auto" }} />
        </div>
      ) : schedules.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: "center" }}>
          <p style={{ fontSize: 36, marginBottom: 16 }}>📅</p>
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>등록된 일정이 없습니다.</p>
          <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: 16 }}
            onClick={() => setShowForm(true)}>
            첫 번째 일정 등록하기
          </button>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {schedules.map((s) => (
            <div key={s.id} className="card" style={{ padding: "18px 24px", display: "flex", alignItems: "flex-start", gap: 18 }}>
              {/* 유형 배지 */}
              <div style={{
                minWidth: 10, alignSelf: "stretch",
                background: typeColor(s.schedule_type),
                borderRadius: 2,
              }} />
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                  <h3 style={{ margin: 0, fontFamily: "var(--font-serif)", color: "var(--navy)", fontSize: 18 }}>
                    {s.title}
                  </h3>
                  <span style={{
                    padding: "2px 10px", borderRadius: "var(--radius-full)", fontSize: 11, fontWeight: 700,
                    background: `${typeColor(s.schedule_type)}20`, color: typeColor(s.schedule_type),
                    border: `1px solid ${typeColor(s.schedule_type)}40`,
                  }}>
                    {s.schedule_type}
                  </span>
                </div>
                <p style={{ margin: "0 0 4px", fontSize: 14, color: "var(--gold-dark)", fontWeight: 600 }}>
                  🗓️ {formatDate(s.schedule_at)}
                </p>
                {s.location && (
                  <p style={{ margin: "0 0 4px", fontSize: 13, color: "var(--text-sub)" }}>
                    📍 {s.location}
                  </p>
                )}
                {s.memo && (
                  <p style={{ margin: "0", fontSize: 13, color: "var(--text-muted)", lineHeight: 1.6 }}>
                    {s.memo}
                  </p>
                )}
              </div>
              <button type="button" onClick={() => handleDelete(s.id)}
                style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: 18, padding: 4 }}
                title="일정 삭제">
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

    </main>
  );
}

export default SchedulePage;
