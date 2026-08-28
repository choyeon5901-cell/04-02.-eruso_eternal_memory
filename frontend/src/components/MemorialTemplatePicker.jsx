import { Fragment, useEffect, useMemo, useState } from "react";
import { AdminButton, AdminDashPeriodBar } from "./admin";

const TEMPLATE_PAGE_SIZE = 20;

function visiblePages(current, last) {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
  const set = new Set([1, last, current - 1, current, current + 1]);
  return [...set].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
}

function includesQ(value, q) {
  const needle = String(q || "").trim().toLowerCase();
  if (!needle) return true;
  return String(value || "").toLowerCase().includes(needle);
}

function filterTemplates(options, applied) {
  const title = applied.title?.trim();
  const content = applied.content?.trim();
  const keyword = applied.keyword?.trim();
  if (!title && !content && !keyword) return options;

  return options.filter((tmpl) => {
    if (title && !includesQ(tmpl.label, title)) return false;
    if (content && !includesQ(tmpl.description, content)) return false;
    if (keyword) {
      const haystack = [
        tmpl.id,
        tmpl.concept,
        tmpl.label,
        tmpl.description,
        ...(tmpl.tags || []),
      ]
        .filter(Boolean)
        .join(" ");
      if (!includesQ(haystack, keyword)) return false;
    }
    return true;
  });
}

function TemplateCard({ tmpl, isSel, onSelect }) {
  return (
    <div
      role="radio"
      aria-checked={isSel}
      tabIndex={0}
      onClick={() => onSelect(tmpl.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onSelect(tmpl.id);
      }}
      style={{
        cursor: "pointer",
        borderRadius: 2,
        overflow: "hidden",
        border: isSel
          ? `2px solid ${tmpl.accent}`
          : "2px solid var(--eruso-ink-100,#E5E7EB)",
        background: isSel ? "var(--eruso-cream-100,#F5F0E8)" : "#FFFFFF",
        boxShadow: isSel
          ? `0 8px 28px rgba(31,53,86,0.16), 0 0 0 3px ${tmpl.accent}30`
          : "0 3px 14px rgba(31,53,86,0.07)",
        transform: isSel ? "translateY(-4px) scale(1.01)" : "none",
        transition: "all 220ms cubic-bezier(0.32,0.72,0,1)",
        position: "relative",
        outline: "none",
      }}
    >
      <div style={{ width: "100%", height: 180, overflow: "hidden", position: "relative" }}>
        <img
          src={tmpl.image}
          alt={tmpl.label}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(180deg,transparent 55%,rgba(15,15,15,0.42) 100%)",
            pointerEvents: "none",
          }}
        />
        {tmpl.concept && (
          <span
            style={{
              position: "absolute",
              top: 10,
              left: 10,
              padding: "3px 8px",
              borderRadius: 2,
              background: "rgba(255,255,255,0.88)",
              fontSize: 10,
              fontWeight: 600,
              color: "#1F3556",
              letterSpacing: "-0.01em",
            }}
          >
            {tmpl.concept}
          </span>
        )}
        {tmpl.heroKind === "video" && (
          <span
            style={{
              position: "absolute",
              bottom: 10,
              left: 10,
              padding: "3px 8px",
              borderRadius: 2,
              background: "rgba(15,23,42,0.72)",
              fontSize: 10,
              fontWeight: 600,
              color: "#F8FAFC",
              letterSpacing: "-0.01em",
            }}
          >
            ▶ 영상
          </span>
        )}
        {isSel && (
          <div
            style={{
              position: "absolute",
              top: 10,
              right: 10,
              width: 26,
              height: 26,
              borderRadius: "50%",
              background: tmpl.accent,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
            }}
          >
            <span style={{ color: "#fff", fontSize: 14, fontWeight: 700, lineHeight: 1 }}>
              ✓
            </span>
          </div>
        )}
      </div>
      <div style={{ padding: "16px 18px 18px" }}>
        <h3
          style={{
            margin: "0 0 5px",
            fontFamily: "'Noto Serif KR',serif",
            fontSize: 17,
            fontWeight: 700,
            letterSpacing: "-0.015em",
            color: "var(--eruso-navy-900,#1F3556)",
          }}
        >
          {tmpl.label}
        </h3>
        <p
          style={{
            margin: "0 0 12px",
            fontSize: 12,
            lineHeight: 1.55,
            color: "var(--eruso-ink-500,#6B7280)",
            fontFamily: "var(--eruso-font-sans,'Pretendard',sans-serif)",
          }}
        >
          {tmpl.description}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
          {tmpl.tags.map((tag) => (
            <span
              key={tag}
              style={{
                padding: "3px 9px",
                borderRadius: 2,
                background: "var(--eruso-cream-50,#FAF8F5)",
                border: "1px solid var(--eruso-ink-100,#E5E7EB)",
                fontSize: 11,
                color: "var(--eruso-ink-500,#6B7280)",
                fontFamily: "var(--eruso-font-sans,'Pretendard',sans-serif)",
              }}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function MemorialTemplatePicker({
  templateOptions,
  currentTemplate,
  onSelect,
  onApply,
}) {
  const [titleQ, setTitleQ] = useState("");
  const [contentQ, setContentQ] = useState("");
  const [keywordQ, setKeywordQ] = useState("");
  const [applied, setApplied] = useState({ title: "", content: "", keyword: "" });
  const [page, setPage] = useState(1);

  const filtered = useMemo(
    () => filterTemplates(templateOptions, applied),
    [templateOptions, applied]
  );
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / TEMPLATE_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * TEMPLATE_PAGE_SIZE;
    return filtered.slice(start, start + TEMPLATE_PAGE_SIZE);
  }, [filtered, safePage]);
  const pagerPages = visiblePages(safePage, totalPages);
  const selTpl = templateOptions.find((t) => t.id === currentTemplate);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const handleSearch = (e) => {
    e?.preventDefault?.();
    setApplied({
      title: titleQ.trim(),
      content: contentQ.trim(),
      keyword: keywordQ.trim(),
    });
    setPage(1);
  };

  const handleReset = () => {
    setTitleQ("");
    setContentQ("");
    setKeywordQ("");
  };

  return (
    <div className="memorial-template-tab">
      <AdminDashPeriodBar
        hidePeriod
        onSearch={handleSearch}
        extra={
          <>
            <label className="admin-period-search__kw admin-period-search__kw--wide">
              <span className="admin-period-search__kw-phrase">제목</span>
              <input
                value={titleQ}
                onChange={(e) => setTitleQ(e.target.value)}
                placeholder="양식 이름"
              />
            </label>
            <label className="admin-period-search__kw admin-period-search__kw--wide">
              <span className="admin-period-search__kw-phrase">내용</span>
              <input
                value={contentQ}
                onChange={(e) => setContentQ(e.target.value)}
                placeholder="설명 검색"
              />
            </label>
            <label className="admin-period-search__kw admin-period-search__kw--wide">
              <span className="admin-period-search__kw-phrase">단어</span>
              <input
                value={keywordQ}
                onChange={(e) => setKeywordQ(e.target.value)}
                placeholder="태그·컨셉·ID"
              />
            </label>
          </>
        }
        extraActions={
          <AdminButton type="button" variant="secondary" onClick={handleReset}>
            초기화
          </AdminButton>
        }
      />

      <p className="memorial-template-tab__count" role="status">
        총 {total.toLocaleString("ko-KR")}건
        {totalPages > 1 ? (
          <span className="memorial-template-tab__count-page">
            {" "}
            · {safePage}/{totalPages}페이지
          </span>
        ) : null}
      </p>

      <div className="memorial-template-tab__scroll">
        <div
          role="radiogroup"
          aria-label="추모관 템플릿"
          className="memorial-template-tab__grid"
        >
          {pageItems.length === 0 ? (
            <p className="memorial-template-tab__empty" role="status">
              검색 조건에 맞는 양식이 없습니다. 조건을 바꾸거나 초기화 후 다시 조회해 주세요.
            </p>
          ) : (
            pageItems.map((tmpl) => (
              <TemplateCard
                key={tmpl.id}
                tmpl={tmpl}
                isSel={currentTemplate === tmpl.id}
                onSelect={onSelect}
              />
            ))
          )}
        </div>

        {totalPages > 1 && (
          <nav className="memorial-template-tab__pager" aria-label="템플릿 목록 페이지">
            <button
              type="button"
              className="memorial-template-tab__page-btn"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              이전
            </button>
            {pagerPages.map((n, idx) => (
              <Fragment key={n}>
                {idx > 0 && n - pagerPages[idx - 1] > 1 ? (
                  <span className="memorial-template-tab__page-ellipsis" aria-hidden>
                    …
                  </span>
                ) : null}
                <button
                  type="button"
                  className={[
                    "memorial-template-tab__page-btn",
                    n === safePage ? "is-active" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  aria-current={n === safePage ? "page" : undefined}
                  onClick={() => setPage(n)}
                >
                  {n}
                </button>
              </Fragment>
            ))}
            <button
              type="button"
              className="memorial-template-tab__page-btn"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              다음
            </button>
          </nav>
        )}
      </div>

      <div className="memorial-template-tab__footer" role="region" aria-label="템플릿 적용">
        <div className="memorial-template-tab__footer-inner">
          <div className="memorial-template-tab__footer-meta">
            <span className="memorial-template-tab__footer-label">선택한 양식</span>
            <span className="memorial-template-tab__footer-value">
              {selTpl ? `${selTpl.label} — ${selTpl.description}` : "양식을 선택해주세요"}
            </span>
          </div>
          <button
            type="button"
            className="memorial-template-tab__apply-btn"
            onClick={onApply}
            disabled={!currentTemplate}
          >
            선택한 템플릿 적용
          </button>
        </div>
      </div>
    </div>
  );
}
