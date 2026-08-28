import React, { useEffect, useState, useCallback } from 'react';
import {
  Bookmark,
  Buildings,
  Calendar,
  ChatCircle,
  CheckCircle,
  ClipboardText,
  Envelope,
  FilmStrip,
  FloppyDisk,
  Flower,
  Folder,
  Heart,
  Image,
  Lightbulb,
  NotePencil,
  BookOpen,
  Phone,
  Trash,
  User,
} from '@phosphor-icons/react';
import { getAccessToken } from '../auth';
import {
  AdminPage,
  AdminButton,
  AdminBadge,
  AdminDataTable,
  AdminSortableTh,
  AdminErrorBanner,
  AdminEmptyState,
  AdminIconLabel,
  AdminDashPeriodBar,
  AdminSection,
  rangeForAdminPreset,
  AdminExcelDownload,
  AdminDetailModalShell,
} from '../components/admin';
import { useTableSort } from '../hooks/useTableSort';

const CONSULT_SORT_COLUMNS = [
  { key: 'id', sortType: 'number' },
  { key: 'user_login_id' },
  { key: 'name' },
  { key: 'phone' },
  { key: 'email' },
  { key: 'service_type' },
  { key: 'status' },
  { key: 'created_at', sortType: 'date' },
  { key: 'detail', sortable: false },
];

const API_BASE = (process.env.REACT_APP_API_BASE_URL || 'https://api.erum2026.co.kr/api')
  .replace(/\/api\/?$/, '');

const PAGE_SIZE = 20;

/** 회사·관리자 계정은 신청자 회원가입으로 보지 않는다. */
const OPERATOR_MEMBER_IDS = new Set(['admin', 'dn5901eruso']);

function isOperatorMemberId(loginId) {
  const lid = String(loginId || '').trim().toLowerCase();
  if (!lid) return false;
  if (OPERATOR_MEMBER_IDS.has(lid)) return true;
  return lid.includes('dn5901');
}

function isConsultationMember(item) {
  if (!item?.user_id) return false;
  const lid = String(item.user_login_id || '').trim();
  if (!lid || isOperatorMemberId(lid)) return false;
  return true;
}

/** 운영자 자동연결 찌꺼기를 화면·상태에서 제거 */
function sanitizeConsultationRecord(item) {
  if (!item) return item;
  if (isConsultationMember(item)) return { ...item, is_member: true };
  return { ...item, user_id: null, user_login_id: null, is_member: false };
}

function looksLikeOperatorMemberMessage(text) {
  const t = String(text || '');
  const lower = t.toLowerCase();
  if (lower.includes('dn5901')) return true;
  return /이미 가입된 회원입니다\.\s*\(/i.test(t) && (lower.includes('admin') || lower.includes('eruso'));
}

function memberMatchMessage(item, rawMsg) {
  if (isConsultationMember(item)) {
    return `신청자 회원 확인: ${item.user_login_id}. ③사용승인을 진행해 주세요.`;
  }
  const text = String(rawMsg || '').trim();
  if (text && !looksLikeOperatorMemberMessage(text)) return text;
  return '신청자는 아직 회원이 아닙니다. 2.회원가입 안내 메일·SMS를 보내 주세요.';
}

function inviteResultMessage(item, res) {
  const text = String(res?.message || '').trim();
  if (isConsultationMember(item) && res?.matched) {
    return text || `신청자 회원(${item.user_login_id})이 이름·연락처로 확인되었습니다. ③사용승인을 진행해 주세요.`;
  }
  if (looksLikeOperatorMemberMessage(text) || /^이미 가입된 회원입니다/.test(text)) {
    return '신청자는 아직 회원이 아닙니다. 운영자 계정은 회원으로 보지 않습니다. 2.회원가입 안내를 다시 눌러 주세요.';
  }
  return text || '안내 발송 결과를 확인하지 못했습니다. 다시 시도해 주세요.';
}

/** 상담 건에서 고인성함 추출 (memorial_name 또는 message "고인 성함: …") */
function resolveConsultationDeceasedName(item) {
  const fromField = String(item?.memorial_name || "").trim();
  if (fromField) return fromField;
  const msg = String(item?.message || "");
  const m = msg.match(/고인\s*성함\s*[:：]\s*(.+)/);
  if (m) return m[1].trim().split(/\r?\n/)[0].trim();
  return "";
}

function parseConsultationMessageField(item, label) {
  const msg = String(item?.message || "");
  const re = new RegExp(`${label}\\s*[:：]\\s*(.+)`, "i");
  const m = msg.match(re);
  if (!m) return "";
  return m[1].trim().split(/\r?\n/)[0].trim();
}

function SectionTitle({ Icon, children }) {
  return (
    <p style={{ fontSize: 13, fontWeight: 700, color: '#475569', margin: '12px 0 6px' }}>
      <AdminIconLabel Icon={Icon}>{children}</AdminIconLabel>
    </p>
  );
}

const STATUS_INFO = {
  pending:   { label: '①이용신청',   tone: 'warning', bg: '#fef3c7', color: '#92400e', border: '#fde68a' },
  in_review: { label: '②승인검토',   tone: 'info',    bg: '#dbeafe', color: '#1e40af', border: '#93c5fd' },
  approved:  { label: '③사용승인',   tone: 'brand',   bg: '#e0e7ff', color: '#3730a3', border: '#a5b4fc' },
  done:      { label: '④추모방완료', tone: 'success', bg: '#d1fae5', color: '#065f46', border: '#6ee7b7' },
  cancelled: { label: '취소',       tone: 'neutral', bg: '#f3f4f6', color: '#6b7280', border: '#d1d5db' },
};

function needsMembership(serviceType) {
  return String(serviceType || '').replace(/\s/g, '').includes('추모관개설');
}

function authHeader() {
  const token = getAccessToken({ context: 'admin' }) || getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function formatApiErrorDetail(detail, fallback = '요청에 실패했습니다.') {
  if (detail == null || detail === '') return fallback;
  if (typeof detail === 'string') {
    const trimmed = detail.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        return formatApiErrorDetail(JSON.parse(trimmed), trimmed);
      } catch { /* plain text */ }
    }
    return trimmed;
  }
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => formatApiErrorDetail(item, ''))
      .filter(Boolean);
    return parts.join(' ') || fallback;
  }
  if (typeof detail === 'object') {
    if (typeof detail.message === 'string' && detail.message.trim()) {
      return detail.message.trim();
    }
    if (typeof detail.detail === 'string' || typeof detail.detail === 'object') {
      return formatApiErrorDetail(detail.detail, fallback);
    }
    if (typeof detail.msg === 'string' && detail.msg.trim()) {
      return detail.msg.trim();
    }
  }
  return fallback;
}

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...authHeader(), ...(options.headers || {}) },
  });
  if (!res.ok) {
    const t = await res.text();
    let detail = t || `HTTP ${res.status}`;
    try {
      const j = JSON.parse(t);
      if (j?.detail !== undefined) {
        detail = formatApiErrorDetail(j.detail, typeof j.detail === 'string' ? j.detail : '요청에 실패했습니다.');
      } else {
        detail = formatApiErrorDetail(j, detail);
      }
    } catch { /* plain text */ }
    throw new Error(detail);
  }
  if (res.status === 204) return null;
  return res.json();
}

/* -- 페이지네이션 -- */
function Pagination({ page, pages, total, onChange }) {
  if (pages <= 1 && total === 0) return null;
  const nums = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 2) nums.push(i);
    else if (nums[nums.length - 1] !== '...') nums.push('...');
  }
  return (
    <div style={{ display: 'flex', gap: 4, justifyContent: 'center', alignItems: 'center', padding: '10px 0' }}>
      <AdminButton variant="secondary" disabled={page === 1} onClick={() => onChange(page - 1)}>◄</AdminButton>
      {nums.map((n, i) =>
        n === '...'
          ? <span key={i} style={{ padding: '0 4px', color: '#94a3b8', fontSize: 13 }}>…</span>
          : (
            <AdminButton
              key={n}
              variant={n === page ? "primary" : "secondary"}
              onClick={() => onChange(n)}
            >
              [{n}]
            </AdminButton>
          )
      )}
      <AdminButton variant="secondary" disabled={page === pages} onClick={() => onChange(page + 1)}>►</AdminButton>
    </div>
  );
}

/* -- 추모관 생성 모달 -- */
function CreateRoomModal({ item, onClose, onDone }) {
  const initialDeceased = resolveConsultationDeceasedName(item);
  const msgRoomTitle = parseConsultationMessageField(item, "추모관 이름");
  const msgBirth = parseConsultationMessageField(item, "생년월일");
  const msgDeath = parseConsultationMessageField(item, "기일");
  // 상담 데이터로 초기값 자동 설정
  const [deceasedName, setDeceasedName] = useState(initialDeceased);
  const [title,       setTitle]      = useState(
    msgRoomTitle
      || (initialDeceased ? `故 ${initialDeceased} 추모관` : (item.memorial_name ? `故 ${item.memorial_name} 추모관` : ''))
  );
  const [desc,        setDesc]       = useState(item.description || '');
  const [middleDesc,  setMiddleDesc] = useState(item.middle_description || '');
  const [birthDate,   setBirthDate]  = useState(msgBirth);
  const [deathDate,   setDeathDate]  = useState(msgDeath);
  const [photoUrl,    setPhotoUrl]   = useState(item.photo_url || '');   // 상담 사진 자동 연결
  const [videoUrl,    setVideoUrl]   = useState(
    String(item.video_url || '').trim()
    || parseConsultationMessageField(item, '영상 URL')
    || ''
  );
  const [working,     setWorking]    = useState(false);
  const [msg,         setMsg]        = useState('');
  // 회원 연결 (user_id 없을 때 login_id 검색)
  const [loginIdInput, setLoginIdInput] = useState(
    isConsultationMember(item) ? (item.user_login_id || '') : ''
  );
  const [resolvedUser, setResolvedUser] = useState(
    isConsultationMember(item)
      ? { id: item.user_id, login_id: item.user_login_id }
      : null
  );
  const [searching,   setSearching]  = useState(false);
  const [planQuota, setPlanQuota] = useState(null); // { planName, current, limit, remaining }

  const loadPlanQuota = async (userKey) => {
    if (!userKey) { setPlanQuota(null); return; }
    try {
      const summary = await apiFetch(`/api/admin/pricing/users/${encodeURIComponent(userKey)}`);
      const rooms = summary?.memorial_rooms || {};
      setPlanQuota({
        planCode: summary?.membership?.plan_code || 'FREE',
        planName: summary?.membership?.plan_name || '무료',
        current: Number(rooms.current || 0),
        limit: Number(rooms.limit || 1),
        remaining: rooms.remaining == null ? null : Number(rooms.remaining),
      });
    } catch {
      setPlanQuota(null);
    }
  };

  useEffect(() => {
    const key = resolvedUser?.login_id || resolvedUser?.id || item.user_login_id || item.user_id;
    if (key) loadPlanQuota(key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedUser?.id, resolvedUser?.login_id]);

  const handleSearchUser = async () => {
    if (!loginIdInput.trim()) return;
    setSearching(true); setMsg('');
    try {
      const res = await apiFetch(`/api/auth/users/by-login-id?login_id=${encodeURIComponent(loginIdInput.trim())}`);
      if (res && res.id) {
        if (isOperatorMemberId(res.login_id)) {
          setResolvedUser(null);
          setPlanQuota(null);
          setMsg('운영자·회사 계정은 신청자 회원으로 연결할 수 없습니다.');
        } else {
          setResolvedUser(res);
          setMsg('');
          await loadPlanQuota(res.login_id || res.id);
        }
      } else {
        setResolvedUser(null);
        setPlanQuota(null);
        setMsg('해당 login_id 회원을 찾을 수 없습니다.');
      }
    } catch {
      setResolvedUser(null);
      setPlanQuota(null);
      setMsg('회원 검색 실패. login_id를 확인해주세요.');
    } finally {
      setSearching(false);
    }
  };

  const handleCreate = async () => {
    if (!title.trim()) { setMsg('추모관 이름을 입력하세요.'); return; }
    const name = (deceasedName || '').trim();
    if (!name) {
      setMsg('고인 성함을 입력해 주세요.');
      return;
    }
    const loginId = (resolvedUser?.login_id || loginIdInput || item.user_login_id || '').trim();
    if (!loginId) {
      setMsg('회원 아이디(login_id)는 필수입니다. 아이디를 검색해 연결해 주세요.');
      return;
    }
    if (isOperatorMemberId(loginId)) {
      setMsg('운영자·회사 계정으로는 추모관을 개설할 수 없습니다. 신청자 회원 아이디를 연결해 주세요.');
      return;
    }
    if (!resolvedUser?.id && !item.user_id) {
      setMsg('회원 검색 후 연결이 필요합니다. login_id로 회원을 찾아 주세요.');
      return;
    }
    if (item.status === 'done') {
      setMsg('이미 추모방완료된 상담입니다. 새 추모관을 또 만들지 않습니다.');
      return;
    }
    if (planQuota && planQuota.remaining !== null && planQuota.remaining <= 0) {
      setMsg(
        `${planQuota.planName} 요금제 추모관 한도(${planQuota.limit}개)를 모두 사용 중입니다 ` +
        `(현재 ${planQuota.current}개). 기존 추모관을 정리하거나 요금제를 업그레이드해 주세요.`
      );
      return;
    }
    setWorking(true); setMsg('');
    try {
      const ownerId = resolvedUser?.id || item.user_id;
      // 같은 회원·같은 고인 이름으로 활성 추모관이 있으면 중복 생성 방지
      if (ownerId) {
        const existing = await apiFetch(
          `/api/memorial-rooms/?current_user_role=admin&memorial_name=${encodeURIComponent(name)}`
        );
        const rooms = Array.isArray(existing) ? existing : (existing?.items || existing?.rooms || []);
        const dup = rooms.find((r) => {
          if (Number(r.owner_user_id) !== Number(ownerId)) return false;
          const mn = String(r.memorial_name || '').replace(/^故\s*/, '').trim();
          const tn = String(r.title || '');
          return mn === name || mn.endsWith(name) || tn.includes(name);
        });
        if (dup) {
          setMsg(`이미 동일 고인 추모관이 있습니다 (id=${dup.id}, ${dup.title || dup.memorial_name}). 새로 만들지 않습니다.`);
          setWorking(false);
          return;
        }
      }

      const body = {
        title:              title.trim(),
        description:        desc.trim()       || undefined,
        middle_description: middleDesc.trim() || undefined,
        deceased_name:      name,
        memorial_name:      parseConsultationMessageField(item, "추모관 부제") || `故 ${name}`,
        deceased_birth_date: birthDate.trim() || undefined,
        deceased_death_date: deathDate.trim() || undefined,
        // PK 대신 login_id로 전달 → 서버에서 users.id FK 해석
        owner_login_id:     resolvedUser?.login_id || loginId,
        owner_user_id:      ownerId || undefined,
      };
      // 상담에서 올라온 영정사진 + 추모 영상(URL·파일) → 추모관 자동 연결
      if (photoUrl) body.image_url = photoUrl;
      const tributeVideo = String(videoUrl || '').trim();
      if (tributeVideo) body.deceased_video_url = tributeVideo;

      const newRoom = await apiFetch('/api/memorial-rooms/', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      // 상담 완료 처리 + 추모관 정보 전달 → 알림 이메일 트리거
      await apiFetch(`/api/consultations/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'done',
          admin_note: `추모관 생성 완료 (회원: ${resolvedUser?.login_id || loginId})`,
          room_id:    newRoom?.id    || null,
          room_title: newRoom?.title || title.trim(),
        }),
      });
      onDone();
    } catch (e) {
      setMsg('생성 실패: ' + e.message);
    } finally {
      setWorking(false);
    }
  };

  const inp = { width: '100%', boxSizing: 'border-box', padding: '10px 14px', borderRadius: 2, border: '1.5px solid #e2e8f0', fontSize: 14, outline: 'none', fontFamily: 'inherit' };

  return (
    <AdminDetailModalShell
      onClose={onClose}
      maxWidth={520}
      zIndex={1100}
      ariaLabelledBy="create-room-title"
      footer={(
        <>
          {msg && <div style={{ color: '#dc2626', fontSize: 13, marginBottom: 8 }}>{msg}</div>}
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={onClose} style={{ flex: 1, padding: '11px', borderRadius: 2, border: '1.5px solid #e2e8f0', background: '#fff', color: '#475569', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>취소</button>
            <button onClick={handleCreate} disabled={working || !resolvedUser?.login_id || planQuota?.remaining === 0}
              style={{ flex: 2, padding: '11px', borderRadius: 2, border: 'none', background: planQuota?.remaining === 0 ? '#94a3b8' : '#1c2a44', color: '#fff', fontSize: 14, fontWeight: 700, cursor: (working || !resolvedUser?.login_id || planQuota?.remaining === 0) ? 'not-allowed' : 'pointer', fontFamily: 'inherit', opacity: (working || !resolvedUser?.login_id || planQuota?.remaining === 0) ? 0.55 : 1 }}>
              {working ? '생성 중...' : planQuota?.remaining === 0 ? (
                '한도 초과 · 생성 불가'
              ) : (
                <AdminIconLabel Icon={Buildings} gap={6}>추모관 생성</AdminIconLabel>
              )}
            </button>
          </div>
        </>
      )}
    >
        <h2 id="create-room-title" className="admin-detail-modal__title">
          <AdminIconLabel Icon={Buildings} gap={8}>새 추모관 생성</AdminIconLabel>
        </h2>
        {/* 회원 연결 */}
        <div style={{ background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: 2, padding: '14px 16px', marginBottom: 14 }}>
          <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
            <AdminIconLabel Icon={User}>
              회원 연결 <span style={{ color: '#dc2626' }}>*필수 (login_id)</span>
            </AdminIconLabel>
          </p>
          {resolvedUser ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13, color: '#0369a1', background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 2, padding: '4px 12px', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle size={16} weight="regular" aria-hidden />
                <strong>{resolvedUser.login_id}</strong> (FK users.id={resolvedUser.id})
              </span>
              <button onClick={() => { setResolvedUser(null); setLoginIdInput(''); }}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 13 }}>변경</button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 6 }}>
              <input value={loginIdInput} onChange={e => setLoginIdInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSearchUser()}
                placeholder="회원 아이디(login_id) 필수"
                style={{ ...inp, flex: 1, padding: '8px 12px', fontSize: 13 }} />
              <button onClick={handleSearchUser} disabled={searching}
                style={{ padding: '8px 14px', borderRadius: 2, border: 'none', background: '#475569', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
                {searching ? '...' : '검색'}
              </button>
            </div>
          )}
          <p style={{ margin: '8px 0 0', fontSize: 12, color: '#64748b' }}>
            신청자: {item.name} · {item.phone} · {item.service_type}
            {!resolvedUser && <span style={{ color: '#dc2626', marginLeft: 8 }}>← 아이디 없는 회원은 연결할 수 없습니다</span>}
          </p>
          {planQuota && (
            <p style={{
              margin: '10px 0 0', fontSize: 12, fontWeight: 600,
              color: planQuota.remaining === 0 ? '#b91c1c' : '#0369a1',
              background: planQuota.remaining === 0 ? '#fef2f2' : '#f0f9ff',
              border: `1px solid ${planQuota.remaining === 0 ? '#fecaca' : '#bae6fd'}`,
              borderRadius: 2, padding: '8px 10px',
            }}>
              요금제: {planQuota.planName} · 추모관 {planQuota.current}/{planQuota.limit === 9999999 ? '무제한' : planQuota.limit}개
              {planQuota.remaining === 0
                ? ' — 한도 초과, 추가 생성 불가'
                : (planQuota.remaining != null ? ` · 남은 ${planQuota.remaining}개` : '')}
            </p>
          )}
        </div>

        {/* 상담 데이터 자동 반영 안내 */}
        {(item.photo_url || item.description || initialDeceased) && (
          <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 2, padding: '10px 14px', marginBottom: 14, fontSize: 12, color: '#166534', display: 'flex', alignItems: 'flex-start', gap: 6 }}>
            <CheckCircle size={16} weight="regular" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden />
            <span>상담 정보 자동 반영됨: {[initialDeceased && '고인성함', item.description && '소개문', item.middle_description && '추가설명', item.photo_url && '영정사진', videoUrl && '추모영상'].filter(Boolean).join(' · ')}</span>
          </div>
        )}

        {/* 영정사진 미리보기 */}
        {photoUrl && (
          <div style={{ marginBottom: 14, textAlign: 'center' }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 6, textAlign: 'left' }}>
              <AdminIconLabel Icon={Image}>영정사진 (자동 연결)</AdminIconLabel>
            </label>
            <img src={`https://api.erum2026.co.kr${photoUrl}`} alt={deceasedName.trim() ? `故 ${deceasedName.trim()}` : "영정"}
              style={{ maxHeight: 88, maxWidth: '100%', objectFit: 'contain', borderRadius: 2, border: '1.5px solid #e2e8f0' }} />
          </div>
        )}

        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 6, textAlign: 'left' }}>
            <AdminIconLabel Icon={FilmStrip}>추모 영상 (자동 연결)</AdminIconLabel>
          </label>
          {videoUrl && /^https?:\/\//i.test(videoUrl) && (
            <a href={videoUrl} target="_blank" rel="noreferrer"
              style={{ display: 'block', fontSize: 12, color: '#1d4ed8', wordBreak: 'break-all', marginBottom: 6 }}>
              {videoUrl}
            </a>
          )}
          {videoUrl && !/^https?:\/\//i.test(videoUrl) && (
            <video controls aria-label="상담 첨부 영상"
              style={{ width: '100%', maxHeight: 88, borderRadius: 2, border: '1.5px solid #e2e8f0', background: '#000', marginBottom: 6 }}>
              <source src={`https://api.erum2026.co.kr${videoUrl}`} />
            </video>
          )}
          <input
            value={videoUrl}
            onChange={e => setVideoUrl(e.target.value)}
            placeholder="https://youtube.com/... 또는 영상 주소"
            style={inp}
          />
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 6 }}>고인 성함 *</label>
          <input
            value={deceasedName}
            onChange={e => {
              const v = e.target.value;
              setDeceasedName(v);
              if (!title.trim() || title === `故 ${initialDeceased} 추모관` || title.startsWith('故 ')) {
                const n = v.trim();
                if (n) setTitle(`故 ${n} 추모관`);
              }
            }}
            placeholder="예: 홍길동"
            style={inp}
          />
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 6 }}>추모관 이름 *</label>
          <input value={title} onChange={e => setTitle(e.target.value)}
            placeholder="예: 故 홍길동 추모관" style={inp} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 6 }}>생년월일</label>
            <input value={birthDate} onChange={e => setBirthDate(e.target.value)}
              placeholder="YYYY-MM-DD" style={inp} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 6 }}>기일</label>
            <input value={deathDate} onChange={e => setDeathDate(e.target.value)}
              placeholder="YYYY-MM-DD" style={inp} />
          </div>
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 6 }}>고인 소개</label>
          <textarea value={desc} onChange={e => setDesc(e.target.value)}
            placeholder="고인에 대한 소개 문구를 입력하세요."
            style={{ ...inp, minHeight: 56, resize: 'vertical' }} />
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 6 }}>추가 설명</label>
          <textarea value={middleDesc} onChange={e => setMiddleDesc(e.target.value)}
            placeholder="추가 소개 문구 (선택)"
            style={{ ...inp, minHeight: 48, resize: 'vertical' }} />
        </div>
    </AdminDetailModalShell>
  );
}

/* -- 상세 모달 -- */
function DetailModal({ item, onClose, onSave, onDelete, onCreateRoom, onUpdated }) {
  const [note,      setNote]      = useState(item.admin_note || '');
  const [newStatus, setNewStatus] = useState(item.status);
  const [saving,    setSaving]    = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const isMember = isConsultationMember(item);
  const membershipRequired = needsMembership(item.service_type);

  useEffect(() => {
    setNote(item.admin_note || '');
    setNewStatus(item.status);
  }, [item]);

  useEffect(() => {
    setActionMsg('');
  }, [item.id]);

  const handleSave = async () => {
    setSaving(true);
    await onSave(item.id, newStatus, note);
    setSaving(false);
  };

  const handleMatchMember = async () => {
    setSaving(true); setActionMsg('');
    try {
      const res = await apiFetch(`/api/consultations/${item.id}/match-member`, { method: 'POST' });
      const next = sanitizeConsultationRecord(res?.consultation || item);
      onUpdated?.(next);
      setActionMsg(memberMatchMessage(next, res?.message));
    } catch (e) {
      setActionMsg(e.message || '회원가입 확인에 실패했습니다.');
    } finally { setSaving(false); }
  };

  const handleSignupInvite = async () => {
    if (isMember) {
      setActionMsg(`신청자 회원(${item.user_login_id})이 확인되었습니다. 회원가입 안내는 보내지 않습니다. ③사용승인을 진행해 주세요.`);
      return;
    }
    if (!window.confirm('미가입 신청자에게 회원가입 안내 메일과 문자를 발송할까요?')) return;
    setSaving(true); setActionMsg('');
    try {
      const res = await apiFetch(`/api/consultations/${item.id}/signup-invite`, { method: 'POST' });
      const next = sanitizeConsultationRecord(res?.consultation || item);
      onUpdated?.(next);
      setActionMsg(inviteResultMessage(next, res));
    } catch (e) {
      setActionMsg(e.message || '안내 발송에 실패했습니다.');
    } finally { setSaving(false); }
  };

  const handleApprove = async () => {
    if (membershipRequired && !isMember) {
      setActionMsg('회원가입이 확인되지 않았습니다. 먼저 회원가입 확인을 해 주세요.');
      return;
    }
    setSaving(true);
    await onSave(item.id, 'approved', note || '사용승인 완료');
    setSaving(false);
  };

  const canCreateRoom = membershipRequired && isMember && item.status === 'approved';

  // message에서 고인성함·관계 파싱
  const deceasedNameResolved = resolveConsultationDeceasedName(item);
  const relationMatch  = item.message?.match(/관계: (.+)/);
  const msgBody = item.message?.replace(/고인\s*성함\s*[:：]\s*.+\n?/, '').replace(/관계: .+\n?/, '').replace(/문의 내용:\n?/, '').trim();

  return (
    <AdminDetailModalShell onClose={onClose} maxWidth={540} ariaLabelledBy="consult-detail-title">
        <h2 id="consult-detail-title" className="admin-detail-modal__title">{item.name} 님 상담 상세</h2>

        {/* 회원 연결 상태 — 업무 순서 */}
        <div style={{ background: !membershipRequired ? '#f8fafc' : (isMember ? '#f0f9ff' : '#fff7ed'), border: `1px solid ${!membershipRequired ? '#e2e8f0' : (isMember ? '#bae6fd' : '#fed7aa')}`, borderRadius: 2, padding: '10px 14px', marginBottom: 16, fontSize: 13 }}>
          {!membershipRequired
            ? (
              <span style={{ color: '#475569' }}>
                <AdminIconLabel Icon={User}>가입 불필요 — 일반 상담은 회원가입 없이 처리합니다</AdminIconLabel>
              </span>
            )
            : (
              <>
                <p style={{ margin: '0 0 8px', fontWeight: 700, color: '#0f172a' }}>추모관 개설 순서</p>
                <ol style={{ margin: 0, paddingLeft: 18, color: '#334155', lineHeight: 1.7 }}>
                  <li style={{ fontWeight: !isMember ? 700 : 400, color: !isMember ? '#9a3412' : '#334155' }}>
                    <strong>1. 회원가입 확인</strong>
                    {' — '}
                    {isMember
                      ? <>신청자 회원 <strong>{item.user_login_id}</strong> 확인됨</>
                      : '아직 신청자 회원이 아닙니다 (운영자 계정은 회원 아님)'}
                  </li>
                  <li style={{ fontWeight: !isMember ? 700 : 400, color: !isMember ? '#9a3412' : '#334155' }}>
                    <strong>2. 회원가입 안내</strong>
                    {' — '}
                    {isMember ? '안내 불필요 (신청자 가입 확인)' : '미가입이면 메일·SMS 발송'}
                  </li>
                  <li style={{ fontWeight: isMember && item.status !== 'approved' && item.status !== 'done' ? 700 : 400 }}>
                    <strong>3. 사용승인</strong> — 신청자 회원 확인 후에만
                  </li>
                  <li>
                    <strong>4. 추모관 개설</strong> — 사용승인 후
                  </li>
                </ol>
              </>
            )
          }
          {membershipRequired && (
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button type="button" onClick={handleMatchMember} disabled={saving}
              style={{ padding: '7px 12px', borderRadius: 2, border: '1.5px solid #bae6fd', background: '#fff', color: '#0369a1', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
              1. 회원가입 확인
            </button>
            <button type="button" onClick={handleSignupInvite} disabled={saving || isMember}
              title={isMember ? '신청자 회원이 확인되어 안내를 보내지 않습니다' : '미가입 신청자에게 안내를 보냅니다'}
              style={{ padding: '7px 12px', borderRadius: 2, border: '1.5px solid #fdba74', background: isMember ? '#f8fafc' : '#fff7ed', color: isMember ? '#94a3b8' : '#9a3412', fontSize: 12, fontWeight: 700, cursor: isMember ? 'default' : 'pointer' }}>
              2. 회원가입 안내 메일·SMS
            </button>
          </div>
          )}
          {actionMsg && (
            <p style={{ margin: '8px 0 0', fontSize: 12, color: '#334155' }}>{actionMsg}</p>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '8px 12px', marginBottom: 16 }}>
          {[
            { Icon: Phone, label: '연락처', value: item.phone || '-' },
            { Icon: Envelope, label: '이메일', value: item.email || '-' },
            { Icon: Folder, label: '서비스', value: item.service_type },
            { Icon: Flower, label: '고인성함', value: deceasedNameResolved || '-' },
            { Icon: Heart, label: '관계', value: relationMatch ? relationMatch[1].trim() : '-' },
            { Icon: Calendar, label: '접수일', value: new Date(item.created_at).toLocaleString('ko-KR') },
          ].map(({ Icon, label, value }) => (
            <React.Fragment key={label}>
              <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>
                <AdminIconLabel Icon={Icon}>{label}</AdminIconLabel>
              </span>
              <span style={{ fontSize: 14, color: '#1e293b' }}>{value}</span>
            </React.Fragment>
          ))}
        </div>

        {/* 추모관 소개 / 추가 설명 */}
        {item.description && (
          <>
            <SectionTitle Icon={BookOpen}>추모관 소개</SectionTitle>
            <div style={{ background: '#f8fafc', borderRadius: 2, padding: '10px 14px', fontSize: 14, color: '#334155', lineHeight: 1.7, border: '1px solid #e2e8f0', whiteSpace: 'pre-wrap' }}>{item.description}</div>
          </>
        )}
        {item.middle_description && (
          <>
            <SectionTitle Icon={NotePencil}>추가 설명</SectionTitle>
            <div style={{ background: '#f8fafc', borderRadius: 2, padding: '10px 14px', fontSize: 14, color: '#334155', lineHeight: 1.7, border: '1px solid #e2e8f0', whiteSpace: 'pre-wrap' }}>{item.middle_description}</div>
          </>
        )}

        {/* 영정사진 / 영상 */}
        {(item.photo_url || item.video_url) && (
          <div style={{ display: 'grid', gridTemplateColumns: item.photo_url && item.video_url ? '1fr 1fr' : '1fr', gap: 12, margin: '14px 0' }}>
            {item.photo_url && (
              <div>
                <SectionTitle Icon={Image}>영정사진</SectionTitle>
                <img src={`https://api.erum2026.co.kr${item.photo_url}`} alt={deceasedNameResolved ? `故 ${deceasedNameResolved}` : "영정"}
                  style={{ width: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 2, border: '1.5px solid #e2e8f0', background: '#f8fafc' }} />
                <a href={`https://api.erum2026.co.kr${item.photo_url}`} target="_blank" rel="noreferrer"
                  style={{ display: 'block', fontSize: 11, color: '#3b82f6', marginTop: 4, textDecoration: 'none' }}>↗ 원본 보기</a>
              </div>
            )}
            {item.video_url && (
              <div>
                <SectionTitle Icon={FilmStrip}>영상</SectionTitle>
                {/^https?:\/\//i.test(item.video_url) ? (
                  <>
                    <a href={item.video_url} target="_blank" rel="noreferrer"
                      style={{ display: 'block', fontSize: 13, color: '#1d4ed8', wordBreak: 'break-all', lineHeight: 1.5 }}>
                      {item.video_url}
                    </a>
                    <p style={{ margin: '6px 0 0', fontSize: 11, color: '#94a3b8' }}>외부 URL 등록</p>
                  </>
                ) : (
                  <>
                    <video controls aria-label="상담 첨부 영상" style={{ width: '100%', maxHeight: 200, borderRadius: 2, border: '1.5px solid #e2e8f0', background: '#000' }}>
                      <source src={`https://api.erum2026.co.kr${item.video_url}`} />
                    </video>
                    <a href={`https://api.erum2026.co.kr${item.video_url}`} target="_blank" rel="noreferrer"
                      style={{ display: 'block', fontSize: 11, color: '#3b82f6', marginTop: 4, textDecoration: 'none' }}>↗ 원본 다운로드</a>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {msgBody && (
          <>
            <SectionTitle Icon={ChatCircle}>문의 내용</SectionTitle>
            <div style={{ background: '#f8fafc', borderRadius: 2, padding: '12px 14px', fontSize: 14, color: '#334155', lineHeight: 1.7, border: '1px solid #e2e8f0', whiteSpace: 'pre-wrap' }}>{msgBody}</div>
          </>
        )}

        <SectionTitle Icon={Bookmark}>처리 상태</SectionTitle>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {Object.entries(STATUS_INFO).map(([key, info]) => (
            <button key={key} onClick={() => setNewStatus(key)}
              style={{ padding: '7px 14px', borderRadius: 2, border: `1.5px solid ${info.border}`, background: newStatus === key ? info.bg : '#fff', color: newStatus === key ? info.color : '#94a3b8', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
              {info.label}
            </button>
          ))}
        </div>

        <SectionTitle Icon={NotePencil}>관리자 메모</SectionTitle>
        <textarea value={note} onChange={e => setNote(e.target.value)} placeholder="처리 내용, 전화 결과 등..."
          style={{ width: '100%', minHeight: 80, padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 2, fontSize: 14, fontFamily: 'inherit', resize: 'vertical', outline: 'none', boxSizing: 'border-box' }} />

        {/* 업무 프로세스 안내 */}
        <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 2, padding: '10px 14px', marginTop: 14, fontSize: 12, color: '#0369a1', lineHeight: 1.6, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
          <Lightbulb size={16} weight="regular" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden />
          <span>
            <strong>이용순서:</strong> {membershipRequired
              ? '1.회원가입 확인 → 2.미가입이면 안내 메일·SMS → 3.가입 후 다시 확인 → 4.사용승인 → 5.추모관 개설'
              : '접수 → 상담 처리 → ③사용승인 또는 완료 처리. 이 항목은 회원가입이 필요하지 않습니다.'}
            <br />일반 문의만 처리할 경우 <strong>[완료 처리]</strong>로 알림을 보낼 수 있습니다.
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
          <button onClick={handleSave} disabled={saving}
            style={{ flex: 1, minWidth: 100, padding: '10px', borderRadius: 2, border: 'none', background: '#1c2a44', color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
            {saving ? '저장 중...' : <AdminIconLabel Icon={FloppyDisk}>저장</AdminIconLabel>}
          </button>
          <button onClick={handleApprove}
            disabled={saving || item.status === 'approved' || item.status === 'done'}
            style={{ flex: 1, minWidth: 120, padding: '10px', borderRadius: 2, border: 'none', background: (item.status === 'approved' || item.status === 'done') ? '#e0e7ff' : '#4f46e5', color: (item.status === 'approved' || item.status === 'done') ? '#3730a3' : '#fff', fontSize: 14, fontWeight: 700, cursor: (item.status === 'approved' || item.status === 'done') ? 'default' : 'pointer' }}>
            {(item.status === 'approved' || item.status === 'done') ? '③ 사용승인됨' : '③ 사용승인'}
          </button>
          <button onClick={async () => { setSaving(true); await onSave(item.id, 'done', note || '문의 처리 완료'); setSaving(false); onClose(); }}
            disabled={saving || item.status === 'done'}
            style={{ flex: 1, minWidth: 120, padding: '10px', borderRadius: 2, border: 'none', background: item.status === 'done' ? '#d1fae5' : '#059669', color: item.status === 'done' ? '#065f46' : '#fff', fontSize: 14, fontWeight: 700, cursor: item.status === 'done' ? 'default' : 'pointer' }}>
            {item.status === 'done' ? (
              <AdminIconLabel Icon={CheckCircle}>완료됨</AdminIconLabel>
            ) : (
              <AdminIconLabel Icon={CheckCircle}>완료 처리 + 알림</AdminIconLabel>
            )}
          </button>
          {membershipRequired && (
          <button
            onClick={() => onCreateRoom(item)}
            disabled={!canCreateRoom}
            title={!isMember
              ? '회원가입 확인 후 사용승인한 다음 추모관을 개설할 수 있습니다'
              : (item.status === 'done'
                ? '이미 추모관이 생성된 상담입니다'
                : (item.status !== 'approved' ? '사용승인 후 추모관을 개설할 수 있습니다' : '이 상담으로 추모관 1개 생성'))}
            style={{
              flex: 1, minWidth: 120, padding: '10px', borderRadius: 2,
              border: `1.5px solid ${!canCreateRoom || item.status === 'done' ? '#d1d5db' : '#c7a65b'}`,
              background: item.status === 'done' ? '#f3f4f6' : (!canCreateRoom ? '#f8fafc' : '#fefce8'),
              color: !canCreateRoom || item.status === 'done' ? '#9ca3af' : '#92400e',
              fontSize: 14, fontWeight: 700,
              cursor: !canCreateRoom ? 'default' : 'pointer',
            }}
          >
            <AdminIconLabel Icon={Buildings}>
              {item.status === 'done' ? '추모관 생성됨' : '추모관 개설'}
            </AdminIconLabel>
          </button>
          )}
          <button onClick={() => onDelete(item)}
            style={{ padding: '10px 18px', borderRadius: 2, border: '1.5px solid #fca5a5', background: '#fff', color: '#dc2626', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
            <AdminIconLabel Icon={Trash}>삭제</AdminIconLabel>
          </button>
        </div>
    </AdminDetailModalShell>
  );
}

const SERVICE_TYPES = [
  "온라인 추모관 개설",
  "부고 공유 및 장례 일정 안내",
  "봉안당/납골당 분양 상담",
  "키오스크 도입 문의",
  "기타 문의",
  "온라인 제사 서비스",
  "영상 추모 서비스",
  "키오스크 추모 서비스",
];

export default function ConsultationAdminPage() {
  const [items,        setItems]        = useState([]);
  const [total,        setTotal]        = useState(0);
  const [pages,        setPages]        = useState(1);
  const [page,         setPage]         = useState(1);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');
  const [selected,     setSelected]     = useState(null);
  const [createTarget, setCreateTarget] = useState(null); // 추모관 생성 대상

  const [status,      setStatus]      = useState('');
  const [serviceType, setServiceType] = useState('');
  const [keyword,     setKeyword]     = useState('');
  const [nameQ,       setNameQ]       = useState('');
  const [authorQ,     setAuthorQ]     = useState('');
  const [dateFrom,    setDateFrom]    = useState('');
  const [dateTo,      setDateTo]      = useState('');
  const [datePreset,  setDatePreset]  = useState('');
  const [applied,     setApplied]     = useState({
    status: '', service_type: '', q: '', name: '', author: '', date_from: '', date_to: '',
  });

  const { sortKey, sortDir, toggleSort, sortedRows } = useTableSort(
    items,
    CONSULT_SORT_COLUMNS,
    { defaultKey: 'created_at', defaultDir: 'desc' }
  );

  const load = useCallback(async (p = 1, filters = applied, silent = false) => {
    if (!silent) { setLoading(true); setError(''); }
    try {
      const params = new URLSearchParams({ page: String(p), size: String(PAGE_SIZE) });
      if (filters.status) params.set('status', filters.status);
      if (filters.service_type) params.set('service_type', filters.service_type);
      if (filters.q) params.set('q', filters.q);
      if (filters.name) params.set('name', filters.name);
      if (filters.author) params.set('author', filters.author);
      if (filters.date_from) params.set('date_from', filters.date_from);
      if (filters.date_to) params.set('date_to', filters.date_to);
      const data = await apiFetch(`/api/consultations/?${params}`);
      const nextItems = (data.items || []).map(sanitizeConsultationRecord);
      setItems(nextItems);
      setTotal(data.total || 0);
      setPages(data.pages || 1);
      setPage(p);
      setSelected((prev) => {
        if (!prev) return prev;
        const found = nextItems.find((i) => i.id === prev.id);
        return found ? found : sanitizeConsultationRecord(prev);
      });
    } catch (e) {
      const msg = e.message || '';
      if (msg.includes('401') || msg.includes('403')) {
        setError('로그인이 만료되었습니다. 페이지를 새로고침(F5) 후 다시 로그인해 주세요.');
      } else if (!silent) {
        setError('불러오기 실패: ' + msg);
      }
    }
    finally { if (!silent) setLoading(false); }
  }, [applied]);

  useEffect(() => { load(1, applied); }, [load, applied]);

  useEffect(() => {
    const timer = window.setInterval(() => { load(page, applied, true); }, 20000);
    return () => window.clearInterval(timer);
  }, [load, page, applied]);

  const applyFilters = (from, to) => {
    setApplied({
      status,
      service_type: serviceType,
      q: keyword.trim(),
      name: nameQ.trim(),
      author: authorQ.trim(),
      date_from: from,
      date_to: to,
    });
  };

  const handleSearch = (e) => {
    e?.preventDefault?.();
    applyFilters(dateFrom, dateTo);
  };

  const handlePreset = (key) => {
    const { from, to } = rangeForAdminPreset(key);
    setDatePreset(key);
    setDateFrom(from);
    setDateTo(to);
    applyFilters(from, to);
  };

  const handleReset = () => {
    setStatus('');
    setServiceType('');
    setKeyword('');
    setNameQ('');
    setAuthorQ('');
    setDateFrom('');
    setDateTo('');
    setDatePreset('');
  };

  const handleSave = async (id, nextStatus, note) => {
    try {
      const updated = sanitizeConsultationRecord(await apiFetch(`/api/consultations/${id}`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus, admin_note: note }) }));
      setItems(prev => prev.map(i => i.id === updated.id ? updated : i));
      setSelected(updated);
    } catch (e) { alert('저장 실패: ' + e.message); }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`"${item.name}" 님의 상담을 삭제하시겠습니까?`)) return;
    try {
      await apiFetch(`/api/consultations/${item.id}`, { method: 'DELETE' });
      setItems(prev => prev.filter(i => i.id !== item.id));
      setTotal(t => t - 1);
      setSelected(null);
    } catch (e) { alert('삭제 실패: ' + e.message); }
  };

  const handleRoomCreated = () => {
    setCreateTarget(null);
    setSelected(null);
    load(page, applied);
  };

  return (
    <AdminPage
      variant="navy"
      className="admin-consult-page"
      title="상담·이용신청 관리"
      sub="온라인 추모관 개설만 회원가입이 필요합니다. 그 외 상담은 가입 없이 처리합니다."
    >
      <AdminDashPeriodBar
        activePreset={datePreset}
        onPreset={handlePreset}
        dateFrom={dateFrom}
        dateTo={dateTo}
        onDateFromChange={(v) => { setDatePreset(""); setDateFrom(v); }}
        onDateToChange={(v) => { setDatePreset(""); setDateTo(v); }}
        onSearch={handleSearch}
        onRefresh={() => load(page, applied)}
        extraLead={
          <label className="admin-period-search__kw">
            <span className="admin-period-search__kw-phrase">상태</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">전체</option>
              {Object.entries(STATUS_INFO).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </label>
        }
        extra={
          <>
            <label>
              신청자 이름
              <input value={nameQ} onChange={(e) => setNameQ(e.target.value)} placeholder="전체" />
            </label>
            <label>
              문의유형
              <select value={serviceType} onChange={(e) => setServiceType(e.target.value)}>
                <option value="">전체</option>
                {SERVICE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              작성자 연락처
              <input value={authorQ} onChange={(e) => setAuthorQ(e.target.value)} placeholder="전체" />
            </label>
          </>
        }
        extraTail={
          <label className="admin-period-search__kw">
            <span className="admin-period-search__kw-phrase">키워드 검색</span>
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="예: 추모관 → 포함 글 검색"
            />
          </label>
        }
        extraActions={
          <AdminButton type="button" variant="secondary" onClick={handleReset}>
            초기화
          </AdminButton>
        }
      />

      {error ? <AdminErrorBanner>{error}</AdminErrorBanner> : null}

      <AdminSection
        title="접수 목록"
        Icon={ClipboardText}
        count={total}
        className="admin-list-section admin-consult-results"
        style={{ flex: 1, minHeight: 320, display: 'flex', flexDirection: 'column' }}
        action={(
          <AdminExcelDownload
            name="상담접수"
            columns={[
              { key: "id", label: "순번" },
              {
                key: "user_login_id",
                label: "회원가입여부",
                exportValue: (r) => (
                  needsMembership(r.service_type)
                    ? (isConsultationMember(r) ? `가입 · ${r.user_login_id || ''}` : "미가입")
                    : "해당없음"
                ),
              },
              { key: "name", label: "이름" },
              { key: "phone", label: "연락처" },
              { key: "email", label: "이메일" },
              { key: "service_type", label: "문의유형" },
              {
                key: "status",
                label: "상태",
                exportValue: (r) => STATUS_INFO[r.status]?.label || r.status || "",
              },
              { key: "created_at", label: "접수일" },
            ]}
            data={sortedRows}
          />
        )}
      >
        <AdminDataTable caption="상담 접수 목록" style={{ flex: 1, minHeight: 0, marginBottom: 0 }}>
          <thead>
            <tr>
              {[
                { key: 'id', label: '순번' },
                { key: 'user_login_id', label: '회원가입여부' },
                { key: 'name', label: '이름' },
                { key: 'phone', label: '연락처' },
                { key: 'email', label: '이메일' },
                { key: 'service_type', label: '문의유형' },
                { key: 'status', label: '상태' },
                { key: 'created_at', label: '접수일' },
                { key: 'detail', label: '상세', sortable: false },
              ].map((col) => (
                <AdminSortableTh
                  key={col.key}
                  label={col.label}
                  sortKey={col.key}
                  activeKey={sortKey}
                  sortDir={sortDir}
                  onSort={toggleSort}
                  sortable={col.sortable !== false}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="admin-cell-center">
                  <AdminEmptyState title="불러오는 중..." />
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={9} className="admin-cell-center">
                  <AdminEmptyState title="검색 결과가 없습니다." />
                </td>
              </tr>
            ) : sortedRows.map((item, idx) => {
              const rowNum = (page - 1) * PAGE_SIZE + idx + 1;
              const statusMeta = STATUS_INFO[item.status];
              return (
                <tr key={item.id}>
                  <td className="admin-cell-center">{rowNum}</td>
                  <td className="admin-cell-left">
                    {needsMembership(item.service_type)
                      ? (isConsultationMember(item)
                        ? (
                          <AdminBadge tone="success">
                            <AdminIconLabel Icon={User}>가입 · {item.user_login_id}</AdminIconLabel>
                          </AdminBadge>
                        )
                        : <span style={{ color: '#c2410c', fontSize: 12, fontWeight: 700 }}>미가입</span>)
                      : <span style={{ color: '#64748b', fontSize: 12, fontWeight: 600 }}>해당없음</span>
                    }
                  </td>
                  <td className="admin-cell-center" style={{ fontWeight: 700 }}>{item.name}</td>
                  <td className="admin-cell-center">{item.phone}</td>
                  <td className="admin-cell-left" style={{ color: item.email ? undefined : 'var(--eruso-ink-300)' }}>
                    {item.email || '-'}
                  </td>
                  <td className="admin-cell-left">{item.service_type}</td>
                  <td className="admin-cell-center">
                    <AdminBadge tone={statusMeta?.tone || 'neutral'}>
                      {statusMeta?.label || item.status}
                    </AdminBadge>
                  </td>
                  <td className="admin-cell-center">{new Date(item.created_at).toLocaleDateString('ko-KR')}</td>
                  <td className="admin-cell-center">
                    <AdminButton type="button" variant="secondary" onClick={() => setSelected(item)}>
                      보기
                    </AdminButton>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </AdminDataTable>
        <div style={{ flexShrink: 0 }}>
          <Pagination page={page} pages={pages} total={total} onChange={p => load(p, applied)} />
        </div>
      </AdminSection>

      {selected && (
        <DetailModal
          item={selected}
          onClose={() => setSelected(null)}
          onSave={handleSave}
          onUpdated={(updated) => {
            const next = sanitizeConsultationRecord(updated);
            setItems(prev => prev.map(i => i.id === next.id ? next : i));
            setSelected(next);
          }}
          onDelete={handleDelete}
          onCreateRoom={(item) => { setCreateTarget(item); setSelected(null); }}
        />
      )}

      {createTarget && (
        <CreateRoomModal
          item={createTarget}
          onClose={() => setCreateTarget(null)}
          onDone={handleRoomCreated}
        />
      )}
    </AdminPage>
  );
}
