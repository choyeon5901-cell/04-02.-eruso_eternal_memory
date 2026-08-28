/**
 * AnniversaryNotifyAdminPage — 기일·생신·명절 알림 발송
 * 공지알림(인앱) 기본 / SMS·카톡은 키 등록 시 운영
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import API from "../api";
import { apiErrorMessage } from "../utils/apiError";
import {
  AdminPage,
  AdminButton,
  AdminSection,
  AdminDataTable,
  AdminBadge,
  AdminEmptyState,
  AdminErrorBanner,
  AdminStatChips,
  AdminFormActions,
  AdminDashPeriodBar,
  AdminHelpTip,
  AdminExcelDownload,
} from "../components/admin";
import useAdminPeriodSearch from "../hooks/useAdminPeriodSearch";

function channelBadge(ch) {
  if (!ch) return null;
  if (ch.configured) return <AdminBadge tone="success">준비됨</AdminBadge>;
  return <AdminBadge tone="warning">키 대기</AdminBadge>;
}

export default function AnniversaryNotifyAdminPage() {
  const period = useAdminPeriodSearch({ defaultKey: "today" });
  const [policy, setPolicy] = useState(null);
  const [channels, setChannels] = useState([]);
  const [preview, setPreview] = useState(null);
  const [logs, setLogs] = useState([]);
  const [selected, setSelected] = useState(() => new Set());
  const [useSms, setUseSms] = useState(false);
  const [useKakao, setUseKakao] = useState(false);
  const [useEmail, setUseEmail] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [resultMsg, setResultMsg] = useState("");

  const loadMeta = useCallback(async () => {
    try {
      const [p, c, l] = await Promise.all([
        API.get("/admin/anniversary-notify/policy"),
        API.get("/admin/anniversary-notify/channels"),
        API.get("/admin/anniversary-notify/logs", { params: { limit: 40 } }),
      ]);
      setPolicy(p.data);
      setChannels(c.data?.channels || []);
      setLogs(l.data?.logs || []);
    } catch (e) {
      const status = e?.response?.status;
      if (status === 404) {
        setError(
          "기일 알림 API를 찾을 수 없습니다. 백엔드를 재시작했는지, API 주소가 로컬/운영 중 맞는지 확인해 주세요."
        );
      } else {
        setError(apiErrorMessage(e, "정책/채널 정보를 불러오지 못했습니다."));
      }
    }
  }, []);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setError("");
    setResultMsg("");
    try {
      const res = await API.get("/admin/anniversary-notify/preview", {
        params: {
          date_from: period.applied.from || undefined,
          date_to: period.applied.to || undefined,
        },
      });
      setPreview(res.data);
      const ids = new Set(
        (res.data?.targets || []).map((t) => `${t.room_id}:${t.event_type}`)
      );
      setSelected(ids);
    } catch (e) {
      const status = e?.response?.status;
      if (status === 404) {
        setError(
          "기일 알림 API를 찾을 수 없습니다. 백엔드 재시작 후 다시 조회해 주세요."
        );
      } else {
        setError(apiErrorMessage(e, "미리보기에 실패했습니다."));
      }
      setPreview(null);
    } finally {
      setLoading(false);
    }
  }, [period.applied.from, period.applied.to]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  const targets = preview?.targets || [];
  const targetRowKey = (row) => `${row.room_id}:${row.event_type}`;

  const handleSend = async (dryRun = false) => {
    setSending(true);
    setError("");
    setResultMsg("");
    try {
      const channelsToSend = ["notice"];
      if (useEmail) channelsToSend.push("email");
      if (useSms) channelsToSend.push("sms");
      if (useKakao) channelsToSend.push("kakao");

      const roomIds = [...selected].map((k) => Number(k.split(":")[0]));
      const uniqueRooms = [...new Set(roomIds)];

      const res = await API.post("/admin/anniversary-notify/send", {
        date_from: period.applied.from || undefined,
        date_to: period.applied.to || undefined,
        channels: channelsToSend,
        room_ids: uniqueRooms.length ? uniqueRooms : undefined,
        dry_run: dryRun,
      });
      const d = res.data;
      if (dryRun) {
        setResultMsg(`미리보기(확인): 대상 ${d.target_count}건`);
      } else {
        setResultMsg(
          `발송 완료 — 성공 ${d.sent || 0} · 건너뜀 ${d.skipped || 0} · 실패 ${d.failed || 0}`
        );
        await loadPreview();
        await loadMeta();
      }
    } catch (e) {
      setError(apiErrorMessage(e, "발송에 실패했습니다."));
    } finally {
      setSending(false);
    }
  };

  const targetColumns = useMemo(
    () => [
      { key: "room_id", label: "방", sortType: "number", align: "center", render: (r) => `#${r.room_id}` },
      { key: "deceased_name", label: "고인", align: "center" },
      { key: "plan_name", label: "요금제", align: "center" },
      {
        key: "event_label",
        label: "유형",
        align: "center",
        render: (r) => <AdminBadge tone="info">{r.event_label}</AdminBadge>,
      },
      { key: "owner_name", label: "소유자", align: "left" },
      {
        key: "notice",
        label: "공지",
        sortType: "boolean",
        sortValue: (r) => Boolean(r.already_sent?.notice),
        align: "center",
        exportValue: (r) => (r.already_sent?.notice ? "완료" : "대기"),
        render: (r) =>
          r.already_sent?.notice ? (
            <AdminBadge tone="neutral">완료</AdminBadge>
          ) : (
            <AdminBadge tone="success">대기</AdminBadge>
          ),
      },
    ],
    []
  );

  const logColumns = [
    { key: "id", label: "#", sortType: "number", align: "center" },
    { key: "event_date", label: "일자", sortType: "date", align: "center" },
    { key: "room_id", label: "방", sortType: "number", align: "center", render: (r) => `#${r.room_id}` },
    { key: "event_label", label: "유형", align: "center" },
    { key: "channel", label: "채널", align: "center" },
    { key: "status", label: "상태", align: "center" },
    {
      key: "created_at",
      label: "시각",
      sortType: "date",
      align: "center",
      render: (r) => (r.created_at || "").replace("T", " ").slice(0, 19),
    },
  ];

  const readyChannels = channels.filter((c) => c.configured).map((c) => c.channel);
  const pendingChannels = channels.filter((c) => !c.configured).map((c) => c.channel);

  return (
    <AdminPage
      variant="navy"
      overline="anniversary notify"
      title="기일 알림"
      action={
        <AdminHelpTip label="기일 알림 안내">
          <p className="admin-help-tip__note">
            요금제별 기일·생신·명절 공지알림. SMS/카톡은 API 키 등록 시 바로 운영됩니다.
          </p>
          <p className="admin-help-tip__note">
            요금제별 알림 범위 · 채널 상태
            {readyChannels.length ? ` · 준비됨 ${readyChannels.join(", ")}` : ""}
            {pendingChannels.length ? ` · 키 대기 ${pendingChannels.join(", ")}` : ""}
          </p>
          <div className="admin-help-tip__section">
            <h4>요금제별 알림 범위</h4>
            <p className="admin-help-tip__note">
              요금제 조회: <code>user_subscriptions.plan_code</code> (status=active,
              없으면 FREE)
            </p>
            <ul className="admin-help-tip__list">
              {(policy?.plans || []).map((p) => (
                <li key={p.plan_code}>
                  <strong>
                    {p.plan_name}
                    <span className="admin-help-tip__code">({p.plan_code})</span>
                  </strong>
                  <div className="admin-help-tip__chips">
                    {p.events.length === 0 ? (
                      <span>알림 없음</span>
                    ) : (
                      p.events.map((e) => (
                        <AdminBadge key={e.type} tone="info">
                          {e.label}
                        </AdminBadge>
                      ))
                    )}
                    {(p.channels || []).map((ch) => (
                      <AdminBadge
                        key={ch}
                        tone={ch === "notice" ? "success" : "warning"}
                      >
                        {ch}
                      </AdminBadge>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="admin-help-tip__section">
            <h4>채널 상태</h4>
            <ul className="admin-help-tip__list">
              {channels.map((ch) => (
                <li key={ch.channel} className="admin-help-tip__channel">
                  <code>{ch.channel}</code>
                  {channelBadge(ch)}
                  <span>{ch.message}</span>
                </li>
              ))}
            </ul>
          </div>
        </AdminHelpTip>
      }
    >
      {error ? <AdminErrorBanner message={error} /> : null}

      <AdminDashPeriodBar
        {...period.barProps}
        onRefresh={loadPreview}
      />
      {resultMsg ? (
        <div
          style={{
            marginBottom: 16,
            padding: "12px 14px",
            background: "rgba(16,185,129,0.08)",
            border: "1px solid rgba(16,185,129,0.25)",
            color: "var(--eruso-ink-800)",
            fontSize: 14,
          }}
        >
          {resultMsg}
        </div>
      ) : null}

      <AdminStatChips
        items={[
          { id: "targets", label: "대상", count: targets.length },
          { id: "selected", label: "선택", count: selected.size },
          {
            id: "notice",
            label: "공지",
            count: channels.find((c) => c.channel === "notice")?.configured ? "ON" : "-",
          },
          {
            id: "sms",
            label: "SMS/카톡",
            count: [
              channels.find((c) => c.channel === "sms")?.configured ? "SMS" : null,
              channels.find((c) => c.channel === "kakao")?.configured ? "카톡" : null,
            ].filter(Boolean).join("·") || "키 대기",
          },
        ]}
      />

      <AdminSection
        title="발송 대상 조회"
        count={targets.length}
        action={<AdminExcelDownload name="기일알림_발송대상" columns={targetColumns} data={targets} />}
      >
        <div className="admin-anniversary-filter__channels">
          <label>
            <input type="checkbox" checked disabled /> 공지알림 (필수)
          </label>
          <label>
            <input
              type="checkbox"
              checked={useEmail}
              onChange={(e) => setUseEmail(e.target.checked)}
            />{" "}
            이메일
          </label>
          <label>
            <input
              type="checkbox"
              checked={useSms}
              onChange={(e) => setUseSms(e.target.checked)}
            />{" "}
            SMS
          </label>
          <label>
            <input
              type="checkbox"
              checked={useKakao}
              onChange={(e) => setUseKakao(e.target.checked)}
            />{" "}
            카카오 알림톡
          </label>
        </div>

        {targets.length === 0 ? (
          <AdminEmptyState
            title="발송 대상 없음"
            desc="선택한 날짜에 해당하는 기일·생신·명절 대상이 없습니다."
          />
        ) : (
          <AdminDataTable
            caption="발송 대상"
            columns={targetColumns}
            data={targets}
            defaultSortKey="room_id"
            defaultSortDir="desc"
            selectable
            rowKey={targetRowKey}
            selectedKeys={selected}
            onSelectedChange={setSelected}
          />
        )}

        <AdminFormActions>
          <AdminButton
            variant="secondary"
            onClick={() => handleSend(true)}
            disabled={sending || !targets.length}
          >
            발송 전 확인
          </AdminButton>
          <AdminButton
            onClick={() => handleSend(false)}
            disabled={sending || selected.size === 0}
          >
            {sending ? "발송 중…" : "공지알림 발송"}
          </AdminButton>
        </AdminFormActions>
      </AdminSection>

      <AdminSection
        title="최근 발송 이력"
        count={logs.length}
        action={<AdminExcelDownload name="기일알림_발송이력" columns={logColumns} data={logs} />}
      >
        {logs.length === 0 ? (
          <AdminEmptyState
            title="이력 없음"
            desc="아직 발송된 기일 알림이 없습니다."
          />
        ) : (
          <AdminDataTable
            caption="최근 발송 이력"
            columns={logColumns}
            data={logs}
            defaultSortKey="id"
            defaultSortDir="desc"
          />
        )}
      </AdminSection>
    </AdminPage>
  );
}
