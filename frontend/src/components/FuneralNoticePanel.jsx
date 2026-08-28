import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calendar, CheckCircle, XCircle } from "@phosphor-icons/react";
import API from "../api";
import { getFuneralNotice, saveFuneralNotice } from "../api/funeralNotice";
import { buildBugoShareText } from "../utils/bugoShare";
import { auditKoreanDocument, KO_TYPO } from "../utils/koreanTypography";
import BugoQrBlock from "./BugoQrBlock";
import FuneralNoticeCard from "./FuneralNoticeCard";
import KoreanDocAudit from "./KoreanDocAudit";

const EMPTY = {
  deceased_name: "",
  birth_date: "",
  age_text: "",
  death_date: "",
  death_place: "",
  funeral_hall_name: "",
  funeral_hall_address: "",
  funeral_hall_phone: "",
  parlor_info: "",
  funeral_datetime: "",
  burial_info: "",
  chief_mourners: "",
  notice_message: "일일이 한분한분 연락드리지 못함에 널리 혜량해 주시길 바랍니다.",
  contact_name: "",
  contact_phone: "",
  is_published: false,
};

/** 향년(세는나이) = 별세연도 - 출생연도 + 1 */
export function calcHyangnyeon(birthDateStr, deathDateStr) {
  if (!birthDateStr || !deathDateStr) return "";
  const by = Number(String(birthDateStr).slice(0, 4));
  const dy = Number(String(deathDateStr).slice(0, 4));
  if (!by || !dy || dy < by) return "";
  const age = dy - by + 1;
  if (age < 1 || age > 150) return "";
  return `향년 ${age}세`;
}

function formatFuneralDatetime(dateStr, timeStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  let timePart = "";
  if (timeStr) {
    const [hh, mm] = timeStr.split(":").map(Number);
    if (!Number.isNaN(hh)) {
      const period = hh < 12 ? "오전" : "오후";
      let h12 = hh % 12;
      if (h12 === 0) h12 = 12;
      timePart = mm ? ` ${period} ${h12}시 ${String(mm).padStart(2, "0")}분` : ` ${period} ${h12}시`;
    }
  }
  return `${y}년 ${m}월 ${d}일${timePart}`;
}

/** 저장된 발인 문자열 → date/time 입력값 추정 */
function parseFuneralDatetime(text) {
  if (!text) return { date: "", time: "" };
  const iso = String(text).match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (iso) {
    return {
      date: `${iso[1]}-${iso[2]}-${iso[3]}`,
      time: iso[4] != null ? `${iso[4]}:${iso[5] || "00"}` : "",
    };
  }
  const kor = String(text).match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (!kor) return { date: "", time: "" };
  const date = `${kor[1]}-${String(kor[2]).padStart(2, "0")}-${String(kor[3]).padStart(2, "0")}`;
  let time = "";
  const ampm = String(text).match(/(오전|오후)\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/);
  if (ampm) {
    let h = Number(ampm[2]);
    const m = Number(ampm[3] || 0);
    if (ampm[1] === "오후" && h < 12) h += 12;
    if (ampm[1] === "오전" && h === 12) h = 0;
    time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  return { date, time };
}

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "8px 8px",
  borderRadius: 0,
  border: "none",
  borderBottom: "1px solid #e2e8f0",
  fontSize: 14,
  color: "#1F3556",
  background: "#ffffff",
  outline: "none",
  lineHeight: 1.35,
};

const labelStyle = {
  display: "block",
  fontSize: 12,
  fontWeight: 700,
  color: "#64748b",
  marginBottom: 3,
  letterSpacing: "0.02em",
  textAlign: "left",
  lineHeight: 1.3,
};

const sectionHeadStyle = {
  fontSize: 16,
  fontWeight: 800,
  color: "#1F3556",
  margin: "0 0 10px",
  padding: "0 0 8px",
  borderBottom: "2px solid rgba(31,53,86,0.18)",
  wordBreak: "keep-all",
  textAlign: "left",
  letterSpacing: "-0.02em",
  lineHeight: 1.25,
};

/** 소그룹 안 필드 그리드 — 줄간격 타이트 */
const fieldGridStyle = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: "8px 14px",
  alignItems: "start",
};

const helpCircleBtn = {
  boxSizing: "border-box",
  width: 32,
  height: 32,
  minWidth: 32,
  maxWidth: 32,
  minHeight: 32,
  maxHeight: 32,
  aspectRatio: "1 / 1",
  borderRadius: "50%",
  border: "1.5px solid rgba(31,53,86,0.22)",
  background: "#fff",
  color: "#1F3556",
  fontWeight: 800,
  fontSize: 15,
  lineHeight: 1,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "0 0 32px",
  padding: 0,
  overflow: "hidden",
  WebkitAppearance: "none",
  appearance: "none",
};

function Field({ label, children, full, required }) {
  return (
    <div style={full ? { gridColumn: "1 / -1" } : undefined}>
      <label style={labelStyle}>
        {label}
        {required ? (
          <>
            {" "}
            <span style={{ color: "#dc2626", fontWeight: 800 }} aria-label="필수">*</span>
          </>
        ) : null}
      </label>
      {children}
    </div>
  );
}

/** date/time — 휠 스크롤만 막고, 값은 자연스럽게 유지 */
function SoftPickerInput({ type = "time", value, onValueChange, style, ...rest }) {
  return (
    <input
      {...rest}
      type={type}
      value={value || ""}
      style={style}
      className="fn-soft-picker"
      onChange={(e) => onValueChange?.(e.target.value)}
      onWheel={(e) => {
        e.currentTarget.blur();
      }}
    />
  );
}

function daysInMonth(year, month) {
  if (!year || !month) return 31;
  return new Date(Number(year), Number(month), 0).getDate();
}

/** ISO YYYY-MM-DD → 표시용 YYYY.MM.DD */
function isoToDisplay(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso || "";
  return `${m[1]}.${m[2]}.${m[3]}`;
}

/** 자유 입력 → ISO (19500315 / 1950.03.15 / 1950-03-15 / 50.03.15) */
function parseLooseDate(raw) {
  const t = String(raw || "").trim();
  if (!t) return "";
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dotted = t.match(/^(\d{4})[./](\d{1,2})[./](\d{1,2})$/);
  if (dotted) {
    const y = dotted[1];
    const m = String(dotted[2]).padStart(2, "0");
    const d = String(dotted[3]).padStart(2, "0");
    if (Number(m) < 1 || Number(m) > 12) return "";
    const max = daysInMonth(y, m);
    if (Number(d) < 1 || Number(d) > max) return "";
    return `${y}-${m}-${d}`;
  }
  const digits = t.replace(/\D/g, "");
  if (digits.length === 8) {
    const y = digits.slice(0, 4);
    const m = digits.slice(4, 6);
    const d = digits.slice(6, 8);
    if (Number(m) < 1 || Number(m) > 12) return "";
    const max = daysInMonth(y, m);
    if (Number(d) < 1 || Number(d) > max) return "";
    return `${y}-${m}-${d}`;
  }
  if (digits.length === 6) {
    // YYMMDD → 19xx/20xx
    let yy = Number(digits.slice(0, 2));
    const m = digits.slice(2, 4);
    const d = digits.slice(4, 6);
    const y = String(yy >= 30 ? 1900 + yy : 2000 + yy);
    if (Number(m) < 1 || Number(m) > 12) return "";
    const max = daysInMonth(y, m);
    if (Number(d) < 1 || Number(d) > max) return "";
    return `${y}-${m}-${d}`;
  }
  return "";
}

/**
 * 빠른 날짜 입력
 * - 텍스트: 1950.03.15 / 19500315 바로 타이핑
 * - 달력 아이콘: 네이티브 date 한 번 탭
 */
function FastDateInput({ value, onValueChange, style, placeholder = "예: 1950.03.15" }) {
  const [text, setText] = useState(() => isoToDisplay(value));
  const calRef = useRef(null);

  useEffect(() => {
    setText(isoToDisplay(value));
  }, [value]);

  const commitText = (raw) => {
    const trimmed = String(raw || "").trim();
    if (!trimmed) {
      onValueChange?.("");
      setText("");
      return;
    }
    const iso = parseLooseDate(trimmed);
    if (iso) {
      onValueChange?.(iso);
      setText(isoToDisplay(iso));
    } else {
      // 잘못된 입력이면 이전 값으로 복구
      setText(isoToDisplay(value));
    }
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 40px", gap: 6, alignItems: "stretch" }}>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        style={style}
        onChange={(e) => {
          const v = e.target.value;
          setText(v);
          // 8자리 숫자 완성 시 즉시 반영
          const digits = v.replace(/\D/g, "");
          if (digits.length === 8) {
            const iso = parseLooseDate(digits);
            if (iso) {
              onValueChange?.(iso);
              setText(isoToDisplay(iso));
            }
          }
        }}
        onBlur={(e) => commitText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
      <div style={{ position: "relative", alignSelf: "stretch" }}>
        <button
          type="button"
          title="달력에서 선택"
          aria-label="달력에서 선택"
          onClick={() => {
            const el = calRef.current;
            if (!el) return;
            try {
              if (typeof el.showPicker === "function") el.showPicker();
              else el.click();
            } catch {
              el.click();
            }
          }}
          style={{
            boxSizing: "border-box",
            width: "100%",
            height: "100%",
            minHeight: 40,
            margin: 0,
            padding: 0,
            border: "none",
            borderBottom: "1px solid #e2e8f0",
            borderRadius: 0,
            background: "transparent",
            color: "#1F3556",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            WebkitAppearance: "none",
            appearance: "none",
          }}
        >
          <Calendar size={22} weight="regular" color="currentColor" aria-hidden />
        </button>
        <input
          ref={calRef}
          type="date"
          value={value || ""}
          onChange={(e) => {
            const iso = e.target.value || "";
            onValueChange?.(iso);
            setText(isoToDisplay(iso));
          }}
          tabIndex={-1}
          aria-hidden
          style={{
            position: "absolute",
            opacity: 0,
            width: 1,
            height: 1,
            pointerEvents: "none",
            left: 0,
            top: 0,
          }}
        />
      </div>
    </div>
  );
}

function FuneralHallPicker({ onSelect }) {
  const [q, setQ] = useState("");
  const [mode, setMode] = useState("name"); // name | address
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [items, setItems] = useState([]);
  const [searched, setSearched] = useState(false);

  const placeholder =
    mode === "name"
      ? "시설명 예: 서울대학교병원, ○○장례식장"
      : "주소 예: 강남구, 동작구 현충로";

  const search = async (e) => {
    e?.preventDefault?.();
    const keyword = q.trim();
    if (!keyword) {
      setError("검색어를 입력하세요.");
      return;
    }
    setLoading(true);
    setError("");
    setSearched(true);
    try {
      const res = await API.get("/funeral-facilities/search", {
        params: { q: keyword, page: 1, size: 12 },
      });
      setItems(res.data?.items || []);
    } catch (err) {
      setItems([]);
      setError(err.response?.data?.detail || err.message || "검색 실패");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      gridColumn: "1 / -1",
      padding: "12px 0",
      borderRadius: 0,
      background: "transparent",
      border: "none",
      borderTop: "1px solid rgba(44,62,80,0.08)",
    }}>
      <div style={{ fontSize: 13, fontWeight: 800, color: "#1F3556", marginBottom: 10, textAlign: "left" }}>
        장례식장 검색
      </div>
      <div style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 8,
        marginBottom: 10,
      }}>
        {[
          { id: "name", label: "명칭 검색" },
          { id: "address", label: "주소 검색" },
        ].map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            style={{
              height: 40,
              borderRadius: 0,
              border: mode === m.id ? "2px solid var(--eruso-gold-600,#C7A65B)" : "1px solid #e2e8f0",
              background: mode === m.id ? "rgba(199,166,91,0.12)" : "transparent",
              fontWeight: 700,
              fontSize: 13,
              color: "#1F3556",
              cursor: "pointer",
            }}
          >
            {m.label}
          </button>
        ))}
      </div>
      <form onSubmit={search} style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
        <input
          style={{ ...inputStyle, width: "100%" }}
          value={q}
          placeholder={placeholder}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="submit" disabled={loading} style={fullPrimaryBtn}>
          {loading ? "검색 중…" : "검색"}
        </button>
      </form>
      {error && <p style={{ margin: "10px 0 0", fontSize: 13, color: "#dc2626", textAlign: "center" }}>{error}</p>}
      {searched && !loading && !error && items.length === 0 && (
        <p style={{ margin: "10px 0 0", fontSize: 13, color: "#64748b", textAlign: "center" }}>검색 결과가 없습니다.</p>
      )}
      {items.length > 0 && (
        <ul
          className="fn-hall-results"
          style={{
            listStyle: "none",
            margin: "12px 0 0",
            padding: 0,
            maxHeight: 240,
            overflowY: "auto",
            overscrollBehavior: "contain",
            WebkitOverflowScrolling: "touch",
            scrollBehavior: "smooth",
            border: "none",
            borderTop: "1px solid rgba(44,62,80,0.1)",
            borderBottom: "1px solid rgba(44,62,80,0.1)",
            borderRadius: 0,
          }}
        >
          {items.map((item, idx) => (
            <li key={`${item.fcltNm}-${item.addr}-${idx}`}>
              <button
                type="button"
                onClick={() => {
                  onSelect({
                    funeral_hall_name: item.fcltNm || "",
                    funeral_hall_address: item.addr || [item.ctpv, item.sigungu].filter(Boolean).join(" "),
                    funeral_hall_phone: item.telno || "",
                  });
                  setItems([]);
                  setSearched(false);
                  setQ(item.fcltNm || "");
                }}
                style={{
                  width: "100%",
                  textAlign: "left",
                  padding: "12px 12px",
                  border: "none",
                  borderBottom: "1px solid #e2e8f0",
                  background: "transparent",
                  cursor: "pointer",
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 700, color: "#1F3556" }}>{item.fcltNm || "—"}</div>
                <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                  {item.addr || `${item.ctpv || ""} ${item.sigungu || ""}`.trim() || "주소 미상"}
                  {item.telno ? ` · ${item.telno}` : ""}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const emptyMourner = () => ({
  id: null,
  name: "",
  relation: "",
  bank_name: "",
  account_number: "",
  account_holder: "",
  sort_order: 0,
  _key: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
});

export default function FuneralNoticePanel({ roomId, roomTitle }) {
  const [form, setForm] = useState(EMPTY);
  const [mourners, setMourners] = useState([emptyMourner()]);
  const [shareMournerKey, setShareMournerKey] = useState("");
  const [funeralDate, setFuneralDate] = useState("");
  const [funeralTime, setFuneralTime] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const [hallHelpOpen, setHallHelpOpen] = useState(false);
  const [mournerHelpOpen, setMournerHelpOpen] = useState(false);

  const noticeUrl =
    typeof window !== "undefined" && roomId
      ? `${window.location.origin}/memorial/${roomId}/notice`
      : "";

  const selectedShareMourner = useMemo(() => {
    if (!shareMournerKey) return null;
    return mourners.find((m) => String(m.id || m._key) === String(shareMournerKey)) || null;
  }, [mourners, shareMournerKey]);

  const shareUrlWithMourner = useMemo(() => {
    if (!noticeUrl || !selectedShareMourner?.id) return noticeUrl;
    return `${noticeUrl}?mourner=${selectedShareMourner.id}`;
  }, [noticeUrl, selectedShareMourner]);

  const sharePreview = useMemo(
    () => buildBugoShareText({
      ...form,
      funeral_datetime: formatFuneralDatetime(funeralDate, funeralTime) || form.funeral_datetime,
    }, shareUrlWithMourner, { mourner: selectedShareMourner }),
    [form, funeralDate, funeralTime, shareUrlWithMourner, selectedShareMourner]
  );

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(sharePreview);
      setMessage("부고 문구(링크 포함)를 복사했습니다. 카톡·문자에 붙여넣기 하세요.");
    } catch {
      window.prompt("아래 부고 문구를 복사하세요", sharePreview);
    }
  };

  const load = useCallback(async () => {
    if (!roomId) return;
    setLoading(true);
    setMessage("");
    try {
      const res = await getFuneralNotice(roomId);
      const data = res.data || {};
      const next = {
        ...EMPTY,
        ...Object.fromEntries(
          Object.keys(EMPTY).map((k) => [k, data[k] ?? EMPTY[k]])
        ),
        is_published: !!data.is_published,
      };
      if (next.birth_date && next.death_date && !next.age_text) {
        next.age_text = calcHyangnyeon(next.birth_date, next.death_date);
      }
      setForm(next);
      const rows = Array.isArray(data.mourners) ? data.mourners : [];
      if (rows.length) {
        setMourners(rows.map((m, i) => ({
          id: m.id,
          name: m.name || "",
          relation: m.relation || "",
          bank_name: m.bank_name || "",
          account_number: m.account_number || "",
          account_holder: m.account_holder || "",
          sort_order: m.sort_order ?? i,
          _key: `m-${m.id}`,
        })));
      } else if (next.chief_mourners) {
        const lines = String(next.chief_mourners).split(/\n+/).map((s) => s.trim()).filter(Boolean);
        setMourners(lines.length
          ? lines.map((line, i) => {
              const parts = line.split(/\s+/);
              const name = parts.pop() || line;
              const relation = parts.join(" ");
              return { ...emptyMourner(), name, relation, sort_order: i };
            })
          : [emptyMourner()]);
      } else {
        setMourners([emptyMourner()]);
      }
      const parsed = parseFuneralDatetime(next.funeral_datetime);
      setFuneralDate(parsed.date);
      setFuneralTime(parsed.time);
    } catch (e) {
      setMessage(e.response?.data?.detail || e.message || "불러오기 실패");
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    load();
  }, [load]);

  const setField = (key, value) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "birth_date" || key === "death_date") {
        const age = calcHyangnyeon(
          key === "birth_date" ? value : next.birth_date,
          key === "death_date" ? value : next.death_date
        );
        if (age) next.age_text = age;
      }
      return next;
    });
  };

  const applyFuneralSchedule = (dateVal, timeVal) => {
    setFuneralDate(dateVal);
    setFuneralTime(timeVal);
    setForm((prev) => ({
      ...prev,
      funeral_datetime: formatFuneralDatetime(dateVal, timeVal),
    }));
  };

  const updateMourner = (key, patch) => {
    setMourners((prev) => prev.map((m) => (String(m.id || m._key) === String(key) ? { ...m, ...patch } : m)));
  };

  const addMourner = () => setMourners((prev) => [...prev, emptyMourner()]);

  const removeMourner = (key) => {
    setMourners((prev) => {
      const next = prev.filter((m) => String(m.id || m._key) !== String(key));
      return next.length ? next : [emptyMourner()];
    });
  };

  const handleSave = async (publishOverride) => {
    if (!roomId) {
      setMessage("추모관 정보가 없어 저장할 수 없습니다. 페이지를 새로고침해 주세요.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const msgAudit = auditKoreanDocument(form.notice_message || "", {
        requireEndMark: false,
        maxLen: KO_TYPO.memorialMaxChars,
      });
      const mournerPayload = mourners
        .filter((m) => (m.name || "").trim())
        .map((m, i) => {
          const rawId = m.id != null && m.id !== "" ? Number(m.id) : null;
          return {
            ...(Number.isFinite(rawId) && rawId > 0 ? { id: rawId } : {}),
            name: m.name.trim(),
            relation: (m.relation || "").trim() || null,
            bank_name: (m.bank_name || "").trim() || null,
            account_number: (m.account_number || "").trim() || null,
            account_holder: (m.account_holder || "").trim() || null,
            sort_order: i,
          };
        });
      const payload = {
        deceased_name: form.deceased_name || null,
        birth_date: form.birth_date || null,
        age_text:
          calcHyangnyeon(form.birth_date, form.death_date) || form.age_text || null,
        death_date: form.death_date || null,
        death_place: form.death_place || null,
        funeral_hall_name: form.funeral_hall_name || null,
        funeral_hall_address: form.funeral_hall_address || null,
        funeral_hall_phone: form.funeral_hall_phone || null,
        parlor_info: form.parlor_info || null,
        funeral_datetime: formatFuneralDatetime(funeralDate, funeralTime) || form.funeral_datetime || null,
        burial_info: form.burial_info || null,
        notice_message: form.notice_message || null,
        contact_name: form.contact_name || null,
        contact_phone: form.contact_phone || null,
        mourners: mournerPayload,
        chief_mourners: mournerPayload
          .map((m) => [m.relation, m.name].filter(Boolean).join(" "))
          .join("\n") || null,
        is_published:
          typeof publishOverride === "boolean" ? publishOverride : !!form.is_published,
      };
      const res = await saveFuneralNotice(roomId, payload);
      const data = res.data || {};
      setForm((prev) => ({
        ...prev,
        ...Object.fromEntries(
          Object.keys(EMPTY).map((k) => [k, data[k] ?? prev[k]])
        ),
        is_published: !!data.is_published,
      }));
      const rows = Array.isArray(data.mourners) ? data.mourners : [];
      if (rows.length) {
        setMourners(rows.map((m, i) => ({
          id: m.id,
          name: m.name || "",
          relation: m.relation || "",
          bank_name: m.bank_name || "",
          account_number: m.account_number || "",
          account_holder: m.account_holder || "",
          sort_order: m.sort_order ?? i,
          _key: `m-${m.id}`,
        })));
      } else if (mournerPayload.length === 0) {
        setMourners([emptyMourner()]);
      }
      const parsed = parseFuneralDatetime(data.funeral_datetime);
      if (parsed.date) setFuneralDate(parsed.date);
      if (parsed.time) setFuneralTime(parsed.time);
      setMessage(
        (data.is_published
          ? "저장 · 공개되었습니다. 상주별로 부고 문구를 복사해 전달하세요."
          : "저장되었습니다. (비공개 초안)") +
          (msgAudit.issues.some((i) => i.severity === "warn" || i.severity === "error")
            ? " · 안내 문구에 한글 줄바꿈/금칙 검수 항목이 있습니다. 위 검수 패널을 확인하세요."
            : "")
      );
    } catch (e) {
      const detail = e.response?.data?.detail;
      const status = e.response?.status;
      let detailText = "";
      if (typeof detail === "string") detailText = detail;
      else if (Array.isArray(detail)) {
        detailText = detail
          .map((d) => d?.msg || d?.message || JSON.stringify(d))
          .filter(Boolean)
          .join(" · ");
      } else if (detail?.message) detailText = detail.message;
      else detailText = e.message || "저장 실패";

      if (status === 401) {
        setMessage("로그인이 필요합니다. /login 또는 /admin-login 후 다시 저장해 주세요.");
      } else if (status === 403) {
        setMessage(detailText || "수정 권한이 없습니다.");
      } else {
        setMessage(detailText || "저장 실패");
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <section style={wrapStyle}>
        <div style={headerBandStyle}>
          <div style={{ maxWidth: 960, margin: "0 auto", color: "#64748b" }}>불러오는 중…</div>
        </div>
      </section>
    );
  }

  return (
    <section style={wrapStyle}>
      {/* 상단: 추모관 cream 톤 (부고장 탭 펼침 헤더) */}
      <div style={headerBandStyle}>
        <div style={{ maxWidth: 960, margin: "0 auto" }}>
          <p style={eyebrowStyle}>FUNERAL NOTICE</p>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: helpOpen ? 12 : 8 }}>
            <h2 style={{ ...titleStyle, margin: 0, flex: 1 }}>부고장</h2>
            <button
              type="button"
              aria-label="이용 안내"
              aria-expanded={helpOpen}
              onClick={() => setHelpOpen((v) => !v)}
              style={helpCircleBtn}
            >
              ?
            </button>
          </div>
          {helpOpen && (
            <div style={{
              margin: "0 0 8px",
              padding: "12px 0",
              borderRadius: 0,
              background: "transparent",
              border: "none",
              borderTop: "1px solid rgba(44,62,80,0.1)",
              borderBottom: "1px solid rgba(44,62,80,0.1)",
              fontSize: 13,
              color: "#64748b",
              lineHeight: 1.7,
              wordBreak: "keep-all",
              textAlign: "left",
            }}>
              {roomTitle ? `「${roomTitle}」` : "추모관"}의 장례 안내를 작성합니다.
              {" "}공개 후 부고 문구를 복사해 카톡·문자로 전달할 수 있습니다.
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                style={{
                  display: "block", marginTop: 8, border: "none", background: "transparent",
                  color: "#94a3b8", fontSize: 12, cursor: "pointer", padding: 0, textDecoration: "underline",
                }}
              >
                접기
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 하단: 본문·폼 흰색 */}
      <div style={bodyBandStyle}>
        <div style={{ maxWidth: 960, margin: "0 auto" }}>
        {/* 소메뉴 그룹 */}
        <div style={sectionsStackStyle}>
        {/* 게시 상태 */}
        <div style={cardStyle}>
          <div style={sectionHeadStyle}>게시 상태</div>
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}>
            <div style={{ fontSize: 14, color: form.is_published ? "#15803d" : "#64748b", fontWeight: 600 }}>
              {form.is_published ? "공개 중" : "비공개 초안"}
            </div>
            <label style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              cursor: "pointer",
              fontSize: 14,
              fontWeight: 700,
              color: "#1F3556",
              flexShrink: 0,
            }}>
              <input
                type="checkbox"
                checked={!!form.is_published}
                onChange={(e) => setField("is_published", e.target.checked)}
                style={{ width: 18, height: 18, margin: 0 }}
              />
              공개하기
            </label>
          </div>
          {form.is_published && noticeUrl && (
            <div style={{
              marginTop: 16,
              paddingTop: 16,
              borderTop: "1px solid rgba(44,62,80,0.08)",
            }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 8, textAlign: "left" }}>
                전달용 부고 문구
              </div>
              <select
                value={shareMournerKey}
                onChange={(e) => setShareMournerKey(e.target.value)}
                style={{ ...inputStyle, marginBottom: 10, cursor: "pointer" }}
              >
                <option value="">공통 부고 (계좌 미포함)</option>
                {mourners.filter((m) => (m.name || "").trim()).map((m) => (
                  <option key={m.id || m._key} value={String(m.id || m._key)}>
                    {[m.relation, m.name].filter(Boolean).join(" ")}
                    {m.bank_name ? ` · ${m.bank_name}` : ""}
                    {!m.id ? " (저장 후 개별 링크 생성)" : ""}
                  </option>
                ))}
              </select>
              <pre style={{
                margin: "0 0 12px",
                padding: "12px 0",
                background: "transparent",
                borderRadius: 0,
                border: "none",
                borderTop: "1px solid rgba(44,62,80,0.08)",
                borderBottom: "1px solid rgba(44,62,80,0.08)",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontSize: 13,
                lineHeight: 1.65,
                color: "#334155",
                fontFamily: "inherit",
                textAlign: "left",
              }}>{sharePreview}</pre>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
                <button type="button" onClick={copyShareUrl} style={fullPrimaryBtn}>부고 문구 복사</button>
                <a
                  href={shareUrlWithMourner || noticeUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{ ...fullSecondaryBtn, textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  부고장 미리보기
                </a>
              </div>
              <div style={{ marginTop: 12, display: "flex", justifyContent: "center" }}>
                <BugoQrBlock
                  url={shareUrlWithMourner || noticeUrl}
                  compact
                  size={148}
                  downloadName={`bugo-room-${roomId}-qr.png`}
                  onToast={(msg) => setMessage(msg)}
                />
              </div>
            </div>
          )}
        </div>

        {/* 고인 정보 */}
        <div style={cardStyle}>
          <style>{`
            @media (max-width: 640px) {
              .fn-grid { grid-template-columns: 1fr !important; }
            }
            .fn-soft-picker {
              touch-action: manipulation;
            }
            .fn-soft-picker:focus {
              outline: 2px solid rgba(199,166,91,0.45);
              outline-offset: 1px;
            }
            .fn-hall-results {
              scrollbar-width: thin;
              scrollbar-color: #cbd5e1 transparent;
            }
            .fn-hall-results::-webkit-scrollbar { width: 6px; }
            .fn-hall-results::-webkit-scrollbar-thumb {
              background: #cbd5e1;
              border-radius: 2px;
            }
          `}</style>
          <div style={sectionHeadStyle}>고인 정보</div>
          <div className="fn-grid" style={fieldGridStyle}>
            <Field label="고인 성함" required>
              <input style={inputStyle} value={form.deceased_name || ""} placeholder="홍길동" onChange={(e) => setField("deceased_name", e.target.value)} />
            </Field>
            <Field label="향년 (자동)">
              <input
                style={{ ...inputStyle, color: "#15803d", fontWeight: 700 }}
                value={form.age_text || ""}
                readOnly
                placeholder="생년월일·별세일 입력 시 자동"
              />
            </Field>
            <Field label="생년월일">
              <FastDateInput
                value={form.birth_date || ""}
                onValueChange={(v) => setField("birth_date", v)}
                style={inputStyle}
                placeholder="예: 1950.03.15"
              />
            </Field>
            <Field label="별세일">
              <FastDateInput
                value={form.death_date || ""}
                onValueChange={(v) => setField("death_date", v)}
                style={inputStyle}
                placeholder="예: 2026.02.06"
              />
            </Field>
            <Field label="별세 장소" full>
              <input style={inputStyle} value={form.death_place || ""} placeholder="병원명 등" onChange={(e) => setField("death_place", e.target.value)} />
            </Field>
          </div>
        </div>

        {/* 장례식장 */}
        <div style={cardStyle}>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: hallHelpOpen ? 8 : 10,
            paddingBottom: 8,
            borderBottom: "2px solid rgba(31,53,86,0.18)",
          }}>
            <div style={{ flex: 1, fontSize: 16, fontWeight: 800, color: "#1F3556", textAlign: "left", letterSpacing: "-0.02em", lineHeight: 1.25 }}>장례식장</div>
            <button
              type="button"
              aria-label="장례식장 안내"
              aria-expanded={hallHelpOpen}
              onClick={() => setHallHelpOpen((v) => !v)}
              style={{ ...helpCircleBtn, width: 28, height: 28, minWidth: 28, maxWidth: 28, minHeight: 28, maxHeight: 28, flex: "0 0 28px", fontSize: 13 }}
            >
              ?
            </button>
          </div>
          {hallHelpOpen && (
            <div style={{
              margin: "0 0 14px",
              padding: "10px 12px",
              borderRadius: 0,
              background: "transparent",
              border: "none",
              borderTop: "1px solid rgba(44,62,80,0.1)",
              borderBottom: "1px solid rgba(44,62,80,0.1)",
              fontSize: 12,
              color: "#64748b",
              lineHeight: 1.6,
              textAlign: "left",
            }}>
              검색으로 선택하면 명칭·주소·전화가 자동 등록됩니다. (보건복지부 장례식장 현황)
              <button
                type="button"
                onClick={() => setHallHelpOpen(false)}
                style={{
                  display: "block", marginTop: 6, border: "none", background: "transparent",
                  color: "#94a3b8", fontSize: 12, cursor: "pointer", padding: 0, textDecoration: "underline",
                }}
              >
                접기
              </button>
            </div>
          )}
          <div className="fn-grid" style={fieldGridStyle}>
            <FuneralHallPicker
              onSelect={(hall) => {
                setForm((prev) => ({ ...prev, ...hall }));
                setMessage("장례식장 정보가 입력되었습니다.");
              }}
            />
            <Field label="장례식장 명칭">
              <input
                style={inputStyle}
                value={form.funeral_hall_name || ""}
                placeholder="검색으로 선택하거나 직접 입력"
                onChange={(e) => setField("funeral_hall_name", e.target.value)}
              />
            </Field>
            <Field label="빈소">
              <input style={inputStyle} value={form.parlor_info || ""} placeholder="특 1호실" onChange={(e) => setField("parlor_info", e.target.value)} />
            </Field>
            <Field label="주소" full>
              <input
                style={inputStyle}
                value={form.funeral_hall_address || ""}
                placeholder="검색 선택 시 자동"
                onChange={(e) => setField("funeral_hall_address", e.target.value)}
              />
            </Field>
            <Field label="전화">
              <input
                style={inputStyle}
                value={form.funeral_hall_phone || ""}
                placeholder="검색 선택 시 자동"
                onChange={(e) => setField("funeral_hall_phone", e.target.value)}
              />
            </Field>
          </div>
        </div>

        {/* 일정 */}
        <div style={cardStyle}>
          <div style={sectionHeadStyle}>발인 · 장지</div>
          <div className="fn-grid" style={fieldGridStyle}>
            <Field label="발인 날짜">
              <FastDateInput
                value={funeralDate}
                onValueChange={(v) => applyFuneralSchedule(v, funeralTime)}
                style={inputStyle}
                placeholder="예: 2026.02.07"
              />
            </Field>
            <Field label="발인 시각">
              <SoftPickerInput
                type="time"
                style={inputStyle}
                value={funeralTime}
                onValueChange={(v) => applyFuneralSchedule(funeralDate, v)}
              />
            </Field>
            <Field label="발인 표시 문구" full>
              <input
                style={inputStyle}
                value={form.funeral_datetime || ""}
                readOnly
                placeholder="날짜·시각 선택 시 자동 생성"
              />
            </Field>
            <Field label="장지" full>
              <input style={inputStyle} value={form.burial_info || ""} placeholder="화장 / 묘지 안내" onChange={(e) => setField("burial_info", e.target.value)} />
            </Field>
            <Field label="연락 담당">
              <input style={inputStyle} value={form.contact_name || ""} placeholder="상주 성함" onChange={(e) => setField("contact_name", e.target.value)} />
            </Field>
            <Field label="연락처">
              <input style={inputStyle} value={form.contact_phone || ""} placeholder="010-0000-0000" onChange={(e) => setField("contact_phone", e.target.value)} />
            </Field>
          </div>
        </div>

        {/* 상주 */}
        <div style={cardStyle}>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: mournerHelpOpen ? 8 : 10,
            paddingBottom: 8,
            borderBottom: "2px solid rgba(31,53,86,0.18)",
          }}>
            <div style={{ flex: 1, fontSize: 16, fontWeight: 800, color: "#1F3556", textAlign: "left", letterSpacing: "-0.02em", lineHeight: 1.25 }}>상주 · 계좌</div>
            <button
              type="button"
              aria-label="상주 안내"
              aria-expanded={mournerHelpOpen}
              onClick={() => setMournerHelpOpen((v) => !v)}
              style={{ ...helpCircleBtn, width: 28, height: 28, minWidth: 28, maxWidth: 28, minHeight: 28, maxHeight: 28, flex: "0 0 28px", fontSize: 13 }}
            >
              ?
            </button>
          </div>
          {mournerHelpOpen && (
            <div style={{
              margin: "0 0 14px",
              padding: "10px 12px",
              borderRadius: 0,
              background: "transparent",
              border: "none",
              borderTop: "1px solid rgba(44,62,80,0.1)",
              borderBottom: "1px solid rgba(44,62,80,0.1)",
              fontSize: 12,
              color: "#64748b",
              lineHeight: 1.6,
              textAlign: "left",
            }}>
              상주마다 은행계좌를 등록하면, 해당 상주용 부고 링크/문구에만 그 계좌가 표시됩니다.
              <button
                type="button"
                onClick={() => setMournerHelpOpen(false)}
                style={{
                  display: "block", marginTop: 6, border: "none", background: "transparent",
                  color: "#94a3b8", fontSize: 12, cursor: "pointer", padding: 0, textDecoration: "underline",
                }}
              >
                접기
              </button>
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {mourners.map((m, idx) => {
              const key = m.id || m._key;
              return (
                <div key={key} style={{
                  border: "none",
                  borderBottom: "1px solid rgba(44,62,80,0.1)",
                  borderRadius: 0,
                  padding: "8px 0",
                  background: "transparent",
                }}>
                  <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 6,
                  }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: "#1F3556" }}>상주 {idx + 1}</div>
                    <button
                      type="button"
                      onClick={() => removeMourner(key)}
                      style={{
                        border: "1px solid #fecaca",
                        background: "#fff",
                        color: "#dc2626",
                        cursor: "pointer",
                        fontSize: 12,
                        fontWeight: 700,
                        borderRadius: 0,
                        height: 32,
                        padding: "0 12px",
                      }}
                    >
                      삭제
                    </button>
                  </div>
                  <div className="fn-grid" style={fieldGridStyle}>
                    <Field label="호칭/관계">
                      <input style={inputStyle} value={m.relation} placeholder="장남"
                        onChange={(e) => updateMourner(key, { relation: e.target.value })} />
                    </Field>
                    <Field label="성함" required>
                      <input style={inputStyle} value={m.name} placeholder="홍길동"
                        onChange={(e) => updateMourner(key, { name: e.target.value })} />
                    </Field>
                    <Field label="은행">
                      <input style={inputStyle} value={m.bank_name} placeholder="국민은행"
                        onChange={(e) => updateMourner(key, { bank_name: e.target.value })} />
                    </Field>
                    <Field label="예금주">
                      <input style={inputStyle} value={m.account_holder} placeholder="홍길동"
                        onChange={(e) => updateMourner(key, { account_holder: e.target.value })} />
                    </Field>
                    <Field label="계좌번호" full>
                      <input style={inputStyle} value={m.account_number} placeholder="000-0000-0000"
                        onChange={(e) => updateMourner(key, { account_number: e.target.value })} />
                    </Field>
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ display: "flex", justifyContent: "center", marginTop: 14 }}>
            <button type="button" onClick={addMourner} style={fullSecondaryBtn}>
              + 상주 추가
            </button>
          </div>
        </div>

        {/* 안내 문구 */}
        <div style={cardStyle}>
          <div style={sectionHeadStyle}>안내 문구</div>
          <label style={labelStyle}>부고 본문</label>
          <textarea
            className="ko-doc-input"
            style={{ ...inputStyle, minHeight: 88, resize: "vertical", fontFamily: "inherit", textAlign: "left" }}
            value={form.notice_message || ""}
            placeholder="일일이 한분한분 연락드리지 못함에 널리 혜량해 주시길 바랍니다."
            onChange={(e) => setField("notice_message", e.target.value)}
          />
          <KoreanDocAudit
            text={form.notice_message || ""}
            maxLen={KO_TYPO.memorialMaxChars}
            onApplyNormalized={(next) => setField("notice_message", next)}
          />
        </div>

        {form.deceased_name && (
          <div style={cardStyle}>
            <div style={sectionHeadStyle}>부고 미리보기</div>
            <FuneralNoticeCard
              notice={{
                ...form,
                funeral_datetime: formatFuneralDatetime(funeralDate, funeralTime) || form.funeral_datetime,
                notice_message:
                  form.notice_message ||
                  "일일이 한분한분 연락드리지 못함에 널리 혜량해 주시길 바랍니다.",
              }}
              noticeUrl={form.is_published ? noticeUrl : ""}
              compact
            />
          </div>
        )}
        </div>

        <div style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          marginTop: 56,
          alignItems: "center",
        }}>
          <button type="button" disabled={saving} onClick={() => handleSave()} style={fullPrimaryBtn}>
            {saving ? "저장 중…" : "저장"}
          </button>
          {!form.is_published && (
            <button type="button" disabled={saving} onClick={() => handleSave(true)} style={fullGoldBtn}>
              저장 후 공개
            </button>
          )}
          {form.is_published && (
            <button type="button" disabled={saving} onClick={() => handleSave(false)} style={fullSecondaryBtn}>
              비공개로 전환
            </button>
          )}
        </div>

        {message && (() => {
          const isErr = /실패|필요|오류/.test(message);
          const isOk = !isErr && /복사|저장|공개|입력|완료/.test(message);
          const tone = isErr ? "#dc2626" : isOk ? "#15803d" : "#475569";
          return (
            <p style={{
              marginTop: 14,
              fontSize: 13,
              padding: "12px 8px",
              borderRadius: 0,
              background: "transparent",
              borderTop: "1px solid rgba(44,62,80,0.08)",
              color: tone,
              textAlign: "center",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              wordBreak: "keep-all",
            }}>
              {isErr ? (
                <XCircle size={18} weight="fill" color={tone} aria-hidden />
              ) : isOk ? (
                <CheckCircle size={18} weight="fill" color={tone} aria-hidden />
              ) : null}
              <span>{message}</span>
            </p>
          );
        })()}
        </div>
      </div>
    </section>
  );
}

const wrapStyle = {
  width: "100%",
  padding: 0,
  background: "var(--eruso-cream-50,#FAF8F5)",
  minHeight: "calc(100vh - 108px)",
  boxSizing: "border-box",
  overscrollBehavior: "auto",
  WebkitOverflowScrolling: "touch",
};

/** 상단 헤더 밴드 — cream (부고장 탭 펼침 영역) */
const headerBandStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "28px 32px 20px",
  background: "var(--eruso-cream-50,#FAF8F5)",
};

/** 하단 본문 밴드 — 흰색 */
const bodyBandStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "28px 32px 72px",
  background: "#ffffff",
  borderTop: "1px solid rgba(31,53,86,0.08)",
  flex: 1,
};

const eyebrowStyle = {
  fontSize: 11,
  fontWeight: 500,
  letterSpacing: "0.18em",
  textTransform: "uppercase",
  color: "var(--eruso-gold-600,#C7A65B)",
  marginBottom: 8,
};

const titleStyle = {
  margin: "0 0 10px",
  fontSize: 26,
  fontWeight: 800,
  color: "var(--eruso-navy-900,#1F3556)",
  lineHeight: 1.3,
  textAlign: "left",
};

/** 소메뉴(구역) 묶음 — 그룹 간은 넓게, 안쪽은 타이트 */
const sectionsStackStyle = {
  display: "flex",
  flexDirection: "column",
  gap: 56,
  marginTop: 12,
};

const cardStyle = {
  background: "transparent",
  border: "none",
  borderRadius: 0,
  padding: "0 4px",
  marginBottom: 0,
};

const primaryBtn = {
  padding: "11px 20px",
  borderRadius: 0,
  border: "none",
  cursor: "pointer",
  background: "var(--eruso-navy-900,#1F3556)",
  color: "#fff",
  fontSize: 14,
  fontWeight: 700,
};

const goldBtn = {
  ...primaryBtn,
  background: "var(--eruso-gold-600,#C7A65B)",
  color: "#1F3556",
};

const secondaryBtn = {
  padding: "11px 20px",
  borderRadius: 0,
  cursor: "pointer",
  border: "1.5px solid #e2e8f0",
  background: "transparent",
  color: "#1F3556",
  fontSize: 14,
  fontWeight: 700,
};

const fullPrimaryBtn = {
  ...primaryBtn,
  width: "100%",
  maxWidth: 320,
  height: 44,
  borderRadius: 0,
  padding: 0,
};

const fullGoldBtn = {
  ...goldBtn,
  width: "100%",
  maxWidth: 320,
  height: 44,
  borderRadius: 0,
  padding: 0,
};

const fullSecondaryBtn = {
  ...secondaryBtn,
  width: "100%",
  maxWidth: 320,
  height: 44,
  borderRadius: 0,
  padding: 0,
  boxSizing: "border-box",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
