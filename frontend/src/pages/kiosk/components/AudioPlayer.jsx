/**
 * AudioPlayer.jsx
 * TTS 응답 음성 자동 재생 + 재생 상태 표시
 */
import React, { useEffect, useRef, useState } from 'react';

export default function AudioPlayer({ audioUrl }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!audioUrl) return;
    const audio = new Audio(audioUrl);
    audioRef.current = audio;
    audio.onplay  = () => setPlaying(true);
    audio.onended = () => setPlaying(false);
    audio.onerror = () => setPlaying(false);
    audio.play().catch(() => {});
    return () => { audio.pause(); audio.src = ''; };
  }, [audioUrl]);

  if (!audioUrl) return null;

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      padding: '12px 20px',
      background: playing ? 'rgba(30,136,229,0.2)' : 'rgba(255,255,255,0.05)',
      borderRadius: 2,
      border: `1px solid ${playing ? 'rgba(30,136,229,0.5)' : 'rgba(255,255,255,0.1)'}`,
      transition: 'all 0.3s',
    }}>
      <span style={{ fontSize: 24 }}>{playing ? '🔊' : '✅'}</span>
      <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: 18 }}>
        {playing ? '음성 안내 중...' : '안내 완료'}
      </span>
      {!playing && audioUrl && (
        <button
          onClick={() => audioRef.current?.play()}
          style={{
            marginLeft: 'auto',
            background: 'rgba(30,136,229,0.3)',
            border: '1px solid rgba(30,136,229,0.5)',
            borderRadius: 2,
            color: '#fff',
            padding: '6px 14px',
            cursor: 'pointer',
            fontSize: 16,
          }}
        >
          다시 듣기
        </button>
      )}
    </div>
  );
}
