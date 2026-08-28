/**
 * MemorialGuidePanel — 웹 추모관 상세 "기억 안내" 탭
 * API: /api/ai/v1/rooms/{id}/...
 */
import { useCallback, useEffect, useRef, useState } from "react";
import API from "../api";

const SUGGESTIONS = [
  "고향이 어디인가요?",
  "가족과의 추억이 기록에 있나요?",
  "생전에 남긴 말씀이 있나요?",
];

function aiError(err) {
  const status = err?.response?.status;
  const detail = err?.response?.data?.detail;
  if (detail && typeof detail === "object" && detail.error) {
    return detail.error;
  }
  if (status === 404) {
    return {
      code: "NOT_FOUND",
      message:
        "기억 안내 API를 찾을 수 없습니다. 로컬 백엔드(http://127.0.0.1:1210)에 Phase1이 떠 있는지, REACT_APP_API_BASE_URL을 확인해 주세요.",
    };
  }
  if (status === 403) {
    const nested = detail?.error;
    if (nested?.code === "PLAN_REQUIRED") {
      return {
        code: "PLAN_REQUIRED",
        message:
          nested.message ||
          "기억의 공유(SHARE) 이상 요금제에서 기억 안내를 사용할 수 있습니다.",
        details: nested.details || {},
      };
    }
    if (nested?.code === "FORBIDDEN") {
      return {
        code: "FORBIDDEN",
        message: nested.message || "이 추모관을 관리할 권한이 없습니다.",
        details: nested.details || {},
      };
    }
    if (typeof detail === "string") {
      return { code: "FORBIDDEN", message: detail };
    }
    return {
      code: "FORBIDDEN",
      message: nested?.message || "요청이 거부되었습니다.",
    };
  }
  if (status === 401) {
    return {
      code: "UNAUTHORIZED",
      message: "로그인이 필요합니다. 다시 로그인해 주세요.",
    };
  }
  if (typeof detail === "string") {
    return { code: "ERROR", message: detail };
  }
  return {
    code: "ERROR",
    message: err?.message || "요청에 실패했습니다.",
  };
}

function sourceLabel(type) {
  if (type === "fact_card") return "사실";
  if (type === "guestbook") return "방명록";
  if (type === "profile") return "소개";
  if (type === "message") return "메시지";
  return "기록";
}

export default function MemorialGuidePanel({ roomId, roomTitle, embedded = false }) {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [input, setInput] = useState("");
  const [factLabel, setFactLabel] = useState("");
  const [factValue, setFactValue] = useState("");
  const [banner, setBanner] = useState("");
  const [planHint, setPlanHint] = useState(false);
  const bottomRef = useRef(null);

  const loadSettings = useCallback(async () => {
    if (!roomId) return;
    setLoading(true);
    setBanner("");
    try {
      const { data } = await API.get(`/ai/v1/rooms/${roomId}/settings`);
      setSettings(data);
    } catch (e) {
      setBanner(aiError(e).message);
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages, busy]);

  const enableChat = async () => {
    setBusy(true);
    setBanner("");
    setPlanHint(false);
    try {
      const { data } = await API.patch(`/ai/v1/rooms/${roomId}/settings`, {
        chat_enabled: true,
        consent_accepted: true,
      });
      setSettings(data);
      setBanner("기억 안내가 켜졌습니다. 사실 카드를 추가하거나 바로 질문해 보세요.");
    } catch (e) {
      const err = aiError(e);
      setBanner(err.message);
      if (err.code === "PLAN_REQUIRED") {
        setPlanHint(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const rebuild = async () => {
    setBusy(true);
    setBanner("");
    try {
      const { data } = await API.post(`/ai/v1/rooms/${roomId}/index/rebuild`, {});
      setBanner(`인덱싱 완료 · ${data.result?.chunk_count ?? 0}건`);
      await loadSettings();
    } catch (e) {
      setBanner(aiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const addFact = async () => {
    const label = factLabel.trim();
    const value = factValue.trim();
    if (!label || !value) {
      setBanner("항목과 내용을 모두 입력해 주세요.");
      return;
    }
    setBusy(true);
    setBanner("");
    try {
      await API.post(`/ai/v1/rooms/${roomId}/facts`, { label, value, weight: 1 });
      setFactLabel("");
      setFactValue("");
      setBanner("사실 카드가 저장되었습니다.");
      await loadSettings();
    } catch (e) {
      setBanner(aiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const send = async (preset) => {
    const message = (preset ?? input).trim();
    if (!message || busy) return;
    setInput("");
    setBusy(true);
    setBanner("");
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", content: message },
    ]);
    try {
      const { data } = await API.post(`/ai/v1/rooms/${roomId}/chat`, {
        message,
        session_id: sessionId,
        locale: "ko-KR",
      });
      setSessionId(data.session_id);
      setMessages((prev) => [
        ...prev,
        {
          id: data.message_id,
          role: "assistant",
          content: data.answer,
          refusal: data.refusal,
          citations: data.citations || [],
          quota: data.quota,
        },
      ]);
    } catch (e) {
      const err = aiError(e);
      setBanner(err.message);
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content: err.message,
          refusal: true,
          citations: [],
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const ready = !!settings?.chat_enabled && !!settings?.consent_accepted_at;

  return (
    <section
      className="kiosk-panel"
      style={
        embedded
          ? {
              background: "transparent",
              borderRadius: 0,
              padding: 0,
              border: "none",
              margin: 0,
              boxShadow: "none",
              maxWidth: "none",
            }
          : {
              background: "var(--eruso-cream-50, #FAF8F5)",
              borderRadius: 0,
              padding: "20px 18px 24px",
              border: "none",
              borderTop: "1px solid rgba(199,166,91,0.22)",
              borderBottom: "1px solid rgba(199,166,91,0.22)",
            }
      }
    >
      {!embedded && (
      <header style={{ marginBottom: 14 }}>
        <p style={{ margin: 0, fontSize: 12, letterSpacing: "0.12em", color: "var(--eruso-gold-600)", fontWeight: 600 }}>
          GUIDE
        </p>
        <h2 style={{ margin: "4px 0 6px", fontSize: 22, fontWeight: 800, color: "var(--eruso-navy-900)" }}>
          기억 안내
        </h2>
        <p style={{ margin: 0, fontSize: 13, color: "var(--eruso-ink-500)", lineHeight: 1.6 }}>
          {roomTitle ? `${roomTitle} · ` : ""}
          등록된 기억으로만 답합니다. 근거가 없으면 지어내지 않습니다.
        </p>
      </header>
      )}

      {banner && (
        <div
          style={{
            marginBottom: 12,
            padding: "10px 12px",
            borderRadius: 2,
            background: planHint ? "rgba(199,166,91,0.12)" : "rgba(31,53,86,0.06)",
            color: "var(--eruso-navy-800)",
            fontSize: 13,
          }}
        >
          <div>{banner}</div>
          {planHint && (
            <a
              href="/pricing"
              style={{
                display: "inline-block",
                marginTop: 8,
                color: "var(--eruso-gold-600)",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              요금제 보기 →
            </a>
          )}
        </div>
      )}

      {loading ? (
        <p style={{ color: "var(--eruso-ink-400)" }}>불러오는 중…</p>
      ) : (
        <>
          {!ready && (
            <div
              style={{
                background: "#fff",
                borderRadius: 2,
                padding: 18,
                marginBottom: 14,
                border: "1px solid rgba(199,166,91,0.28)",
              }}
            >
              <p style={{ margin: "0 0 12px", fontSize: 14, lineHeight: 1.65, color: "var(--eruso-ink-600)" }}>
                방명록·소개·사실 카드에 남은 내용만으로 차분히 안내합니다.
                고인 1인칭 사칭은 하지 않습니다.
              </p>
              <button
                type="button"
                onClick={enableChat}
                disabled={busy}
                style={{
                  border: "none",
                  borderRadius: 2,
                  height: 44,
                  padding: "0 18px",
                  background: "var(--eruso-navy-900)",
                  color: "#fff",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {busy ? "처리 중…" : "동의하고 켜기"}
              </button>
            </div>
          )}

          {ready && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.2fr)",
                gap: 14,
                marginBottom: 14,
              }}
              className="memorial-guide-grid"
            >
              <div style={{ background: "#fff", borderRadius: 2, padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <strong style={{ color: "var(--eruso-navy-900)" }}>사실 카드</strong>
                  <button
                    type="button"
                    onClick={rebuild}
                    disabled={busy}
                    style={{
                      border: "1px solid rgba(31,53,86,0.15)",
                      background: "#fff",
                      borderRadius: 2,
                      padding: "6px 10px",
                      fontSize: 12,
                      cursor: "pointer",
                      color: "var(--eruso-navy-700)",
                    }}
                  >
                    인덱스 재구축
                  </button>
                </div>
                <input
                  value={factLabel}
                  onChange={(e) => setFactLabel(e.target.value)}
                  placeholder="항목 (예: 고향)"
                  maxLength={40}
                  style={inputStyle}
                />
                <input
                  value={factValue}
                  onChange={(e) => setFactValue(e.target.value)}
                  placeholder="내용 (예: 세종특별자치시)"
                  maxLength={500}
                  style={{ ...inputStyle, marginTop: 8 }}
                />
                <button
                  type="button"
                  onClick={addFact}
                  disabled={busy}
                  style={{
                    marginTop: 10,
                    width: "100%",
                    height: 40,
                    border: "none",
                    borderRadius: 2,
                    background: "var(--eruso-gold-600)",
                    color: "#fff",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  사실 저장
                </button>
                <p style={{ margin: "8px 0 0", fontSize: 11, color: "var(--eruso-ink-400)" }}>
                  상태 {settings?.index_status || "idle"}
                  {typeof settings?.chunk_count === "number" ? ` · ${settings.chunk_count}건` : ""}
                </p>
              </div>

              <div style={{ background: "#fff", borderRadius: 2, padding: 14, minHeight: 320, display: "flex", flexDirection: "column" }}>
                <div style={{ flex: 1, overflowY: "auto", maxHeight: 420, paddingRight: 4 }}>
                  {messages.length === 0 && (
                    <div style={{ marginBottom: 10 }}>
                      <p style={{ margin: "0 0 8px", fontSize: 12, color: "var(--eruso-ink-400)" }}>이렇게 물어보세요</p>
                      {SUGGESTIONS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => send(q)}
                          style={{
                            display: "block",
                            width: "100%",
                            textAlign: "left",
                            marginBottom: 8,
                            padding: "10px 12px",
                            borderRadius: 2,
                            border: "1px solid rgba(31,53,86,0.08)",
                            background: "var(--eruso-cream-50)",
                            cursor: "pointer",
                            color: "var(--eruso-navy-800)",
                            fontSize: 13,
                          }}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  )}

                  {messages.map((m) => {
                    const mine = m.role === "user";
                    return (
                      <div
                        key={m.id}
                        style={{
                          marginBottom: 10,
                          maxWidth: "90%",
                          marginLeft: mine ? "auto" : 0,
                          marginRight: mine ? 0 : "auto",
                          padding: "10px 12px",
                          borderRadius: 2,
                          background: mine
                            ? "var(--eruso-navy-900)"
                            : m.refusal
                              ? "rgba(199,166,91,0.1)"
                              : "#fff",
                          color: mine ? "#fff" : "var(--eruso-navy-900)",
                          border: mine ? "none" : "1px solid rgba(31,53,86,0.08)",
                          boxShadow: mine ? "none" : "0 2px 8px rgba(31,53,86,0.04)",
                        }}
                      >
                        {!mine && (
                          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--eruso-gold-600)", marginBottom: 4 }}>
                            {m.refusal ? "기록에 없음" : "기억 안내"}
                          </div>
                        )}
                        <div style={{ fontSize: 14, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{m.content}</div>
                        {!mine && m.citations?.length > 0 && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                            {m.citations.slice(0, 4).map((c) => (
                              <span
                                key={c.chunk_id || c.snippet}
                                style={{
                                  fontSize: 11,
                                  padding: "3px 8px",
                                  borderRadius: 2,
                                  background: "var(--eruso-cream-100, #F5F1E8)",
                                  color: "var(--eruso-ink-500)",
                                }}
                                title={c.snippet}
                              >
                                {sourceLabel(c.source_type)} · {(c.snippet || "").slice(0, 24)}
                              </span>
                            ))}
                          </div>
                        )}
                        {m.quota && (
                          <div style={{ marginTop: 6, fontSize: 10, opacity: 0.7 }}>
                            오늘 {m.quota.used}/{m.quota.limit}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {busy && <p style={{ fontSize: 12, color: "var(--eruso-ink-400)" }}>답변 준비 중…</p>}
                  <div ref={bottomRef} />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    send();
                  }}
                  style={{ display: "flex", gap: 8, marginTop: 12 }}
                >
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={ready ? "등록된 기억에 대해 물어보세요" : "먼저 기억 안내를 켜 주세요"}
                    disabled={!ready || busy}
                    maxLength={2000}
                    style={{ ...inputStyle, flex: 1 }}
                  />
                  <button
                    type="submit"
                    disabled={!ready || busy || !input.trim()}
                    style={{
                      border: "none",
                      borderRadius: 2,
                      minWidth: 72,
                      background: "var(--eruso-gold-600)",
                      color: "#fff",
                      fontWeight: 700,
                      cursor: "pointer",
                      opacity: !ready || busy || !input.trim() ? 0.45 : 1,
                    }}
                  >
                    전송
                  </button>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      <style>{`
        @media (max-width: 860px) {
          .memorial-guide-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </section>
  );
}

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  border: "1px solid rgba(31,53,86,0.12)",
  borderRadius: 2,
  padding: "10px 12px",
  fontSize: 14,
  background: "var(--eruso-cream-50, #FAF8F5)",
  color: "var(--eruso-navy-900)",
};
