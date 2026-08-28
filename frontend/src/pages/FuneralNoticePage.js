import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { getFuneralNoticePublic } from "../api/funeralNotice";
import {
  buildBugoShareText,
  buildKakaoFeedTitle,
  formatDeceasedHonorific,
  formatFuneralDateLine,
  formatParlorLine,
} from "../utils/bugoShare";
import {
  copyToClipboard,
  sendCondolenceViaKakao,
  shareFuneralNoticeToKakao,
} from "../utils/kakaoShare";
import BugoQrBlock from "../components/BugoQrBlock";
import { buildQrFile, downloadQrImage } from "../utils/qrCode";

const T = {
  bg: "#F4F0E8",
  paper: "#FFFcf7",
  navy: "#1F3556",
  ink: "#2C241C",
  muted: "#6B5E50",
  line: "rgba(120,90,50,0.16)",
  gold: "#A8843A",
  soft: "#F7F1E6",
};

function groupMourners(mourners) {
  const map = new Map();
  (mourners || []).forEach((m) => {
    const rel = (m.relation || "상주").trim() || "상주";
    if (!map.has(rel)) map.set(rel, []);
    map.get(rel).push(m);
  });
  return [...map.entries()];
}

const COL_W = 480; // 본문·하단 메뉴 공통 폭

/**
 * 공개 부고장 — 부고보내기(카톡+복사) / 부의금(카톡송금 우회)
 */
export default function FuneralNoticePage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const mournerId = searchParams.get("mourner") || searchParams.get("mournerId") || "";
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [focusMournerId, setFocusMournerId] = useState(mournerId || "");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const moneyRef = useRef(null);

  const noticeUrl = useMemo(() => {
    if (typeof window === "undefined" || !id) return "";
    return `${window.location.origin}/memorial/${id}/notice`;
  }, [id]);

  const qrNoticeUrl = useMemo(() => {
    if (!noticeUrl) return "";
    if (focusMournerId) return `${noticeUrl}?mourner=${focusMournerId}`;
    return noticeUrl;
  }, [noticeUrl, focusMournerId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const res = await getFuneralNoticePublic(id);
        if (!cancelled) {
          setNotice(res.data);
          if (mournerId) setFocusMournerId(String(mournerId));
        }
      } catch (e) {
        if (!cancelled) {
          setNotice(null);
          setError(
            e.response?.status === 404
              ? "공개된 부고장이 없습니다."
              : e.response?.data?.detail || "부고장을 불러오지 못했습니다."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, mournerId]);

  // #condolence-money 해시로 진입 시 스크롤
  useEffect(() => {
    if (!notice) return;
    if (window.location.hash === "#condolence-money") {
      window.setTimeout(() => {
        moneyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 200);
    }
  }, [notice]);

  const showToast = (text) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 2800);
  };

  const honorific = formatDeceasedHonorific(notice?.deceased_name);
  const parlor = formatParlorLine(notice);
  const funeral = formatFuneralDateLine(notice);
  const mourners = notice?.mourners || [];
  const grouped = groupMourners(mourners);
  const withAccount = mourners.filter((m) => m.bank_name || m.account_number);
  const shareText = notice ? buildBugoShareText(notice, noticeUrl) : "";

  /** 부고보내기: 문구 복사 + 카톡 피드 공유 (참고 앱 양식) */
  const handleShare = async () => {
    if (!shareText || busy) return;
    setBusy(true);
    try {
      const copied = await copyToClipboard(shareText);
      const result = await shareFuneralNoticeToKakao({
        honorific,
        noticeUrl,
        funeralHallName: notice?.funeral_hall_name,
        feedTitle: buildKakaoFeedTitle(notice),
        description: "여기를 눌러 링크를 확인하세요.",
        imageUrl: `${window.location.origin}/assets/bugo-kakao-share.jpg`,
      });
      if (result.ok && result.via === "kakao") {
        showToast(copied ? "부고 복사 · 카톡 공유창 열림" : "카톡 부고 공유창 열림");
      } else if (result.ok && result.via === "webshare") {
        showToast(copied ? "부고 복사 · 공유 완료" : "공유 완료");
      } else if (copied) {
        showToast("부고 문구를 복사했습니다 (카톡 키가 없으면 붙여넣기로 전달)");
      } else {
        showToast("공유에 실패했습니다. 잠시 후 다시 시도해 주세요.");
      }
    } finally {
      setBusy(false);
    }
  };

  /** QR 공유 — 이미지 파일 공유 또는 저장 */
  const handleQrShare = async () => {
    if (!qrNoticeUrl || busy) return;
    setBusy(true);
    try {
      const file = await buildQrFile(qrNoticeUrl, "bugo-qr.png", 400);
      if (file && navigator.share && typeof navigator.canShare === "function") {
        try {
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: "부고 QR",
              text: `${honorific} 부고장`,
              files: [file],
            });
            showToast("QR 공유창을 열었습니다");
            return;
          }
        } catch (e) {
          if (e?.name === "AbortError") return;
        }
      }
      if (navigator.share) {
        try {
          await navigator.share({
            title: "부고",
            text: shareText || honorific,
            url: qrNoticeUrl,
          });
          showToast("공유창을 열었습니다");
          return;
        } catch (e) {
          if (e?.name === "AbortError") return;
        }
      }
      const ok = await downloadQrImage(qrNoticeUrl, "bugo-qr.png", 400);
      showToast(ok ? "QR 이미지를 저장했습니다" : "아래에서 QR을 확인하세요");
      document.getElementById("bugo-qr")?.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (e) {
      if (e?.name !== "AbortError") {
        document.getElementById("bugo-qr")?.scrollIntoView({ behavior: "smooth", block: "center" });
        showToast("아래에서 QR을 확인하세요");
      }
    } finally {
      setBusy(false);
    }
  };

  /** 상주 계좌 → 카톡 송금 우회 (복사 + 카톡 공유) */
  const handleKakaoRemit = async (m) => {
    if (busy) return;
    setBusy(true);
    setFocusMournerId(String(m.id));
    setPickerOpen(false);
    try {
      const result = await sendCondolenceViaKakao({
        mourner: m,
        noticeUrl: `${noticeUrl}#condolence-money`,
        deceasedName: honorific,
      });
      if (result.error === "NO_ACCOUNT") {
        showToast("등록된 계좌가 없습니다");
        return;
      }
      if (result.via === "kakao") {
        showToast(`${result.label} 계좌 복사 · 카톡 송금 안내 열림`);
      } else if (result.via === "webshare") {
        showToast(`${result.label} 계좌 복사 · 공유 완료`);
      } else if (result.copied) {
        showToast(`${result.label} 계좌를 복사했습니다. 카톡 송금에 붙여넣기 하세요`);
      } else {
        showToast("송금 안내를 열지 못했습니다");
      }
    } finally {
      setBusy(false);
    }
  };

  /** 하단 부의금: 계좌 1개면 바로 카톡송금, 여러 개면 선택 */
  const handleMoneyCta = () => {
    if (withAccount.length === 0) {
      moneyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      showToast("등록된 상주 계좌가 없습니다");
      return;
    }
    if (withAccount.length === 1) {
      handleKakaoRemit(withAccount[0]);
      return;
    }
    const focused = withAccount.find((m) => String(m.id) === String(focusMournerId));
    if (focused) {
      handleKakaoRemit(focused);
      return;
    }
    setPickerOpen(true);
  };

  const handleCopyAccount = async (m) => {
    const label = [m.relation, m.name].filter(Boolean).join(" ");
    const line = [m.bank_name, m.account_number, m.account_holder ? `예금주 ${m.account_holder}` : ""]
      .filter(Boolean)
      .join(" ");
    if (!line) {
      showToast("등록된 계좌가 없습니다");
      return;
    }
    const ok = await copyToClipboard(`${label}\n${line}`);
    if (ok) {
      setFocusMournerId(String(m.id));
      showToast(`${label} 계좌를 복사했습니다`);
    }
  };

  const handleCopyAddress = async () => {
    if (!notice?.funeral_hall_address) return;
    const ok = await copyToClipboard(notice.funeral_hall_address);
    if (ok) showToast("주소를 복사했습니다");
  };

  if (loading) {
    return (
      <main style={{ minHeight: "100vh", background: T.bg, padding: 40, textAlign: "center", color: T.muted }}>
        불러오는 중…
      </main>
    );
  }

  if (error || !notice) {
    return (
      <main style={{ minHeight: "100vh", background: T.bg, padding: 40, boxSizing: "border-box" }}>
        <div style={{
          maxWidth: 420, margin: "40px auto", textAlign: "center",
          background: T.paper, borderRadius: 2, padding: 32, border: `1px solid ${T.line}`,
        }}>
          <p style={{ margin: "0 0 16px", color: T.muted }}>{error || "부고장이 없습니다."}</p>
          <Link to={`/memorial/${id}/view`} style={{ color: T.navy, fontWeight: 700 }}>추모관으로 이동</Link>
        </div>
      </main>
    );
  }

  return (
    <main style={{
      minHeight: "100vh",
      width: "100%",
      overflowX: "hidden",
      background: T.bg,
      fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
      color: T.ink,
      boxSizing: "border-box",
    }}>
      {/* 헤더+본문+하단메뉴를 한 컬럼에 묶어 좌우 동일 */}
      <div style={{
        width: "100%",
        maxWidth: COL_W,
        margin: "0 auto",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        boxSizing: "border-box",
        background: T.paper,
      }}>
        <header style={{
          width: "100%",
          background: T.navy,
          color: "#F7F1E6",
          textAlign: "center",
          padding: "14px 16px",
          fontSize: 14,
          fontWeight: 600,
          letterSpacing: "-0.01em",
          boxSizing: "border-box",
          flexShrink: 0,
        }}>
          {notice.funeral_hall_name || "영원한 기억 부고"}
        </header>

        <div style={{ flex: 1, width: "100%", boxSizing: "border-box" }}>
        {/* 고인 */}
        <section style={{
          background: T.paper,
          padding: "28px 16px 22px",
          textAlign: "center",
          borderBottom: `1px solid ${T.line}`,
          boxSizing: "border-box",
          width: "100%",
        }}>
          <div style={{
            fontFamily: "'Noto Serif KR','Batang',serif",
            fontSize: 26,
            fontWeight: 700,
            letterSpacing: "0.02em",
            marginBottom: 8,
          }}>
            {honorific}
          </div>
          {(notice.age_text || notice.death_date) && (
            <div style={{ fontSize: 13, color: T.muted }}>
              {[notice.age_text, notice.death_date].filter(Boolean).join(" · ")}
            </div>
          )}
        </section>

        {/* 일정 */}
        <section style={{
          margin: 0,
          background: T.soft,
          borderBottom: `1px solid ${T.line}`,
          overflow: "hidden",
          width: "100%",
          boxSizing: "border-box",
        }}>
          {[
            { k: "빈소", v: parlor || notice.parlor_info },
            { k: "발인", v: funeral || notice.funeral_datetime },
            { k: "장지", v: notice.burial_info },
          ].filter((r) => r.v).map((r, i, arr) => (
            <div key={r.k} style={{
              display: "grid",
              gridTemplateColumns: "64px minmax(0,1fr)",
              gap: 8,
              padding: "14px 16px",
              borderBottom: i < arr.length - 1 ? `1px solid ${T.line}` : "none",
              fontSize: 14,
              boxSizing: "border-box",
            }}>
              <div style={{ fontWeight: 700, color: T.gold }}>{r.k}</div>
              <div style={{ fontWeight: 600, color: T.ink, wordBreak: "break-word" }}>{r.v}</div>
            </div>
          ))}
        </section>

        {/* 상주 */}
        <section style={cardSection}>
          <h2 style={sectionTitle}>상주</h2>
          {grouped.length === 0 && notice.chief_mourners ? (
            <pre style={{
              margin: 0, whiteSpace: "pre-wrap", fontFamily: "inherit",
              fontSize: 15, lineHeight: 1.7, color: T.ink,
            }}>{notice.chief_mourners}</pre>
          ) : grouped.length === 0 ? (
            <p style={{ margin: 0, color: T.muted, fontSize: 14 }}>등록된 상주가 없습니다.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {grouped.map(([rel, list]) => (
                <div key={rel} style={{
                  display: "grid",
                  gridTemplateColumns: "72px 1fr",
                  gap: 10,
                  fontSize: 15,
                  lineHeight: 1.55,
                }}>
                  <div style={{ fontWeight: 700, color: T.gold }}>{rel}</div>
                  <div style={{ color: T.ink }}>{list.map((m) => m.name).filter(Boolean).join(", ")}</div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 오시는 길 */}
        {(notice.funeral_hall_address || notice.funeral_hall_phone) && (
          <section style={cardSection}>
            <h2 style={sectionTitle}>오시는 길</h2>
            {notice.funeral_hall_name && (
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>{notice.funeral_hall_name}</div>
            )}
            {notice.funeral_hall_address && (
              <div style={{ fontSize: 14, color: T.muted, lineHeight: 1.55, marginBottom: 10 }}>
                {notice.funeral_hall_address}
              </div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {notice.funeral_hall_address && (
                <button type="button" onClick={handleCopyAddress} style={ghostBtn}>주소 복사</button>
              )}
              {notice.funeral_hall_address && (
                <a
                  href={`https://map.kakao.com/?q=${encodeURIComponent(notice.funeral_hall_address)}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ ...ghostBtn, textDecoration: "none", display: "inline-flex", alignItems: "center" }}
                >
                  길찾기
                </a>
              )}
              {notice.funeral_hall_phone && (
                <a href={`tel:${notice.funeral_hall_phone.replace(/[^0-9+]/g, "")}`} style={{
                  ...ghostBtn, textDecoration: "none", display: "inline-flex", alignItems: "center",
                }}>
                  전화걸기
                </a>
              )}
            </div>
          </section>
        )}

        {/* 안내 문구 */}
        {notice.notice_message && (
          <section style={{ ...cardSection, textAlign: "center" }}>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.75, color: T.muted }}>
              {notice.notice_message}
            </p>
          </section>
        )}

        {/* 근조화환 — 향후 서비스 */}
        <section id="flower-order" style={cardSection}>
          <h2 style={sectionTitle}>근조화환</h2>
          <p style={{ margin: "0 0 14px", fontSize: 13, lineHeight: 1.65, color: T.muted }}>
            빈소로 근조화환을 보내 마음을 전할 수 있습니다.
          </p>
          <button
            type="button"
            onClick={() => showToast("화환보내기는 향후 서비스 예정입니다")}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              padding: "14px 16px",
              borderRadius: 2,
              border: `1px dashed ${T.line}`,
              background: T.soft,
              color: T.navy,
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
              boxSizing: "border-box",
            }}
          >
            화환보내기
            <span style={{
              fontSize: 11,
              fontWeight: 700,
              color: "#92400e",
              background: "#fef3c7",
              borderRadius: 2,
              padding: "3px 8px",
            }}>
              향후 서비스 예정
            </span>
          </button>
        </section>

        {/* 부의금 — 상주별 계좌 (정렬 고정) */}
        <section ref={moneyRef} id="condolence-money" style={cardSection}>
          <h2 style={sectionTitle}>부의금 · 마음 전하실 곳</h2>
          <p style={{ margin: "0 0 14px", fontSize: 13, lineHeight: 1.65, color: T.muted }}>
            상주별 계좌로 부의금을 전할 수 있습니다. 카톡 송금 시 계좌가 복사됩니다.
          </p>

          {withAccount.length === 0 ? (
            <div style={{
              padding: 16,
              borderRadius: 2,
              background: "#fff7ed",
              border: "1px solid #fed7aa",
              color: "#9a3412",
              fontSize: 13,
              lineHeight: 1.6,
              boxSizing: "border-box",
            }}>
              아직 등록된 상주 계좌가 없습니다.
              관리자·상주가 부고장에서 장남·차남 계좌를 등록하면 이곳에 표시됩니다.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
              {withAccount.map((m) => {
                const active = String(focusMournerId) === String(m.id);
                const label = [m.relation, m.name].filter(Boolean).join(" ");
                return (
                  <div
                    key={m.id}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      display: "grid",
                      gridTemplateColumns: "minmax(0, 1fr) 96px",
                      gap: 12,
                      alignItems: "center",
                      border: active ? `1.5px solid ${T.gold}` : `1px solid ${T.line}`,
                      background: active ? "rgba(168,132,58,0.08)" : "#fff",
                      borderRadius: 2,
                      padding: "14px 12px",
                      boxShadow: active ? "0 0 0 3px rgba(168,132,58,0.12)" : "none",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: T.navy,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}>
                        {label}
                      </div>
                      <div style={{
                        fontSize: 13,
                        color: T.muted,
                        marginTop: 4,
                        wordBreak: "break-all",
                        lineHeight: 1.45,
                      }}>
                        {[m.bank_name, m.account_number].filter(Boolean).join(" ")}
                      </div>
                      {m.account_holder && (
                        <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>
                          예금주 {m.account_holder}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyAccount(m)}
                        style={{
                          marginTop: 8,
                          border: "none",
                          background: "transparent",
                          padding: 0,
                          fontSize: 12,
                          fontWeight: 700,
                          color: T.gold,
                          cursor: "pointer",
                        }}
                      >
                        계좌번호 복사
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleKakaoRemit(m)}
                      style={{
                        width: 96,
                        height: 44,
                        flexShrink: 0,
                        borderRadius: 2,
                        border: "1px solid #F5D000",
                        background: "#FEE500",
                        color: "#3C1E1E",
                        fontSize: 13,
                        fontWeight: 800,
                        cursor: busy ? "not-allowed" : "pointer",
                        padding: 0,
                      }}
                    >
                      카톡 송금
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 부고 QR */}
        <section id="bugo-qr" style={{ ...cardSection, paddingTop: 8, paddingBottom: 8 }}>
          <BugoQrBlock
            url={qrNoticeUrl}
            size={160}
            compact
            downloadName={`bugo-${String(notice.deceased_name || id).replace(/\s+/g, "")}-qr.png`}
            onToast={showToast}
          />
        </section>

        <div style={{ textAlign: "center", padding: "8px 16px 24px" }}>
          <Link to={`/memorial/${id}/view`} style={{ fontSize: 13, color: T.gold, fontWeight: 600, textDecoration: "none" }}>
            추모관 보기 →
          </Link>
        </div>
        </div>{/* end scroll body */}

        {/* 하단 메뉴 — 위 본문과 같은 컬럼 안 (폭 자동 일치) */}
        <nav
          aria-label="부고 하단 메뉴"
          style={{
            position: "sticky",
            bottom: 0,
            zIndex: 40,
            width: "100%",
            flexShrink: 0,
            background: "#fff",
            borderTop: `1px solid ${T.line}`,
            boxShadow: "0 -6px 20px rgba(0,0,0,0.06)",
            boxSizing: "border-box",
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)",
            alignItems: "stretch",
          }}
        >
          <button type="button" disabled={busy} onClick={handleShare} style={bottomBtn}>
            부고보내기
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleQrShare}
            style={{ ...bottomBtn, borderLeft: `1px solid ${T.line}` }}
          >
            QR 공유
          </button>
          <button
            type="button"
            onClick={() => {
              document.getElementById("flower-order")?.scrollIntoView({ behavior: "smooth", block: "start" });
              showToast("화환보내기는 향후 서비스 예정입니다");
            }}
            style={{
              ...bottomBtn,
              borderLeft: `1px solid ${T.line}`,
              borderRight: `1px solid ${T.line}`,
              flexDirection: "column",
              gap: 2,
              lineHeight: 1.2,
            }}
          >
            <span>화환보내기</span>
            <span style={{ fontSize: 10, fontWeight: 600, color: "#b45309" }}>향후 예정</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleMoneyCta}
            style={{ ...bottomBtn, background: T.navy, color: "#fff" }}
          >
            부의금
          </button>
        </nav>
      </div>

      {/* 상주 선택 (부의금) */}
      {pickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed", inset: 0, zIndex: 60,
            background: "rgba(0,0,0,0.45)",
            display: "flex", alignItems: "flex-end", justifyContent: "center",
          }}
          onClick={() => setPickerOpen(false)}
        >
          <div
            style={{
              width: "100%",
              maxWidth: COL_W,
              margin: "0 auto",
              background: "#fff",
              borderRadius: "16px 16px 0 0",
              padding: "18px 16px 28px",
              boxSizing: "border-box",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: 16, fontWeight: 800, color: T.navy, marginBottom: 6 }}>
              부의금 받을 상주 선택
            </div>
            <p style={{ margin: "0 0 14px", fontSize: 13, color: T.muted }}>
              선택 시 계좌 복사 + 카카오톡 송금 안내가 열립니다.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {withAccount.map((m) => {
                const label = [m.relation, m.name].filter(Boolean).join(" ");
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleKakaoRemit(m)}
                    style={{
                      textAlign: "left",
                      padding: "14px",
                      borderRadius: 2,
                      border: `1px solid ${T.line}`,
                      background: "#FFFcf7",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ fontWeight: 700, color: T.navy }}>{label}</div>
                    <div style={{ fontSize: 13, color: T.muted, marginTop: 4 }}>
                      {[m.bank_name, m.account_number].filter(Boolean).join(" ")}
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              style={{ ...ghostBtn, width: "100%", marginTop: 12, padding: "12px" }}
            >
              닫기
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div style={{
          position: "fixed",
          left: "50%",
          bottom: 96,
          transform: "translateX(-50%)",
          background: "rgba(31,53,86,0.92)",
          color: "#fff",
          padding: "10px 16px",
          borderRadius: 2,
          fontSize: 13,
          fontWeight: 600,
          zIndex: 50,
          maxWidth: `min(90%, ${COL_W}px)`,
          textAlign: "center",
          boxSizing: "border-box",
        }}>
          {toast}
        </div>
      )}
    </main>
  );
}

const cardSection = {
  margin: 0,
  background: T.paper,
  borderRadius: 0,
  border: "none",
  borderBottom: `1px solid ${T.line}`,
  padding: "18px 16px",
  boxSizing: "border-box",
  width: "100%",
  maxWidth: "100%",
};

const sectionTitle = {
  margin: "0 0 12px",
  fontSize: 15,
  fontWeight: 800,
  color: T.navy,
  letterSpacing: "-0.02em",
};

const ghostBtn = {
  border: `1px solid ${T.line}`,
  background: "#fff",
  borderRadius: 2,
  padding: "8px 12px",
  fontSize: 12,
  fontWeight: 700,
  color: T.navy,
  cursor: "pointer",
  boxSizing: "border-box",
};

const bottomBtn = {
  border: "none",
  background: "#fff",
  padding: "12px 2px",
  minHeight: 56,
  minWidth: 0,
  width: "100%",
  fontSize: 13,
  fontWeight: 800,
  color: T.navy,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  boxSizing: "border-box",
  overflow: "hidden",
};
