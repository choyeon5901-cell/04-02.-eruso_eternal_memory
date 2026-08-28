/**
 * StaffCallButton.jsx
 * 직원 호출 버튼 — 항상 화면 하단에 표시
 */
import React, { useState } from 'react';

export default function StaffCallButton() {
  const [called, setCalled] = useState(false);

  const handleCall = async () => {
    setCalled(true);
    try {
      await fetch('/api/staff-call', { method: 'POST' });
    } catch {}
    setTimeout(() => setCalled(false), 5000);
  };

  return (
    <button
      onClick={handleCall}
      disabled={called}
      style={{
        position: 'fixed',
        bottom: 40,
        right: 40,
        padding: '18px 32px',
        fontSize: 22,
        fontWeight: 700,
        borderRadius: 2,
        border: 'none',
        background: called
          ? 'linear-gradient(135deg,#2e7d32,#1b5e20)'
          : 'linear-gradient(135deg,#f57f17,#e65100)',
        color: '#fff',
        cursor: called ? 'not-allowed' : 'pointer',
        boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
        transition: 'all 0.3s',
        zIndex: 100,
      }}
    >
      {called ? '✅ 직원 호출됨' : '👤 직원 호출'}
    </button>
  );
}
