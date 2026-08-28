/**
 * TTSSettingsModal.jsx - TTS 목소리 설정 모달
 * 목소리 선택, 속도, 음량 슬라이더
 */
import React from 'react';

const GOLD = '#c8a96e';

export default function TTSSettingsModal({ voices = [], settings, onUpdate, onClose, onTest }) {
  const rate = settings.rate ?? 0.9;
  const volume = settings.volume ?? 1.0;
  const pitch = settings.pitch ?? 1.0;
  const koVoices   = voices.filter(v => v.lang?.startsWith('ko'));
  const otherVoices = voices.filter(v => !v.lang?.startsWith('ko'));

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999,
    }} onClick={onClose}>
      <div style={{
        background: '#0d1728', border: `1px solid rgba(200,169,110,0.4)`,
        borderRadius: 2, padding: '32px 36px', width: 480, maxWidth: '95vw',
        color: '#f0f0f0',
      }} onClick={e => e.stopPropagation()}>

        <h2 style={{ color: GOLD, margin: '0 0 24px', fontSize: 22 }}>🔊 음성 안내 설정</h2>

        {/* 목소리 선택 */}
        <label style={{ fontSize: 14, color: 'rgba(240,240,240,0.6)', display: 'block', marginBottom: 6 }}>
          목소리
        </label>
        <select
          value={settings.voiceURI || ''}
          onChange={e => onUpdate({ voiceURI: e.target.value })}
          style={{
            width: '100%', padding: '10px 14px', borderRadius: 2, marginBottom: 20,
            background: 'rgba(255,255,255,0.08)', border: `1px solid rgba(200,169,110,0.4)`,
            color: '#f0f0f0', fontSize: 16,
          }}>
          <option value="" style={{ background: '#0d1728' }}>기본 한국어 음성</option>
          {koVoices.length > 0 && (
            <optgroup label="한국어">
              {koVoices.map(v => (
                <option key={v.voiceURI} value={v.voiceURI} style={{ background: '#0d1728' }}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </optgroup>
          )}
          {otherVoices.length > 0 && (
            <optgroup label="기타">
              {otherVoices.slice(0, 20).map(v => (
                <option key={v.voiceURI} value={v.voiceURI} style={{ background: '#0d1728' }}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </optgroup>
          )}
        </select>

        {/* 속도 */}
        <SliderRow
          label="말하는 속도"
          value={rate}
          min={0.5} max={1.5} step={0.05}
          display={`${rate.toFixed(2)}x`}
          onChange={v => onUpdate({ rate: v })}
        />

        {/* 음량 */}
        <SliderRow
          label="음량"
          value={volume}
          min={0.2} max={1.0} step={0.05}
          display={`${Math.round(volume * 100)}%`}
          onChange={v => onUpdate({ volume: v })}
        />

        {/* 음높이 */}
        <SliderRow
          label="음높이"
          value={pitch}
          min={0.5} max={2.0} step={0.1}
          display={`${pitch.toFixed(1)}`}
          onChange={v => onUpdate({ pitch: v })}
        />

        {/* 버튼 */}
        <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
          <button onClick={() => onTest?.()}
            style={{ flex: 1, padding: '12px', borderRadius: 2, fontSize: 16, cursor: 'pointer',
              background: 'rgba(200,169,110,0.2)', border: `1px solid ${GOLD}`, color: GOLD }}>
            테스트 재생
          </button>
          <button onClick={onClose}
            style={{ flex: 1, padding: '12px', borderRadius: 2, fontSize: 16, cursor: 'pointer',
              background: GOLD, border: 'none', color: '#0a1628', fontWeight: 700 }}>
            확인
          </button>
        </div>
      </div>
    </div>
  );
}

function SliderRow({ label, value, min, max, step, display, onChange }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 14, color: 'rgba(240,240,240,0.6)' }}>{label}</span>
        <span style={{ fontSize: 14, color: GOLD, fontWeight: 700 }}>{display}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width: '100%', accentColor: GOLD }}
      />
    </div>
  );
}