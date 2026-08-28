/**
 * src/components/UsageGateModal.js
 *
 * 사용량 한도 게이트 확인 모달 (웹)
 *
 * 사용법:
 *   import UsageGateModal from '../components/UsageGateModal';
 *   import { callGate } from '../api/usageGate';
 *
 *   // 사진 업로드 전
 *   const ok = await callGate({
 *     roomId,
 *     action: 'photo',
 *     onUpgrade: () => navigate('/pricing'),
 *     onCharge: () => navigate('/points'),
 *   });
 *   if (ok) doActualUpload();
 *
 * callGate 내부에서:
 *   1차 POST /v1/memorials/{id}/photos/gate confirm=false
 *   → 200: 무료 허용, 바로 true 반환
 *   → 402: UsageGateModal 모달 표시
 *        사용자가 "계속" 클릭 → 2차 confirm=true 재요청
 *          → 200: 포인트 차감, true 반환
 *          → 422: 포인트 부족 안내
 *   → 403: 요금제 업그레이드 안내
 *
 * ❌ DO NOT: 프론트에서만 한도 체크 (서버 검증 필수)
 * ❌ DO NOT: confirm=true 없이 자동 차감
 */

import React, { useState } from 'react';
import API from '../api';

// ── 스타일 (인라인, CSS Variables 사용) ─────────────────────
const T = {
  navy900: 'var(--eruso-navy-900, #0B1E3D)',
  navy800: 'var(--eruso-navy-800, #132A52)',
  gold600: 'var(--eruso-gold-600, #C7A65B)',
  gold400: 'var(--eruso-gold-400, #DEC07A)',
  cream50: 'var(--eruso-cream-50, #FAF8F5)',
  ink900:  'var(--eruso-ink-900, #1F2937)',
  ink700:  'var(--eruso-ink-700, #374151)',
  ink500:  'var(--eruso-ink-500, #6B7280)',
  danger:  'var(--eruso-danger, #DC2626)',
  success: 'var(--eruso-success, #16A34A)',
};

// ── API 헬퍼 ─────────────────────────────────────────────────
const GATE_ENDPOINTS = {
  photo:     (roomId) => `/v1/memorials/${roomId}/photos/gate`,
  guestbook: (roomId) => `/v1/memorials/${roomId}/guestbook/gate`,
  memorial:  () => `/v1/memorial/gate/create`,
};

/**
 * callGate — 사용량 게이트 호출 (모달 없음, pure async)
 * React 컴포넌트 외부에서 사용 시 showModal 콜백 주입 필요.
 *
 * @param {object} opts
 * @param {number}   opts.roomId
 * @param {'photo'|'guestbook'|'memorial'} opts.action
 * @param {function} opts.showModal - ({detail, onConfirm, onCancel}) => void
 * @param {function} [opts.onUpgrade] - 403 시 호출
 * @param {function} [opts.onCharge]  - 422 시 호출
 * @returns {Promise<boolean>} 진행 가능 여부
 */
export async function callGate({ roomId, action, showModal, onUpgrade, onCharge }) {
  const endpoint = GATE_ENDPOINTS[action]?.(roomId);
  if (!endpoint) throw new Error(`알 수 없는 action: ${action}`);

  // 1차 요청 (confirm=false)
  try {
    await API.post(endpoint, { confirm: false });
    return true; // 한도 이내, 바로 진행
  } catch (err) {
    const status = err.response?.status;
    const detail = err.response?.data?.detail;

    if (status === 402) {
      // 포인트 차감 확인 모달
      return new Promise((resolve) => {
        showModal({
          type: 'confirm',
          action,
          detail,
          onConfirm: async () => {
            try {
              await API.post(endpoint, { confirm: true });
              resolve(true);
            } catch (err2) {
              const s2 = err2.response?.status;
              const d2 = err2.response?.data?.detail;
              if (s2 === 422) {
                // 포인트 부족
                showModal({ type: 'insufficient', detail: d2, onConfirm: () => { onCharge?.(); resolve(false); }, onCancel: () => resolve(false) });
              } else {
                showModal({ type: 'error', message: d2?.message || '오류가 발생했습니다.', onConfirm: () => resolve(false), onCancel: () => resolve(false) });
              }
            }
          },
          onCancel: () => resolve(false),
        });
      });
    }

    if (status === 403) {
      // 요금제 한도 초과
      showModal({ type: 'upgrade', detail, onConfirm: () => { onUpgrade?.(); }, onCancel: () => {} });
      return false;
    }

    // 기타 오류
    showModal({ type: 'error', message: detail?.message || '서버 오류가 발생했습니다.', onConfirm: () => {}, onCancel: () => {} });
    return false;
  }
}


// ── UsageGateModal 컴포넌트 ───────────────────────────────────
/**
 * UsageGateModal — callGate와 함께 사용하는 모달 UI 컴포넌트.
 *
 * 부모 컴포넌트에서:
 *   const [gateModal, setGateModal] = useState(null);
 *
 *   const ok = await callGate({
 *     roomId, action: 'photo',
 *     showModal: (opts) => setGateModal(opts),
 *     onUpgrade: () => navigate('/pricing'),
 *     onCharge:  () => navigate('/points'),
 *   });
 *   if (ok) doUpload();
 *
 *   // JSX에 추가
 *   {gateModal && (
 *     <UsageGateModal
 *       {...gateModal}
 *       onClose={() => setGateModal(null)}
 *     />
 *   )}
 */
export default function UsageGateModal({ type, detail, action, message, onConfirm, onCancel, onClose }) {
  const [loading, setLoading] = useState(false);

  const handleConfirm = async () => {
    setLoading(true);
    try { await onConfirm?.(); } finally { setLoading(false); onClose?.(); }
  };
  const handleCancel = () => { onCancel?.(); onClose?.(); };

  const ACTION_LABEL = { photo: '사진', guestbook: '방명록', memorial: '추모관' };
  const label = ACTION_LABEL[action] || '항목';

  // ── 402: 포인트 차감 확인 ─────────────────────────────────
  if (type === 'confirm') {
    const cost    = detail?.cost    ?? 0;
    const balance = detail?.balance ?? 0;
    const msg     = detail?.message ?? `${label} 한도를 초과했습니다.`;

    return (
      <ModalOverlay>
        <ModalCard>
          <ModalIcon color={T.gold600}>💡</ModalIcon>
          <h2 style={styles.title}>{label} 추가 사용</h2>
          <p style={styles.body}>{msg}</p>
          <div style={styles.costBox}>
            <span style={styles.costLabel}>차감 예정</span>
            <span style={styles.costValue}>{cost.toLocaleString('ko-KR')}P</span>
          </div>
          <div style={styles.balanceRow}>
            <span style={styles.balanceLabel}>현재 잔액</span>
            <span style={styles.balanceValue}>{balance.toLocaleString('ko-KR')}P</span>
          </div>
          <div style={styles.btnRow}>
            <button style={styles.btnSecondary} onClick={handleCancel} disabled={loading}>
              취소
            </button>
            <button style={styles.btnPrimary} onClick={handleConfirm} disabled={loading}>
              {loading ? '처리 중…' : `계속 (${cost}P 차감)`}
            </button>
          </div>
        </ModalCard>
      </ModalOverlay>
    );
  }

  // ── 422: 포인트 부족 ──────────────────────────────────────
  if (type === 'insufficient') {
    const balance  = detail?.balance  ?? 0;
    const required = detail?.required ?? 0;

    return (
      <ModalOverlay>
        <ModalCard>
          <ModalIcon color={T.danger}>⚠</ModalIcon>
          <h2 style={styles.title}>포인트가 부족합니다</h2>
          <p style={styles.body}>
            현재 잔액 <b>{balance.toLocaleString('ko-KR')}P</b>으로는<br />
            {required.toLocaleString('ko-KR')}P가 필요한 작업을 수행할 수 없습니다.
          </p>
          <div style={styles.btnRow}>
            <button style={styles.btnSecondary} onClick={handleCancel}>
              닫기
            </button>
            <button style={{ ...styles.btnPrimary, background: T.gold600 }} onClick={handleConfirm}>
              포인트 충전하기
            </button>
          </div>
        </ModalCard>
      </ModalOverlay>
    );
  }

  // ── 403: 요금제 업그레이드 / 구독 만료 ───────────────────
  if (type === 'upgrade') {
    const expired = detail?.code === 'SUBSCRIPTION_EXPIRED' || detail?.upgrade_required;
    const limit   = detail?.limit   ?? 0;
    const current = detail?.current ?? 0;
    const plan    = detail?.plan_code ?? 'FREE';
    const bodyMsg = expired
      ? (detail?.message
        || '무료 체험(또는 이용권)이 종료되었습니다. 추모관 정보는 유지되며, 사진 등록 등 이용은 유료 요금제로 전환해 주세요.')
      : (
        <>
          현재 {plan} 요금제에서 {label}은 최대 <b>{limit.toLocaleString('ko-KR')}개</b>까지 이용 가능합니다.<br />
          (현재 {current.toLocaleString('ko-KR')}개 사용 중)
        </>
      );

    return (
      <ModalOverlay>
        <ModalCard>
          <ModalIcon color={T.navy800}>🔒</ModalIcon>
          <h2 style={styles.title}>{expired ? '이용권 만료' : '요금제 한도 초과'}</h2>
          <p style={styles.body}>{bodyMsg}</p>
          {!expired && (
            <p style={{ ...styles.body, color: T.ink500, fontSize: 13 }}>
              요금제를 업그레이드하면 더 많은 {label}을 등록하실 수 있습니다.
            </p>
          )}
          <div style={styles.btnRow}>
            <button style={styles.btnSecondary} onClick={handleCancel}>
              닫기
            </button>
            <button style={{ ...styles.btnPrimary, background: T.navy900 }} onClick={handleConfirm}>
              요금제 보기
            </button>
          </div>
        </ModalCard>
      </ModalOverlay>
    );
  }

  // ── 기타 에러 ─────────────────────────────────────────────
  return (
    <ModalOverlay>
      <ModalCard>
        <ModalIcon color={T.danger}>!</ModalIcon>
        <h2 style={styles.title}>오류</h2>
        <p style={styles.body}>{message || '알 수 없는 오류가 발생했습니다.'}</p>
        <div style={styles.btnRow}>
          <button style={styles.btnPrimary} onClick={handleConfirm}>확인</button>
        </div>
      </ModalCard>
    </ModalOverlay>
  );
}

// ── 서브 컴포넌트 ─────────────────────────────────────────────
function ModalOverlay({ children }) {
  return (
    <div style={styles.overlay} role="dialog" aria-modal="true">
      {children}
    </div>
  );
}
function ModalCard({ children }) {
  return <div style={styles.card}>{children}</div>;
}
function ModalIcon({ color, children }) {
  return (
    <div style={{ ...styles.icon, background: color + '18', color }}>
      {children}
    </div>
  );
}

// ── CSS ───────────────────────────────────────────────────────
const styles = {
  overlay: {
    position: 'fixed', inset: 0, zIndex: 9000,
    background: 'rgba(11,30,61,0.55)',
    backdropFilter: 'blur(4px)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '1rem',
  },
  card: {
    background: T.cream50,
    borderRadius: '2px',
    padding: '2rem',
    maxWidth: 400, width: '100%',
    boxShadow: '0 24px 64px rgba(11,30,61,0.22)',
    display: 'flex', flexDirection: 'column', gap: '0.75rem',
  },
  icon: {
    width: 48, height: 48, borderRadius: '50%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 22, fontWeight: 700,
    marginBottom: '0.25rem',
  },
  title: {
    margin: 0, fontSize: '1.125rem', fontWeight: 700,
    color: T.ink900, letterSpacing: '-0.01em',
  },
  body: {
    margin: 0, fontSize: '0.9375rem', color: T.ink700,
    lineHeight: 1.65,
  },
  costBox: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    background: 'rgba(199,166,91,0.10)',
    border: '1px solid rgba(199,166,91,0.30)',
    borderRadius: '2px',
    padding: '0.75rem 1rem',
  },
  costLabel: { fontSize: '0.875rem', color: T.ink500 },
  costValue: { fontSize: '1.25rem', fontWeight: 700, color: T.gold600 },
  balanceRow: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '0 0.25rem',
  },
  balanceLabel: { fontSize: '0.8125rem', color: T.ink500 },
  balanceValue: { fontSize: '0.9375rem', fontWeight: 600, color: T.ink900 },
  btnRow: {
    display: 'flex', gap: '0.75rem', marginTop: '0.5rem',
  },
  btnSecondary: {
    flex: 1, height: 44, borderRadius: '2px',
    border: '1px solid rgba(31,41,55,0.20)',
    background: 'transparent', cursor: 'pointer',
    fontSize: '0.9375rem', color: T.ink700, fontWeight: 500,
  },
  btnPrimary: {
    flex: 2, height: 44, borderRadius: '2px',
    background: T.gold600, border: 'none',
    cursor: 'pointer', fontSize: '0.9375rem',
    color: T.navy900, fontWeight: 700,
  },
};
