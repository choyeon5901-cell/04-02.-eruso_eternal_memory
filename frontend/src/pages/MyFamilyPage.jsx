/**
 * 가족 구성원 관리 — 주인장 외 2명 무료, 이후 1인 1,000원 (공유·영속)
 */
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentUser, isFamilyMemberAccount } from "../auth";
import {
  listFamily,
  purchaseFamilySeats,
  registerFamily,
  removeFamily,
  reissueFamilyInvite,
} from "../api/family";
import { apiErrorMessage } from "../utils/apiError";
import { copyToClipboard } from "../utils/clipboard";
import UserSiteChrome from "../components/UserSiteChrome";
import {
  FieldLabel,
  TitleWithHelp,
  CenterButtonStack,
  fullWidthBtnStyle,
  fullWidthOutlineBtnStyle,
} from "../components/UiFormHints";

const NAV = {
  display: "inline-flex",
  alignItems: "center",
  gap: 7,
  padding: "6px 14px 6px 10px",
  borderRadius: 2,
  border: "1.5px solid #e2e8f0",
  background: "#fff",
  color: "#1f3556",
  fontSize: 13,
  fontWeight: 500,
  cursor: "pointer",
  fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
};

const PLAN_LABEL = {
  SHARE: "기억의 공유",
  ETERNAL: "기억의 영속",
  PRESERVE: "기억의 보존",
  FREE: "무료 체험",
};

export default function MyFamilyPage() {
  const navigate = useNavigate();
  const user = getCurrentUser({ allowAdminFallback: true }) || getCurrentUser();
  const familyMember = isFamilyMemberAccount(user);

  const [items, setItems] = useState([]);
  const [quota, setQuota] = useState(null);
  const [loading, setLoading] = useState(!familyMember);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    member_name: "",
    member_phone: "",
    member_email: "",
    relation_label: "",
    note: "",
    pay_with_points: false,
  });

  const load = useCallback(async () => {
    if (familyMember) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await listFamily();
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
      setQuota(res.data?.quota || null);
    } catch (e) {
      setError(apiErrorMessage(e, "가족 목록을 불러오지 못했습니다."));
    } finally {
      setLoading(false);
    }
  }, [familyMember]);

  useEffect(() => {
    load();
  }, [load]);

  if (familyMember) {
    return (
      <UserSiteChrome activeKey="family">
        <div style={{ maxWidth: 560, margin: "0 auto", padding: "24px 16px 48px" }}>
          <TitleWithHelp
            title="가족 구성원"
            as="h1"
            titleStyle={{ fontSize: 22, fontWeight: 700, color: "#1f3556" }}
            help="가족은 공개 추모관 화면에서 방문록·헌화·사진갤러리·배경음악(포인트)·포인트를 이용합니다. 가족 등록·요금제·제사당 예약은 소유자만 가능합니다."
          />
          <CenterButtonStack>
            <button
              type="button"
              onClick={() => navigate("/home")}
              style={fullWidthBtnStyle}
            >
              추모관 목록으로
            </button>
          </CenterButtonStack>
        </div>
      </UserSiteChrome>
    );
  }

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const needPay = quota?.needs_purchase;
      await registerFamily({
        ...form,
        pay_with_points: needPay ? true : !!form.pay_with_points,
      });
      setForm({
        member_name: "",
        member_phone: "",
        member_email: "",
        relation_label: "",
        note: "",
        pay_with_points: false,
      });
      setMsg(needPay ? "좌석 결제 후 가족이 등록됐습니다." : "가족이 등록됐습니다.");
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "등록에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const onBuySeat = async () => {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      await purchaseFamilySeats(1);
      setMsg("가족 좌석 1석이 추가됐습니다. (1,000P)");
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "좌석 구매에 실패했습니다. 포인트를 확인해 주세요."));
    } finally {
      setBusy(false);
    }
  };

  const onRemove = async (id) => {
    if (!window.confirm("이 가족 구성원을 해제할까요?")) return;
    setBusy(true);
    try {
      await removeFamily(id);
      setMsg("해제됐습니다.");
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "해제에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const inviteUrl = (code) =>
    `${window.location.origin}/family/invite/${encodeURIComponent(code)}`;

  const copyInvite = async (code) => {
    if (!code) return;
    const url = inviteUrl(code);
    const r = await copyToClipboard(url, { preferInstallIfNoApp: true });
    if (r.via === "install_redirect") return;
    if (r.ok) {
      setMsg(
        r.via === "share" || r.via === "native"
          ? "공유 창에서 링크를 보내거나 복사해 주세요."
          : "초대 링크를 복사했습니다."
      );
    } else {
      setMsg(`복사에 실패했습니다. 코드를 직접 전달해 주세요: ${code}`);
      setError(url);
    }
  };

  const onReissue = async (id) => {
    if (!window.confirm("초대 코드를 새로 발급할까요? 이전 코드는 사용할 수 없습니다.")) return;
    setBusy(true);
    setError("");
    try {
      const res = await reissueFamilyInvite(id);
      const code = res.data?.member?.invite_code;
      setMsg(code ? `새 초대 코드: ${code}` : "초대 코드를 재발급했습니다.");
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "재발급에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const allowed = quota?.allowed;
  const planName = PLAN_LABEL[quota?.plan_code] || quota?.plan_code || "—";

  return (
    <UserSiteChrome activeKey="family">
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "24px 16px 64px" }}>
        <TitleWithHelp
          title="가족 구성원"
          as="h1"
          titleStyle={{ fontSize: 24, fontWeight: 800, color: "#1F3556" }}
          help="주인장 외 2명까지 무료입니다. 공유·영속 요금제에서 추가 등록 시 1명당 1,000원입니다. 등록 시 초대코드가 발급되며, 가족은 가입 없이 코드(휴대폰 등록 시 SMS 1회)로 입장·공동이용합니다."
        />

        {quota && (
          <div style={{
            background: "#fff", borderTop: "1px solid #e2e8f0", borderBottom: "1px solid #e2e8f0", borderRadius: 0,
            padding: "18px 4px", marginTop: 20, marginBottom: 16,
          }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#64748b", marginBottom: 6 }}>현재 요금제</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#1F3556" }}>{planName}</div>
            {allowed ? (
              <div style={{ marginTop: 10, fontSize: 14, color: "#334155", lineHeight: 1.6, wordBreak: "keep-all" }}>
                좌석 {quota.used}/{quota.total_seats}
                （무료 {quota.free_seats} + 추가 {quota.paid_seats}）
                · 남은 자리 <strong>{quota.remaining}</strong>
              </div>
              ) : (
              <div style={{ marginTop: 10 }}>
                <p style={{ margin: "0 0 12px", fontSize: 14, color: "#b45309", lineHeight: 1.6, wordBreak: "keep-all" }}>
                  보존 요금제에서는 가족 구성을 이용할 수 없습니다. 무료 체험·공유·영속에서 이용하세요.
                </p>
                <CenterButtonStack style={{ marginTop: 0 }}>
                  <button type="button" onClick={() => navigate("/pricing")} style={fullWidthBtnStyle}>
                    요금제 보기
                  </button>
                </CenterButtonStack>
              </div>
            )}
          </div>
        )}

        {msg && (
          <div style={{ background: "#ecfdf5", borderTop: "1px solid #a7f3d0", borderBottom: "1px solid #a7f3d0", color: "#065f46", padding: "10px 4px", borderRadius: 0, marginBottom: 12, fontSize: 14 }}>
            {msg}
          </div>
        )}
        {error && (
          <div style={{ background: "#fef2f2", borderTop: "1px solid #fecaca", borderBottom: "1px solid #fecaca", color: "#b91c1c", padding: "10px 4px", borderRadius: 0, marginBottom: 12, fontSize: 14 }}>
            {error}
          </div>
        )}

        {allowed && (
          <form
            onSubmit={onSubmit}
            style={{ background: "#fff", borderTop: "1px solid #e2e8f0", borderBottom: "1px solid #e2e8f0", borderRadius: 0, padding: "18px 4px", marginBottom: 20 }}
          >
            <h2 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 800, color: "#1F3556" }}>가족 등록</h2>
            <div style={{ display: "grid", gap: 12 }}>
              <div>
                <FieldLabel required>이름</FieldLabel>
                <input
                  required
                  placeholder="홍길동"
                  value={form.member_name}
                  onChange={(e) => setForm((f) => ({ ...f, member_name: e.target.value }))}
                  style={inputStyle}
                />
              </div>
              <div>
                <FieldLabel>관계</FieldLabel>
                <input
                  placeholder="배우자, 자녀"
                  value={form.relation_label}
                  onChange={(e) => setForm((f) => ({ ...f, relation_label: e.target.value }))}
                  style={inputStyle}
                />
              </div>
              <div>
                <FieldLabel>연락처</FieldLabel>
                <input
                  placeholder="010-0000-0000"
                  value={form.member_phone}
                  onChange={(e) => setForm((f) => ({ ...f, member_phone: e.target.value }))}
                  style={inputStyle}
                />
              </div>
              <div>
                <FieldLabel>이메일</FieldLabel>
                <input
                  placeholder="email@example.com"
                  value={form.member_email}
                  onChange={(e) => setForm((f) => ({ ...f, member_email: e.target.value }))}
                  style={inputStyle}
                />
              </div>
              <div>
                <FieldLabel>메모</FieldLabel>
                <textarea
                  placeholder="메모"
                  value={form.note}
                  onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                  style={{ ...inputStyle, minHeight: 72, resize: "vertical" }}
                />
              </div>
            </div>

            {quota?.needs_purchase && (
              <p style={{ margin: "12px 0 0", fontSize: 13, color: "#b45309", lineHeight: 1.5, wordBreak: "keep-all" }}>
                무료 한도를 모두 사용했습니다. 등록 시 포인트 {quota.extra_price_krw?.toLocaleString() || 1000}P가 차감됩니다.
              </p>
            )}

            <CenterButtonStack>
              <button type="submit" disabled={busy} style={{ ...fullWidthBtnStyle, opacity: busy ? 0.7 : 1 }}>
                {quota?.needs_purchase ? "1,000P로 등록" : "등록"}
              </button>
              {quota?.needs_purchase && (
                <button type="button" disabled={busy} onClick={onBuySeat} style={{ ...fullWidthOutlineBtnStyle, opacity: busy ? 0.7 : 1 }}>
                  좌석만 구매 (1,000P)
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate("/payment/points?product=FAMILY_1")}
                style={fullWidthOutlineBtnStyle}
              >
                카드로 좌석 결제
              </button>
            </CenterButtonStack>
          </form>
        )}

        <div style={{ background: "#fff", borderTop: "1px solid #e2e8f0", borderBottom: "1px solid #e2e8f0", borderRadius: 0, overflow: "hidden" }}>
          <div style={{ padding: "14px 4px", borderBottom: "1px solid #e2e8f0", fontWeight: 800, color: "#1F3556" }}>
            등록된 가족 {loading ? "…" : `(${items.length})`}
          </div>
          {loading ? (
            <div style={{ padding: 28, textAlign: "center", color: "#94a3b8" }}>불러오는 중…</div>
          ) : items.length === 0 ? (
            <div style={{ padding: 28, textAlign: "center", color: "#94a3b8" }}>등록된 가족이 없습니다.</div>
          ) : (
            items.map((m) => (
              <div
                key={m.id}
                style={{
                  padding: "14px 4px",
                  borderBottom: "1px solid #f1f5f9",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, color: "#1F3556", fontSize: 15 }}>
                    {m.member_name}
                    {m.relation_label ? (
                      <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 600, color: "#64748b" }}>
                        {m.relation_label}
                      </span>
                    ) : null}
                  </div>
                  <div style={{ marginTop: 4, fontSize: 12, color: "#94a3b8", wordBreak: "keep-all" }}>
                    {[m.member_phone, m.member_email].filter(Boolean).join(" · ") || "연락처 없음"}
                    {" · "}
                    {m.seat_type === "paid" ? "유료좌석" : "무료좌석"}
                    {" · "}
                    {m.member_user_id ? "입장 완료" : "초대 대기"}
                    {m.requires_sms ? " · SMS인증" : " · 코드만"}
                  </div>
                  {m.invite_code ? (
                    <div style={{ marginTop: 6, fontSize: 12, color: "#475569", wordBreak: "break-all" }}>
                      코드 <code style={{ fontSize: 12 }}>{m.invite_code}</code>
                    </div>
                  ) : null}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                  {m.invite_code ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => copyInvite(m.invite_code)}
                      style={{ ...fullWidthOutlineBtnStyle, maxWidth: "100%", opacity: busy ? 0.7 : 1 }}
                    >
                      링크 공유
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onReissue(m.id)}
                    style={{ ...fullWidthOutlineBtnStyle, maxWidth: "100%", opacity: busy ? 0.7 : 1 }}
                  >
                    코드 재발급
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRemove(m.id)}
                    style={{ ...fullWidthOutlineBtnStyle, maxWidth: "100%", color: "#b91c1c", borderColor: "#fecaca", opacity: busy ? 0.7 : 1 }}
                  >
                    해제
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div style={{ marginTop: 20 }}>
          <TitleWithHelp
            title="가족 입장"
            as="h3"
            titleStyle={{ fontSize: 15, fontWeight: 700, color: "#1F3556" }}
            help="가족은 /family/invite 페이지에서 초대 코드로 입장합니다."
          />
          <CenterButtonStack>
            <button type="button" style={fullWidthBtnStyle} onClick={() => navigate("/family/invite")}>
              가족 입장 페이지 열기
            </button>
          </CenterButtonStack>
        </div>

        {!user && (
          <p style={{ marginTop: 16, fontSize: 13, color: "#b91c1c" }}>로그인이 필요합니다.</p>
        )}
      </div>
    </UserSiteChrome>
  );
}

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  border: "none",
  borderBottom: "1.5px solid #e2e8f0",
  borderRadius: 0,
  padding: "11px 8px",
  fontSize: 14,
  fontFamily: "inherit",
  outline: "none",
  background: "#fff",
};
