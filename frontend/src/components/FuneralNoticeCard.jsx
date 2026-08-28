import {
  formatDeceasedHonorific,
  formatDeceasedTitleHonorific,
  formatFuneralDateLine,
  formatParlorLine,
  formatMournerAccountLine,
  breakKoreanMemorialLines,
  DEFAULT_BUGO_CLOSING,
  buildBugoShareText,
} from "../utils/bugoShare";
import { KO_TYPO } from "../utils/koreanTypography";
import BugoQrBlock from "./BugoQrBlock";

const T = {
  paper: "#FFFaf5",
  navy: "#2C241C",
  ink: "#3A3228",
  muted: "#6B5E50",
  line: "rgba(120,90,50,0.18)",
  gold: "#A8843A",
};

function Line({ label, value }) {
  if (!value) return null;
  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: "52px 1fr",
      gap: 10,
      padding: "10px 0",
      borderBottom: `1px solid ${T.line}`,
      fontSize: 15,
      lineHeight: 1.65,
      letterSpacing: KO_TYPO.bodyLetterSpacing,
      wordBreak: "keep-all",
    }}>
      <div style={{ fontWeight: 700, color: T.gold }}>{label}</div>
      <div style={{ color: T.ink, whiteSpace: "pre-line" }}>{value}</div>
    </div>
  );
}

/**
 * 부고장 본문 — 카톡/문자로 보내는 전통 부고 형식
 */
export default function FuneralNoticeCard({
  notice,
  compact = false,
  noticeUrl = "",
  showShareBox = false,
  selectedMourner = null,
}) {
  if (!notice) return null;

  const mourner = selectedMourner || notice.selected_mourner || null;
  const honorific = formatDeceasedHonorific(notice.deceased_name);
  const titleHonorific = formatDeceasedTitleHonorific(notice.deceased_name);
  const parlor = formatParlorLine(notice);
  const funeral = formatFuneralDateLine(notice);
  const closing = notice.notice_message?.trim() || DEFAULT_BUGO_CLOSING;
  const closingLines = breakKoreanMemorialLines(closing, { maxLen: 14 });
  const shareText = buildBugoShareText(notice, noticeUrl, { mourner });
  const accountLine = formatMournerAccountLine(mourner);
  const mournerNames = (notice.mourners || [])
    .map((m) => [m.relation, m.name].filter(Boolean).join(" "))
    .filter(Boolean)
    .join("\n");

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      alert("부고 문구가 복사되었습니다. 카카오톡·문자로 붙여넣기 하세요.");
    } catch {
      window.prompt("아래 문구를 복사하세요", shareText);
    }
  };

  return (
    <div
      className="ko-doc"
      style={{
      maxWidth: compact ? "100%" : "min(720px, 100%)",
      margin: "0 auto",
      background: "transparent",
      borderRadius: 0,
      padding: compact ? "8px 0 16px" : "12px 0 24px",
      boxShadow: "none",
      border: "none",
      fontFamily: "'Noto Serif KR','Batang','Apple Myungjo',serif",
      letterSpacing: KO_TYPO.bodyLetterSpacing,
      lineHeight: KO_TYPO.bodyLineHeight,
      wordBreak: "keep-all",
    }}>
      <p
        className="ko-doc-body"
        style={{
        margin: "0 0 22px",
        textAlign: "center",
        fontSize: compact ? 15 : 16,
        lineHeight: 1.75,
        color: T.ink,
        letterSpacing: KO_TYPO.bodyLetterSpacing,
        wordBreak: "keep-all",
      }}>
        <strong style={{ fontWeight: 800 }}>{honorific}</strong>께서<br />
        별세하심에<br />
        아래와 같이<br />
        부고를 보내드립니다.
      </p>

      <div
        className="ko-doc-title"
        style={{
        textAlign: "center",
        margin: "0 0 8px",
        fontSize: compact ? 15 : 16,
        fontWeight: 800,
        color: T.navy,
        letterSpacing: KO_TYPO.titleLetterSpacing,
        lineHeight: KO_TYPO.titleLineHeight,
        wordBreak: "keep-all",
      }}>
        ■ {titleHonorific} 부고 ■
      </div>
      {(notice.age_text || notice.death_date) && (
        <p style={{
          textAlign: "center",
          margin: "0 0 20px",
          fontSize: 13,
          color: T.muted,
          fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
        }}>
          {[notice.death_date, notice.age_text].filter(Boolean).join(" · ")}
          {notice.death_place ? ` · ${notice.death_place}` : ""}
        </p>
      )}

      {noticeUrl && (
        <p style={{
          textAlign: "center",
          margin: "0 0 22px",
          fontSize: 13,
          wordBreak: "break-all",
          fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
        }}>
          <a href={noticeUrl} style={{ color: T.gold, fontWeight: 600 }}>
            {noticeUrl}
          </a>
        </p>
      )}

      <p
        className="ko-doc-body"
        style={{
        margin: "0 0 28px",
        textAlign: "center",
        fontSize: 14,
        lineHeight: 1.75,
        color: T.muted,
        letterSpacing: KO_TYPO.bodyLetterSpacing,
        wordBreak: "keep-all",
      }}>
        {closingLines.map((line, i) => (
          <span key={`${i}-${line}`}>
            {i > 0 ? <br /> : null}
            {line}
          </span>
        ))}
      </p>

      <div style={{
        borderTop: `1px solid ${T.line}`,
        paddingTop: 8,
        fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
      }}>
        <Line label="빈소" value={parlor} />
        <Line label="발인" value={funeral} />
        <Line label="장지" value={notice.burial_info} />
        <Line label="주소" value={notice.funeral_hall_address} />
        <Line label="전화" value={notice.funeral_hall_phone} />
        <Line label="상주" value={mournerNames || notice.chief_mourners} />
        {accountLine && (
          <Line
            label="계좌"
            value={accountLine.includes("계좌:")
              ? accountLine.split("계좌:").slice(1).join("계좌:").trim()
              : accountLine}
          />
        )}
        <Line
          label="연락"
          value={[notice.contact_name, notice.contact_phone].filter(Boolean).join(" · ")}
        />
      </div>

      {noticeUrl ? (
        <BugoQrBlock
          url={noticeUrl}
          compact={compact}
          size={compact ? 140 : 168}
          downloadName={`bugo-${String(notice.deceased_name || "notice").replace(/\s+/g, "")}-qr.png`}
        />
      ) : null}

      {showShareBox && (
        <div style={{
          marginTop: 24,
          padding: "14px 0",
          background: "transparent",
          borderRadius: 0,
          border: "none",
          borderTop: `1px solid ${T.line}`,
          fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
        }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: T.gold, marginBottom: 8 }}>
            전달용 문구
          </div>
          <pre style={{
            margin: "0 0 12px",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            fontSize: 13,
            lineHeight: 1.65,
            color: T.ink,
            fontFamily: "inherit",
          }}>{shareText}</pre>
          <button
            type="button"
            onClick={copyText}
            style={{
              padding: "10px 16px",
              borderRadius: 0,
              border: "none",
              background: T.navy,
              color: "#fff",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            부고 문구 복사
          </button>
        </div>
      )}
    </div>
  );
}
