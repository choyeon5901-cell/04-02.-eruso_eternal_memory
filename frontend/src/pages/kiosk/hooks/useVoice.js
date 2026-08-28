/**
 * useVoice.js
 * 마이크 녹음 → 백엔드 STT → 결과 반환
 * MediaRecorder → /api/stt 업로드
 */
import { useState, useRef, useCallback } from 'react';

const STT_API = (process.env.REACT_APP_KIOSK_API || 'http://localhost:1220') + '/api/stt';

// ── 고령층 특화 녹음 파라미터 ──────────────────────────────────────
// SILENCE_THRESHOLD: 시작 시 500ms 동안 환경 소음 측정 후 동적 설정
const NOISE_MEASURE_MS  = 500;   // 환경 소음 측정 시간
const NOISE_MARGIN      = 8;     // 소음 기준값 + 여유분 → 말소리 임계값
const SILENCE_MS        = 3000;  // 말 끝난 후 3초 침묵 시 자동 전송
const MIN_RECORD_MS     = 800;   // 최소 녹음 시간 (이전 1000ms → 800ms)
const MAX_RECORD_MS     = 20000; // 최대 녹음 시간 20초

export function useVoice({ onResult, onError }) {
  const [status, setStatus] = useState('idle'); // idle | listening | processing
  const recorderRef   = useRef(null);
  const chunksRef     = useRef([]);
  const silenceTimer  = useRef(null);
  const analyserRef   = useRef(null);
  const streamRef     = useRef(null);
  const startTimeRef  = useRef(null);
  const maxTimerRef   = useRef(null);
  const hasSpokeRef   = useRef(false); // 한 번이라도 말했는지 추적

  // ─── 환경 소음 측정 → 동적 임계값 산출 ───────────────────────
  const measureNoise = useCallback((analyser) => {
    return new Promise(resolve => {
      const data = new Uint8Array(analyser.frequencyBinCount);
      const samples = [];
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const band = data.slice(6, 70);
        samples.push(band.reduce((a, b) => a + b, 0) / band.length);
      };
      // 500ms 동안 소음 샘플 수집
      const interval = setInterval(tick, 50);
      setTimeout(() => {
        clearInterval(interval);
        const noiseFloor = samples.length
          ? samples.reduce((a, b) => a + b, 0) / samples.length
          : 10;
        const threshold = Math.max(noiseFloor + NOISE_MARGIN, 15);
        console.log(`[VAD] 환경소음 ${noiseFloor.toFixed(1)} → 임계값 ${threshold.toFixed(1)}`);
        resolve(threshold);
      }, NOISE_MEASURE_MS);
    });
  }, []);

  // ─── 무음 감지 (동적 임계값) ──────────────────────────────────
  const startSilenceDetect = useCallback((analyser, stopFn, threshold) => {
    const data = new Uint8Array(analyser.frequencyBinCount);

    const check = () => {
      analyser.getByteFrequencyData(data);
      const band = data.slice(6, 70);
      const avg  = band.reduce((a, b) => a + b, 0) / band.length;
      const elapsed = Date.now() - (startTimeRef.current || Date.now());

      if (avg >= threshold) {
        // 말소리 감지
        hasSpokeRef.current = true;
        if (silenceTimer.current) {
          clearTimeout(silenceTimer.current);
          silenceTimer.current = null;
        }
      } else {
        // 무음 — 최소 녹음 시간 경과 + 한 번이라도 말했으면 타이머 시작
        if (!silenceTimer.current && elapsed >= MIN_RECORD_MS && hasSpokeRef.current) {
          silenceTimer.current = setTimeout(() => stopFn(), SILENCE_MS);
        }
        // 말 한 번도 안 했어도 8초 지나면 강제 종료 (대기 방지)
        if (!hasSpokeRef.current && elapsed >= 8000) {
          stopFn();
          return;
        }
      }

      if (recorderRef.current?.state === 'recording') {
        requestAnimationFrame(check);
      }
    };

    requestAnimationFrame(check);
  }, []);

  // ─── 녹음 시작 ────────────────────────────────────────────────
  const startListening = useCallback(async () => {
    if (status !== 'idle') return;
    setStatus('listening');
    chunksRef.current  = [];
    hasSpokeRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression:  true,
          autoGainControl:   true,
          channelCount:      1,
          sampleRate:        16000,
        }
      });
      streamRef.current    = stream;

      // AudioContext & Analyser 먼저 설정
      const ctx      = new AudioContext();
      const source   = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize               = 512;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);
      analyserRef.current = { analyser, ctx };

      // 환경 소음 측정 (500ms) → 동적 임계값
      const threshold = await measureNoise(analyser);

      // 소음 측정 후 녹음 시작
      startTimeRef.current = Date.now();

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/ogg';

      const recorder = new MediaRecorder(stream, { mimeType });
      recorderRef.current = recorder;

      maxTimerRef.current = setTimeout(() => {
        if (recorderRef.current?.state === 'recording') recorder.stop();
      }, MAX_RECORD_MS);

      recorder.ondataavailable = e => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        if (maxTimerRef.current)  { clearTimeout(maxTimerRef.current);  maxTimerRef.current  = null; }
        if (silenceTimer.current) { clearTimeout(silenceTimer.current); silenceTimer.current = null; }
        stream.getTracks().forEach(t => t.stop());
        if (analyserRef.current) {
          try { analyserRef.current.ctx.close(); } catch(_) {}
          analyserRef.current = null;
        }

        const recordedMs = Date.now() - (startTimeRef.current || Date.now());

        // 말을 한 번도 안 했으면
        if (!hasSpokeRef.current || recordedMs < 500 || chunksRef.current.length === 0) {
          setStatus('idle');
          if (!hasSpokeRef.current) {
            onError('말씀을 듣지 못했습니다. 마이크 버튼을 누르고 말씀해 주세요.');
          } else {
            onError('입력된 음성이 너무 짧습니다. 다시 말씀해 주세요.');
          }
          return;
        }

        setStatus('processing');
        const ext  = mimeType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });

        try {
          const form = new FormData();
          form.append('audio', blob, `recording.${ext}`);
          const res  = await fetch(STT_API, {
            method: 'POST',
            body: form,
            signal: AbortSignal.timeout(45000),
          });
          const data = await res.json().catch(() => ({}));
          setStatus('idle');
          if (data.success) onResult(data);
          else onError(data.error || '음성을 인식하지 못했습니다. 다시 말씀해 주세요.');
        } catch (err) {
          setStatus('idle');
          const msg = err?.name === 'TimeoutError'
            ? '음성 분석 시간이 초과되었습니다. 다시 시도해 주세요.'
            : '서버 연결 실패. 잠시 후 다시 시도해 주세요.';
          onError(msg);
        }
      };

      recorder.start(100);
      startSilenceDetect(analyser, () => recorder.stop(), threshold);

    } catch (err) {
      setStatus('idle');
      onError('마이크 접근 불가: ' + err.message);
    }
  }, [status, onResult, onError, measureNoise, startSilenceDetect]);

  // ─── 수동 종료 ────────────────────────────────────────────────
  const stopListening = useCallback(() => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop();
    }
  }, []);

  return { status, startListening, stopListening };
}
