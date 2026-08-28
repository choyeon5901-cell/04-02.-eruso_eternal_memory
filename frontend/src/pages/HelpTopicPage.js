import { Link, useParams } from "react-router-dom";
import { getHelpTopic } from "../data/helpTopics";
import "../App.css";

function HelpTopicPage() {
  const { topicId } = useParams();
  const topic = getHelpTopic(topicId);

  const handleSpeak = () => {
    if (!topic) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `${topic.title}. ${topic.summary}. ${topic.detail}`
    );
    utterance.lang  = "ko-KR";
    utterance.rate  = 0.92;
    window.speechSynthesis.speak(utterance);
  };

  const handleStop = () => window.speechSynthesis.cancel();

  if (!topic) {
    return (
      <main className="page-shell fade-in" style={{ maxWidth: 640, margin: "0 auto" }}>
        <div className="card" style={{ padding: 32, textAlign: "center" }}>
          <p style={{ fontSize: 36, marginBottom: 16 }}>🔍</p>
          <h1 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)" }}>
            도움말을 찾을 수 없습니다
          </h1>
          <Link className="btn btn-primary" to="/" style={{ display: "inline-flex", marginTop: 16 }}>
            기본 페이지로 이동
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell fade-in ko-doc ko-doc-prose" style={{ maxWidth: 900, margin: "0 auto" }}>

      {/* 헤더 */}
      <section style={{ marginBottom: 32 }}>
        <p className="eyebrow">Help Detail</p>
        <h1 className="ko-doc-title" style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", fontSize: 30 }}>
          {topic.title}
        </h1>
        <p className="ko-doc-body" style={{ color: "var(--text-sub)", fontSize: 15 }}>{topic.summary}</p>

        {/* 음성 읽기 버튼 */}
        <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSpeak}>
            🔊 음성으로 듣기
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleStop}>
            ⏹ 음성 중지
          </button>
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 24 }}>

        {/* 상세 설명 */}
        <article className="card" style={{ padding: 28 }}>
          <p className="eyebrow" style={{ marginTop: 0 }}>Description</p>
          <h2 className="ko-doc-title" style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", fontSize: 20 }}>
            기능 설명
          </h2>
          <p className="ko-doc-body" style={{ color: "var(--text-sub)", fontSize: 15 }}>
            {topic.detail}
          </p>
          <div style={{ display: "flex", gap: 12, marginTop: 24 }}>
            <Link className="btn btn-primary btn-sm" to="/">기본 페이지</Link>
            <Link className="btn btn-ghost btn-sm" to="/signup">회원가입</Link>
          </div>
        </article>

        {/* 단계별 안내 */}
        <aside className="card" style={{ padding: 24, alignSelf: "start" }}>
          <p className="eyebrow" style={{ marginTop: 0 }}>Flow</p>
          <h2 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "0 0 16px", fontSize: 18 }}>
            진행 순서
          </h2>
          <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 12 }}>
            {topic.steps.map((step, i) => (
              <li key={step} style={{
                display: "flex", alignItems: "center", gap: 12,
                padding: "10px 14px",
                background: "rgba(255,255,255,0.70)",
                border: "1px solid var(--line)",
                borderRadius: "var(--radius)",
              }}>
                <span style={{
                  minWidth: 28, height: 28, borderRadius: "50%",
                  background: "var(--navy)", color: "#fff",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 12, fontWeight: 700,
                }}>
                  {i + 1}
                </span>
                <span style={{ fontSize: 14, color: "var(--text-sub)" }}>{step}</span>
              </li>
            ))}
          </ol>
        </aside>

      </div>

    </main>
  );
}

export default HelpTopicPage;
