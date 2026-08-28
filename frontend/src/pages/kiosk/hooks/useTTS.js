/**
 * useTTS.js
 * 키오스크 음성 안내 — 서버 TTS 우선, 실패 시 Web Speech API 폴백
 */
import { useState, useCallback, useRef, useEffect } from 'react';

const KIOSK_API = process.env.REACT_APP_KIOSK_API || 'http://localhost:1220';
const LS_KEY = 'kiosk_tts_settings';

function loadSettings() {
  try {
    const saved = localStorage.getItem(LS_KEY);
    return saved
      ? JSON.parse(saved)
      : { voiceType: 'elderly', rate: 0.9, volume: 1.0, pitch: 1.0, voiceURI: '' };
  } catch {
    return { voiceType: 'elderly', rate: 0.9, volume: 1.0, pitch: 1.0, voiceURI: '' };
  }
}

function pickKoreanVoice(preferredURI) {
  if (!window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  if (preferredURI) {
    const match = voices.find((v) => v.voiceURI === preferredURI);
    if (match) return match;
  }
  return (
    voices.find((v) => v.lang === 'ko-KR' && /Neural|Google|Microsoft/i.test(v.name)) ||
    voices.find((v) => v.lang.startsWith('ko')) ||
    null
  );
}

function speakBrowser(text, settings, onDone) {
  if (!window.speechSynthesis || !text) {
    onDone?.();
    return null;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ko-KR';
  u.rate = Math.max(0.5, Math.min(1.5, settings.rate ?? 0.9));
  u.volume = Math.max(0.1, Math.min(1, settings.volume ?? 1));
  u.pitch = Math.max(0.5, Math.min(2, settings.pitch ?? 1));
  const voice = pickKoreanVoice(settings.voiceURI);
  if (voice) u.voice = voice;
  u.onend = () => onDone?.();
  u.onerror = () => onDone?.();
  window.speechSynthesis.speak(u);
  return u;
}

export function useTTS() {
  const [settings, setSettings] = useState(() => loadSettings());
  const [voices, setVoices] = useState([]);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const audioRef = useRef(null);
  const cacheRef = useRef({});
  const speakingRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    if (!window.speechSynthesis) return undefined;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load);
  }, []);

  const updateSettings = useCallback((patch) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      localStorage.setItem(LS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const finish = useCallback(() => {
    setPlaying(false);
    setLoading(false);
    speakingRef.current = false;
    audioRef.current = null;
  }, []);

  const speak = useCallback(async (text) => {
    if (!text || speakingRef.current) return;
    speakingRef.current = true;
    setLoading(true);
    const cfg = settingsRef.current;

    try {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (window.speechSynthesis) window.speechSynthesis.cancel();

      const cacheKey = `${cfg.voiceType}:${text}`;
      let audioUrl = cacheRef.current[cacheKey];

      if (!audioUrl) {
        try {
          const response = await fetch(`${KIOSK_API}/api/tts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, voice: cfg.voiceType }),
            signal: AbortSignal.timeout(4000),
          });
          if (response.ok) {
            const data = await response.json();
            if (data.success && data.audio_url) {
              audioUrl = data.audio_url.startsWith('http')
                ? data.audio_url
                : `${KIOSK_API}${data.audio_url}`;
              cacheRef.current[cacheKey] = audioUrl;
            }
          }
        } catch {
          // 서버 TTS 없으면 브라우저 폴백
        }
      }

      if (audioUrl) {
        const audio = new Audio(audioUrl);
        audioRef.current = audio;
        setPlaying(true);
        setLoading(false);
        audio.playbackRate = cfg.rate ?? 0.9;
        audio.volume = cfg.volume ?? 1.0;
        audio.onended = finish;
        audio.onerror = () => {
          speakBrowser(text, cfg, finish);
        };
        await audio.play();
        return;
      }

      setLoading(false);
      setPlaying(true);
      speakBrowser(text, cfg, finish);
    } catch (error) {
      console.warn('[TTS] fallback:', error?.message || error);
      setLoading(false);
      setPlaying(true);
      speakBrowser(text, cfg, finish);
    }
  }, [finish]);

  const cancel = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    finish();
  }, [finish]);

  return { settings, updateSettings, speak, cancel, playing, loading, voices };
}
