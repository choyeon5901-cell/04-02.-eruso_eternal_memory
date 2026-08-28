import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import API from "../api";
import StyleSelector from "../ui_kits/memoria/StyleSelector";

const TONES = [
  { value: "warm",   label: "따뜻하게" },
  { value: "calm",   label: "차분하게" },
  { value: "formal", label: "정중하게" },
];

const CONTENT_TYPES = [
  { value: "poem",    label: "추모 시",       icon: "📜" },
  { value: "message", label: "추모 메시지",   icon: "💌" },
  { value: "tribute", label: "헌정 글",       icon: "🌸" },
  { value: "video",   label: "AI 추모 영상",  icon: "🎬" },
];

const STEPS = [
  { id: 1, label: "기억 입력",  icon: "✍️" },
  { id: 2, label: "옵션 설정",  icon: "⚙️" },
  { id: 3, label: "스타일 선택", icon: "🎨" },
  { id: 4, label: "AI 생성",    icon: "🤖" },
];

function StepIndicator({ current }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 0, marginBottom: 36 }}>
      {STEPS.map((step, i) => (
        <div key={step.id} style={{ display: "flex", alignItems: "center", flex: 1 }}>
          <div style={{
            width: 44, height: 44, borderRadius: "50%", display: "flex",
            alignItems: "center", justifyContent: "center", flexShrink: 0,
            background: step.id <= current ? "var(--navy)" : "var(--cream-deep)",
            border: step.id === current ? "3px solid var(--gold)" : "2px solid var(--line)",
            fontSize: step.id < current ? 16 : 14,
            color: step.id <= current ? "#fff" : "var(--text-muted)",
            fontWeight: 700, transition: "all 0.3s", flexShrink: 0,
            boxShadow: step.id === current ? "var(--shadow-gold)" : "none",
          }}>
            {step.id < current ? "✓" : step.icon}
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: step.id <= current ? "var(--navy)" : "var(--text-muted)", marginLeft: 8, whiteSpace: "nowrap" }}>
            {step.label}
          </div>
          {i < STEPS.length - 1 && (
            <div style={{ flex: 1, height: 2, margin: "0 8px",
              background: step.id < current ? "var(--navy)" : "var(--line)",
              transition: "background 0.3s",
            }} />
          )}
        </div>
      ))}
    </div>
  );
}

function AIContentPage() {
  const { id: roomId } = useParams();
  const navigate = useNavigate();

  const [step, setStep]               = useState(1);
  const [roomTitle, setRoomTitle]     = useState("");
  const [memories, setMemories]       = useState("");
  const [keywords, setKeywords]       = useState([]);
  const [selectedTone, setTone]       = useState("warm");
  const [selectedType, setContentType] = useState("poem");
  const [selectedStyle, setSelectedStyle] = useState("misty-veil"); // ← 스타일 선택 state
  const [generating, setGenerating]   = useState(false);
  const [error, setError]             = useState("");
  const [result, setResult]           = useState(null);

  // Step 1 → 2: 키워드 자동 추천
  const handleStep1Next = async () => {
    if (!memories.trim()) { alert("기억을 입력해주세요."); return; }
    try {
      const res = await API.post("/assistive/keywords/related", { seed: memories, limit: 6 });
      setKeywords(res.data.keywords || []);
    } catch {
      setKeywords(["사랑합니다", "감사합니다", "기억합니다", "보고 싶습니다"]);
    }
    setStep(2);
  };

  // Step 2 → 3: 스타일 선택 화면으로 이동
  const handleStep2Next = () => { setStep(3); };

  // Step 3 → 4: AI 콘텐츠 생성 (텍스트 / 영상 분기)
  const handleGenerate = async () => {
    setGenerating(true);
    setError("");
    try {
      if (selectedType === "video") {
        // ── AI 영상 생성 흐름 ──
        const BACKEND = process.env.REACT_APP_BACKEND_ORIGIN || "https://api.erum2026.co.kr";

        // 1) 영상 작업 등록 (pending)
        const initRes = await API.post("/assistive/avatar-video/generate", {
          memorial_room_id: roomId || 1,
          script: memories.trim() || "고인을 추모하는 영상입니다.",
          tone:   selectedTone,
          consent_checked: true,
        });
        const assetId = initRes.data.id;

        // 2) 백그라운드 영상 생성 요청
        await fetch(`${BACKEND}/api/assistive/avatar-video/generate-task`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            asset_id:   assetId,
            room_title: roomTitle.trim() || `추모관 #${roomId}`,
            memories:   memories.trim(),
            keywords:   keywords.join(", "),
            tone:       selectedTone,
          }),
        });

        // 3) 폴링 (최대 3분, 10초 간격)
        let videoUrl = null;
        for (let i = 0; i < 18; i++) {
          await new Promise(r => setTimeout(r, 10000));
          const pollRes = await API.get(`/assistive/avatar-video/detail/${assetId}`);
          if (pollRes.data.generation_status === "completed" && pollRes.data.generated_video_url) {
            videoUrl = pollRes.data.generated_video_url;
            break;
          }
          if (pollRes.data.generation_status === "failed") {
            throw new Error("영상 생성에 실패했습니다.");
          }
        }
        if (!videoUrl) throw new Error("영상 생성 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.");

        setResult({
          content_type: "video",
          video_url:    videoUrl,
          room_title:   roomTitle.trim() || `추모관 #${roomId}`,
          note:         "AI가 생성한 추모 영상입니다.",
        });
        setStep(5);
      } else {
        // ── 텍스트 콘텐츠 생성 흐름 ──
        const res = await API.post("/assistive/memorial-content/generate", {
          room_title:   roomTitle.trim() || `추모관 #${roomId}`,
          memories:     memories.trim(),
          tone:         selectedTone,
          content_type: selectedType,
          keywords,
        });
        setResult(res.data);
        setStep(5);
      }
    } catch (err) {
      setError(err.response?.data?.detail || err.message || "AI 생성 중 오류가 발생했습니다.");
      setStep(3);
    } finally {
      setGenerating(false);
    }
  };

  // Step 2 → Step 3 (스타일 선택): 기존 "AI 생성" 버튼 동작
  const handleStep3 = () => { setStep(3); };

  // Step 3 → Step 4 (생성 중): StyleSelector의 onGenerate 콜백
  const handleStyleGenerate = (styleId) => {
    setSelectedStyle(styleId);
    setStep(4);
    setTimeout(handleGenerate, 300);
  };

  const handleReset = () => {
    setStep(1); setResult(null); setError("");
    setMemories(""); setKeywords([]); setTone("warm"); setContentType("poem");
    setSelectedStyle("misty-veil");
  };

  const BACKEND_ORIGIN = process.env.REACT_APP_BACKEND_ORIGIN || "https://api.erum2026.co.kr";
  const videoSrc = (url) => url && url.startsWith("http") ? url : `${BACKEND_ORIGIN}${url}`;

  return (
    <main className="page-shell fade-in" style={{ maxWidth: 760, margin: "0 auto" }}>

      {/* 헤더 */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 32 }}>
        <div>
          <p className="eyebrow">AI Content Wizard</p>
          <h1 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "8px 0 6px", fontSize: 28 }}>
            AI 추모 콘텐츠 생성
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: 13, margin: 0 }}>
            고인의 기억을 담은 추모 시, 메시지, 헌정 글, 영상을 AI가 생성합니다.
          </p>
        </div>
        <Link className="btn btn-ghost btn-sm" to={`/memorial/${roomId}?tab=home`}>
          ← 추모관으로
        </Link>
      </div>

      {/* 단계 표시 */}
      <StepIndicator current={step} />

      {/* ── STEP 1: 기억 입력 ── */}
      {step === 1 && (
        <div className="card fade-in" style={{ padding: 32 }}>
          <h2 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", marginTop: 0 }}>
            ✍️ 고인과의 기억을 입력해주세요
          </h2>
          <p style={{ color: "var(--text-sub)", fontSize: 14, marginBottom: 20 }}>
            함께한 여행, 식사, 대화, 특별했던 순간들을 자유롭게 적어주세요.<br />
            AI가 이 내용을 바탕으로 추모 콘텐츠를 생성합니다.
          </p>

          <div className="input-group" style={{ marginBottom: 20 }}>
            <label className="form-label">추모관 이름 (선택)</label>
            <input className="form-control" type="text"
              placeholder="예: 故 김영희 추모관"
              value={roomTitle} onChange={(e) => setRoomTitle(e.target.value)} />
          </div>

          <div className="input-group" style={{ marginBottom: 24 }}>
            <label className="form-label">기억 기록 <span style={{ color: "var(--danger)" }}>*</span></label>
            <textarea className="form-control" rows={6}
              placeholder="예: 아버지는 매년 봄이 되면 가족을 데리고 벚꽃 구경을 가셨어요..."
              value={memories} onChange={(e) => setMemories(e.target.value)}
              style={{ resize: "vertical" }} />
            <span style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4, display: "block" }}>
              {memories.length}자 (권장 50자 이상)
            </span>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-primary" onClick={handleStep1Next}>
              다음 단계 →
            </button>
          </div>
        </div>
      )}

      {/* ── STEP 2: 옵션 설정 ── */}
      {step === 2 && (
        <div className="card fade-in" style={{ padding: 32 }}>
          <h2 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", marginTop: 0 }}>
            ⚙️ 콘텐츠 옵션을 선택하세요
          </h2>

          {keywords.length > 0 && (
            <div style={{ marginBottom: 24 }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: "var(--text-sub)", marginBottom: 10 }}>
                💡 AI 추천 키워드
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {keywords.map((kw) => (
                  <span key={kw} style={{
                    padding: "6px 14px", borderRadius: 2,
                    background: "var(--cream-deep)", border: "1px solid var(--line)",
                    fontSize: 13, color: "var(--navy)", fontWeight: 600,
                  }}>
                    #{kw}
                  </span>
                ))}
              </div>
            </div>
          )}

          <p style={{ fontSize: 13, fontWeight: 700, color: "var(--navy)", marginBottom: 12 }}>어조 선택</p>
          <div style={{ display: "flex", gap: 10, marginBottom: 24 }}>
            {TONES.map((t) => (
              <button key={t.value} type="button"
                onClick={() => setTone(t.value)}
                style={{
                  padding: "10px 20px", borderRadius: "var(--radius)",
                  border: selectedTone === t.value ? "2px solid var(--navy)" : "1px solid var(--line)",
                  background: selectedTone === t.value ? "rgba(44,62,80,0.08)" : "#fff",
                  fontWeight: 600, color: "var(--navy)", cursor: "pointer",
                }}>
                {t.label}
              </button>
            ))}
          </div>

          <p style={{ fontSize: 13, fontWeight: 700, color: "var(--navy)", marginBottom: 12 }}>콘텐츠 종류</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 28 }}>
            {CONTENT_TYPES.map((ct) => (
              <button key={ct.value} type="button"
                onClick={() => setContentType(ct.value)}
                style={{
                  padding: "16px 12px",
                  border: selectedType === ct.value ? "2px solid var(--navy)" : "1px solid var(--line)",
                  borderRadius: "var(--radius)",
                  background: selectedType === ct.value ? "rgba(44,62,80,0.08)" : "#fff",
                  cursor: "pointer", textAlign: "center", transition: "all 0.2s",
                }}>
                <div style={{ fontSize: 28, marginBottom: 6 }}>{ct.icon}</div>
                <div style={{ fontWeight: 600, color: "var(--navy)", fontSize: 14 }}>{ct.label}</div>
                {ct.value === "video" && (
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                    약 2~3분 소요
                  </div>
                )}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 10, justifyContent: "space-between" }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep(1)}>← 이전</button>
            <button type="button" className="btn btn-gold" onClick={handleStep3}>
              🎨 다음: 스타일 선택 →
            </button>
          </div>
        </div>
      )}

      {/* ── STEP 3: 스타일 선택 (StyleSelector 전체 화면) ── */}
      {step === 3 && (
        <StyleSelector
          uploadedImageSrc={null}
          initialStyle={selectedStyle}
          onStyleChange={setSelectedStyle}
          onPrev={() => setStep(2)}
          onGenerate={handleStyleGenerate}
        />
      )}

      {/* ── STEP 4: 생성 중 ── */}
      {step === 4 && (
        <div className="card fade-in" style={{ padding: 48, textAlign: "center" }}>
          {generating ? (
            <>
              <div className="spinner" style={{ margin: "0 auto 24px", width: 48, height: 48, border: "4px solid var(--line)", borderTop: "4px solid var(--navy)", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
              <h2 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)" }}>
                {selectedType === "video" ? "AI 영상을 생성 중입니다" : "AI가 콘텐츠를 생성 중입니다"}
              </h2>
              <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
                {selectedType === "video"
                  ? "고인의 기억을 담은 추모 영상을 만들고 있습니다. (약 2~3분 소요)"
                  : `고인의 기억을 담은 ${CONTENT_TYPES.find((t) => t.value === selectedType)?.label}을 만들고 있습니다.`}
              </p>
            </>
          ) : error ? (
            <>
              <p style={{ fontSize: 36, marginBottom: 16 }}>⚠️</p>
              <h2 style={{ color: "var(--danger)", fontFamily: "var(--font-serif)" }}>생성 오류</h2>
              <p style={{ color: "var(--text-sub)" }}>{error}</p>
              <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={handleStep3}>
                다시 시도
              </button>
            </>
          ) : null}
        </div>
      )}

      {/* ── STEP 5: 결과 ── */}
      {step === 5 && result && (
        <div className="fade-in">
          <div className="card" style={{
            padding: 36,
            background: "linear-gradient(135deg, rgba(44,62,80,0.96), rgba(26,37,53,0.98))",
            color: "#fff", marginBottom: 20,
          }}>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase", color: "rgba(255,255,255,0.5)", margin: "0 0 8px" }}>
              AI Generated · {CONTENT_TYPES.find((t) => t.value === selectedType)?.label}
            </p>
            <h2 style={{ fontFamily: "var(--font-serif)", color: "#fff", margin: "0 0 20px", fontSize: 26 }}>
              {result.room_title || roomTitle || ("추모관 #" + roomId)}
            </h2>

            {/* 영상 결과 */}
            {result.content_type === "video" && result.video_url ? (
              <div>
                <video
                  controls
                  autoPlay
                  aria-label="생성한 추모 영상"
                  style={{ width: "100%", borderRadius: 2, maxHeight: 420, background: "#000", marginBottom: 16 }}
                  src={videoSrc(result.video_url)}
                >
                  브라우저가 영상 재생을 지원하지 않습니다.
                </video>
                <a
                  href={videoSrc(result.video_url)}
                  download="추모영상.mp4"
                  className="btn btn-primary"
                  style={{ display: "inline-block", marginRight: 10 }}
                >
                  ⬇️ 영상 다운로드
                </a>
                <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 13, marginTop: 12 }}>
                  {result.note}
                </p>
              </div>
            ) : (
              /* 텍스트 결과 */
              <>
                <div style={{ whiteSpace: "pre-line", lineHeight: 2.0, fontSize: 17, color: "rgba(255,255,255,0.88)" }}>
                  {result.poem || result.tribute_message || result.memorial_text}
                </div>
                <div style={{ marginTop: 20, padding: "12px 0 0", borderTop: "1px solid rgba(255,255,255,0.12)", fontSize: 12, color: "rgba(255,255,255,0.4)" }}>
                  어조: {TONES.find((t) => t.value === result.tone)?.label || result.tone} ·
                  키워드: {(result.keywords_used || []).join(", ")} ·
                  {result.note}
                </div>
              </>
            )}
          </div>

          {/* 추모 메시지 (텍스트 전용) */}
          {result.tribute_message && result.poem && (
            <div className="card" style={{ padding: 24, marginBottom: 20 }}>
              <h3 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "0 0 12px" }}>
                💌 추모 메시지
              </h3>
              <p style={{ color: "var(--text-sub)", lineHeight: 1.9 }}>{result.tribute_message}</p>
            </div>
          )}

          {/* 액션 버튼 */}
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {result.content_type !== "video" && (
              <button type="button" className="btn btn-primary"
                onClick={() => {
                  navigator.clipboard.writeText(result.poem || result.tribute_message || "");
                  alert("클립보드에 복사되었습니다.");
                }}>
                📋 복사하기
              </button>
            )}
            <Link className="btn btn-ghost" to={"/memorial/" + roomId + "?tab=message"}>
              💌 추모관에 등록하기
            </Link>
            <button type="button" className="btn btn-ghost" onClick={handleReset}>
              🔄 다시 생성하기
            </button>
          </div>
        </div>
      )}

    </main>
  );
}

export default AIContentPage;
