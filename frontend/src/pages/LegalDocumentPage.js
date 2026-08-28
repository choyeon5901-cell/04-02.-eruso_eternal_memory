import { Link, useParams } from "react-router-dom";
import AppBreadcrumb from "../components/AppBreadcrumb";
import { getLegalDocument, LEGAL_VERSION } from "../data/legalDocuments";
import "../App.css";

function LegalDocumentPage() {
  const { docId } = useParams();
  const doc = getLegalDocument(docId);

  if (!doc) {
    return (
      <main className="page-shell fade-in" style={{ maxWidth: 720, margin: "0 auto", padding: 24 }}>
        <div className="card" style={{ padding: 32, textAlign: "center" }}>
          <h1 style={{ fontSize: 22, marginBottom: 12 }}>문서를 찾을 수 없습니다</h1>
          <Link to="/login" className="btn btn-primary" style={{ display: "inline-flex" }}>
            로그인으로 이동
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main id="main-content" tabIndex={-1} className="page-shell fade-in ko-doc ko-doc-prose" style={{ maxWidth: 760, margin: "0 auto", padding: "32px 20px 64px" }}>
      <AppBreadcrumb variant="user" />
      <p className="eyebrow">Legal</p>
      <h1 className="ko-doc-title" style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", fontSize: 28 }}>
        {doc.title}
      </h1>
      <p style={{ color: "var(--text-muted)", fontSize: 13, marginBottom: 28 }}>시행일 {LEGAL_VERSION}</p>

      <article className="card ko-doc ko-doc-prose" style={{ padding: "28px 26px" }}>
        {doc.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="ko-doc-title" style={{ fontSize: 16, fontWeight: 700, color: "var(--navy-mid)" }}>
              {section.heading}
            </h2>
            <p className="ko-doc-body" style={{ fontSize: 16, color: "var(--text-sub)", whiteSpace: "pre-line" }}>
              {section.body}
            </p>
          </section>
        ))}
      </article>

      <div style={{ marginTop: 20, display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Link to="/signup" className="btn btn-primary btn-sm">회원가입</Link>
        <Link to="/login" className="btn btn-ghost btn-sm">로그인</Link>
      </div>
    </main>
  );
}

export default LegalDocumentPage;
