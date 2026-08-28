/**
 * KioskLocationPage.js
 * 봉안함 위치 검색 — PTT 마이크 + 텍스트 입력 + Whisper STT
 *
 * [수정]
 * - 최대 녹음 시간 4초 제한
 * - 중복 import 제거
 * - PTT 타이머/스트림 정리 안정화
 * - /api/stt-only 호출 시 intentHint=location_query 전달
 */
import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "../kiosk.css";

const KIOSK_API = process.env.REACT_APP_KIOSK_API || "http://localhost:1220";
const STT_PROXY = KIOSK_API + "/api/stt-only";

// 이름 입력용 녹음은 길 필요 없음.
// 20초 녹음되면 무음/잡음 비율이 커져 Whisper confidence가 급락함.
const MAX_RECORDING_MS = 4000;

export default function KioskLocationPage() {
  const navigate = useNavigate();
  const locState = useLocation().state || {};

  const [query, setQuery] = useState(locState.name || "");
  const [results, setResults] = useState([]);
  const [niche, setNiche] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [micMsg, setMicMsg] = useState("");
  const [chooseTitle, setChooseTitle] = useState("");

  // PTT 상태
  const [pttState, setPttState] = useState("idle"); // idle | recording | processing

  const inputRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);

  const spokenRef = useRef(false);
  const silTimerRef = useRef(null);
  const maxTimerRef = useRef(null);
  const pttRef = useRef("idle");

  const clearRecordingTimers = useCallback(() => {
    if (maxTimerRef.current) {
      clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }

    if (silTimerRef.current) {
      clearTimeout(silTimerRef.current);
      silTimerRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    try {
      streamRef.current?.getTracks()?.forEach((track) => track.stop());
    } catch (_) {}

    streamRef.current = null;
  }, []);

  const closeAudioContext = useCallback(() => {
    try {
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close();
      }
    } catch (_) {}

    audioCtxRef.current = null;
  }, []);

  /* ── TTS ─────────────────────────────────────────────────────── */
  const speak = useCallback((text) => {
    if (!window.speechSynthesis || !text) return;

    window.speechSynthesis.cancel();

    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ko-KR";
    u.rate = 0.85;

    window.speechSynthesis.speak(u);
  }, []);

  /* ── 검색 (text를 직접 받아서 처리 — 클로저 문제 방지) ───────── */
  const doSearch = useCallback(
    async (q) => {
      const name = (q || "").trim();

      if (!name) {
        setError("성함을 입력해 주세요.");
        speak("성함을 입력해 주세요.");
        return;
      }

      setLoading(true);
      setError("");
      setResults([]);
      setNiche(null);

      try {
        const res = await fetch(
          `${KIOSK_API}/api/location?name=${encodeURIComponent(name)}`
        );
        const data = await res.json();

        if (data.found && data.results?.length > 0) {
          setResults(data.results);

          if (data.results.length === 1) {
            speak(`${data.results[0].name}님의 봉안함을 찾았습니다.`);
          } else {
            // 동명이인: 번호로 안내
            const names = data.results.map((r, i) => `${i + 1}번 ${r.name}`).join(', ');
            speak(`${data.results.length}명의 결과가 있습니다. ${names}. 해당 번호를 말씀하시거나 화면을 눌러 주세요.`);
            setChooseTitle(`${data.results.length}명의 결과가 있습니다. 번호를 말씀하시거나 화면을 눌러 선택해 주세요.`);
          }
        } else {
          setError("해당 성함을 찾지 못했습니다. 다시 입력해 주세요.");
          speak("잘 못들었습니다. 다시 말씀해 주세요.");
        }
      } catch {
        setError("서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
        speak("잘 못들었습니다. 다시 말씀해 주세요.");
      }

      setLoading(false);
    },
    [speak]
  );

  const handleSearch = useCallback(() => doSearch(query), [doSearch, query]);


  const runTextPipelineFromVoice = useCallback(
    async (text) => {
      const value = String(text || "").trim();

      if (!value) {
        setMicMsg("음성이 인식되지 않았습니다. 다시 말씀해 주세요.");
        speak("잘 못들었습니다. 다시 말씀해 주세요.");
        return;
      }

      try {
        const res = await fetch(`${KIOSK_API}/api/text-pipeline`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json; charset=utf-8",
          },
          body: JSON.stringify({
            text: value,
            intentHint: "location_query",
          }),
        });

        const data = await res.json();
        console.log("[PTT] TEXT PIPELINE:", data);

        if (data.action?.type === "choose_person") {
          const candidates = data.action.candidates || [];
          setChooseTitle(data.action.display?.content || "찾으시는 분을 선택해 주세요.");
          setResults(candidates);
          setNiche(null);
          setError("");
          setMicMsg(data.action.speak || "비슷한 성함이 여러 명 있습니다. 화면에서 선택해 주세요.");
          speak(data.action.speak || "비슷한 성함이 여러 명 있습니다. 화면에서 선택해 주세요.");
          return;
        }

        if (data.action?.type === "navigate" && data.action?.params) {
          const p = data.action.params;
          const item = {
            name: p.name,
            full_location: p.location,
            building: p.building,
            floor: p.floor,
            room: p.room,
            number: p.number,
            memorial_room_id: p.room_id || null,
            room_id: p.room_id || null,
          };
          setResults([item]);
          setNiche(item);
          setChooseTitle("");
          setError("");
          setMicMsg(`✅ ${p.name}님 위치를 찾았습니다.`);
          speak(data.action.speak || `${p.name}님의 봉안함은 ${p.location}입니다.`);
          return;
        }

        if (data.action?.type === "show_card") {
          setChooseTitle("");
          setError("해당 성함을 찾지 못했습니다. 다시 입력해 주세요.");
          setMicMsg("해당 성함을 찾지 못했습니다.");
          speak("잘 못들었습니다. 다시 말씀해 주세요.");
          return;
        }

        if (data.action?.type === "ask_input") {
          setChooseTitle("");
          setMicMsg(data.action.speak || "성함을 말씀해 주세요.");
          speak(data.action.speak || "잘 못들었습니다. 다시 말씀해 주세요.");
          return;
        }

        doSearch(value);
      } catch (err) {
        console.error("[PTT] text-pipeline 오류:", err);
        setMicMsg("⚠️ 서버 연결 오류. 텍스트로 입력해 주세요.");
        speak("서버 연결 오류가 발생했습니다.");
      }
    },
    [doSearch, speak]
  );

  /* ── 마운트 ───────────────────────────────────────────────────── */
  useEffect(() => {
    if (locState.location) {
      const nicheData = {
        name: locState.name || "",
        full_location: locState.location || "",
        building: locState.building || "",
        floor: locState.floor || "",
        room: locState.room || "",
        number: locState.number || "",
        memorial_room_id: locState.room_id || null,
      };

      setNiche(nicheData);
      speak(`${nicheData.name}님의 봉안함은 ${nicheData.full_location}입니다.`);
      return;
    }

    if (locState.name) {
      setTimeout(() => doSearch(locState.name), 300);
      return;
    }

    speak("봉안함 위치 안내입니다. 성함을 입력하시거나 마이크 버튼을 꾹 눌러 말씀해 주세요.");

    const t = setTimeout(() => {
      try {
        inputRef.current?.focus();
      } catch (_) {}
    }, 600);

    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── PTT 중지: 버튼 손 뗄 때 또는 4초 제한 도달 시 호출 ─────── */
  const stopPTT_send = useCallback(() => {
    clearRecordingTimers();

    if (recorderRef.current?.state === "recording") {
      console.log("[PTT] 녹음 종료 요청");
      recorderRef.current.stop();
    }
  }, [clearRecordingTimers]);

  /* ── PTT: 버튼 누를 때 녹음 시작 ────────────────────────────── */
  const startPTT = useCallback(async () => {
    if (pttRef.current !== "idle") return;

    clearRecordingTimers();
    stopStream();
    closeAudioContext();

    pttRef.current = "recording";
    setPttState("recording");
    setMicMsg("🔴 듣고 있어요… 성함을 말씀해 주세요");
    setError("");

    speak("말씀해 주세요.");

    spokenRef.current = false;
    chunksRef.current = [];

    try {
      // 사용 가능한 마이크 중 실제 입력 장치 우선 선택
      let deviceId = undefined;

      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const mics = devices.filter((d) => d.kind === "audioinput");

        const realMic = mics.find((d) => {
          const label = (d.label || "").toLowerCase();

          return (
            !label.includes("stereo mix") &&
            !label.includes("what u hear") &&
            !label.includes("loopback") &&
            !label.includes("wave out")
          );
        });

        if (realMic) deviceId = realMic.deviceId;

        console.log(
          "[PTT] 사용 가능한 마이크:",
          mics.map((d) => d.label || d.deviceId).join(" | ")
        );
        console.log("[PTT] 선택된 마이크:", realMic?.label || "기본 장치");
      } catch (_) {}

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 16000,
        },
      });

      streamRef.current = stream;

      // VAD — 발화 감지
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioContextClass();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";

      const recorder = new MediaRecorder(stream, { mimeType });
      recorderRef.current = recorder;

      // 최대 4초 강제 종료
      maxTimerRef.current = setTimeout(() => {
        console.log("[PTT] 4초 녹음 제한 도달 → 자동 종료");
        stopPTT_send();
      }, MAX_RECORDING_MS);

      // 피크 레벨 추적
      let peakLevel = 0;
      const fdata = new Uint8Array(analyser.frequencyBinCount);

      const vad = () => {
        if (recorderRef.current?.state !== "recording") return;

        analyser.getByteFrequencyData(fdata);

        const voiceBand = fdata.slice(4, 60);
        const avg = voiceBand.reduce((a, b) => a + b, 0) / voiceBand.length;
        const peak = Math.max(...voiceBand);

        if (peak > peakLevel) peakLevel = peak;

        // 너무 낮으면 실제 발화를 놓침. 키오스크 테스트 단계라 약간 완화.
        if (avg > 5 && peak > 15) {
          spokenRef.current = true;
        }

        requestAnimationFrame(vad);
      };

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        clearRecordingTimers();

        stopStream();
        closeAudioContext();

        if (!spokenRef.current || chunksRef.current.length === 0) {
          pttRef.current = "idle";
          setPttState("idle");
          setMicMsg("말씀을 듣지 못했습니다. 버튼을 누른 채로 가까이 말씀해 주세요.");
          chunksRef.current = [];
          return;
        }

        pttRef.current = "processing";
        setPttState("processing");
        setMicMsg("⏳ 음성을 분석하고 있습니다…");

        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];

        const blobKB = (blob.size / 1024).toFixed(1);
        console.log(
          `[PTT] 녹음 크기: ${blobKB}KB / 피크레벨: ${peakLevel} / 발화감지: ${spokenRef.current} / 제한=${MAX_RECORDING_MS}ms`
        );

        if (blob.size < 3000) {
          console.warn("[PTT] 오디오 너무 작음 — 마이크 미입력");

          pttRef.current = "idle";
          setPttState("idle");
          setMicMsg("마이크 입력이 없습니다. 🎤 버튼을 꾹 누르고 가까이 말씀해 주세요.");
          return;
        }

        try {
          const form = new FormData();
          form.append("audio", blob, "recording.webm");
          form.append("intentHint", "location_query");

          const res = await fetch(STT_PROXY, {
            method: "POST",
            body: form,
          });

          const data = await res.json();

          pttRef.current = "idle";
          setPttState("idle");

          if (data.success && data.text) {
            const text = String(data.text || "").trim();
            const conf = Number(data.conf || data.confidence || 0);

            console.log(`[PTT] STT: "${text}" conf=${conf.toFixed(3)}`);

            setQuery(text);
            setMicMsg(`✅ 인식: "${text}"`);
            speak(`${text}. 확인합니다.`);

            await runTextPipelineFromVoice(text);
          } else {
            const errMsg = data.error || "인식에 실패했습니다.";

            setMicMsg(`⚠️ ${errMsg}`);
            speak("다시 한 번 말씀해 주세요.");
          }
        } catch (err) {
          console.error("[PTT] STT 서버 연결 오류:", err);

          pttRef.current = "idle";
          setPttState("idle");
          setMicMsg("⚠️ 서버 연결 오류. 텍스트로 입력해 주세요.");
        }
      };

      recorder.start(100);
      requestAnimationFrame(vad);

      console.log(`[PTT] 녹음 시작: 최대 ${MAX_RECORDING_MS}ms`);
    } catch (err) {
      clearRecordingTimers();
      stopStream();
      closeAudioContext();

      pttRef.current = "idle";
      setPttState("idle");
      setMicMsg("마이크 접근 오류: " + err.message);
    }
  }, [
    clearRecordingTimers,
    stopStream,
    closeAudioContext,
    speak,
    doSearch,
    runTextPipelineFromVoice,
    stopPTT_send,
  ]);

  /* ── 클린업 ───────────────────────────────────────────────────── */
  useEffect(() => {
    return () => {
      clearRecordingTimers();

      try {
        if (recorderRef.current?.state === "recording") {
          recorderRef.current.stop();
        }
      } catch (_) {}

      stopStream();
      closeAudioContext();
    };
  }, [clearRecordingTimers, stopStream, closeAudioContext]);

  /* ── 선택 ────────────────────────────────────────────────────── */
  const handleSelect = useCallback(
    (item) => {
      const normalized = {
        ...item,
        full_location: item.full_location || item.location || "",
        memorial_room_id: item.memorial_room_id || item.room_id || null,
      };
      setNiche(normalized);
      setChooseTitle("");
      speak(`${normalized.name}님의 봉안함은 ${normalized.full_location}입니다.`);
    },
    [speak]
  );

  const goMemorial = useCallback(
    (item) => {
      window.speechSynthesis?.cancel();

      if (item.memorial_room_id) {
        navigate(`/memorial/${item.memorial_room_id}/public`, {
          state: { from: "kiosk" },
        });
      } else {
        navigate(`/kiosk/memorial?q=${encodeURIComponent(item.name)}`, {
          state: { from: "kiosk" },
        });
      }
    },
    [navigate]
  );

  const resetSearch = () => {
    setNiche(null);
    setResults([]);
    setQuery("");
    setError("");
    setMicMsg("");
    setChooseTitle("");

    setTimeout(() => {
      try {
        inputRef.current?.focus();
      } catch (_) {}
    }, 200);
  };

  /* ── 스타일 ───────────────────────────────────────────────────── */
  const S = {
    back: {
      background: "rgba(255,255,255,0.1)",
      border: "none",
      borderRadius: 2,
      padding: "12px 20px",
      color: "#f0f0f0",
      fontSize: 18,
      cursor: "pointer",
    },
    gold: {
      padding: "16px 32px",
      fontSize: 18,
      fontWeight: 700,
      background: "#c8a96e",
      color: "#0a1628",
      border: "none",
      borderRadius: 2,
      cursor: "pointer",
    },
    dark: {
      padding: "16px 32px",
      fontSize: 18,
      fontWeight: 700,
      background: "rgba(255,255,255,0.1)",
      color: "#f0f0f0",
      border: "none",
      borderRadius: 2,
      cursor: "pointer",
    },
    memorial: {
      padding: "16px 32px",
      fontSize: 18,
      fontWeight: 700,
      background: "linear-gradient(135deg,rgba(100,181,246,0.25),rgba(30,136,229,0.25))",
      border: "1px solid rgba(100,181,246,0.5)",
      borderRadius: 2,
      color: "#90caf9",
      cursor: "pointer",
    },
  };

  const micBtnStyle = {
    padding: "0 22px",
    borderRadius: 2,
    border: "none",
    fontSize: 28,
    minWidth: 72,
    height: "100%",
    cursor: "pointer",
    userSelect: "none",
    WebkitUserSelect: "none",
    transition: "all 0.15s",
    background:
      pttState === "recording"
        ? "linear-gradient(135deg,#ef5350,#c62828)"
        : pttState === "processing"
          ? "rgba(255,180,0,0.35)"
          : "linear-gradient(135deg,#1e88e5,#1565c0)",
    color: "#fff",
    boxShadow:
      pttState === "recording"
        ? "0 0 28px rgba(239,83,80,0.7)"
        : "0 4px 16px rgba(30,136,229,0.4)",
    transform: pttState === "recording" ? "scale(1.06)" : "scale(1)",
  };

  /* ── 렌더 ─────────────────────────────────────────────────────── */
  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#0a1628",
        color: "#f0f0f0",
        padding: "40px 24px",
      }}
    >
      {/* 헤더 */}
      <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 32 }}>
        <button
          style={S.back}
          onClick={() => {
            window.speechSynthesis?.cancel();
            navigate("/kiosk");
          }}
        >
          ← 홈으로
        </button>

        <h2 style={{ fontSize: 32, fontWeight: 800, color: "#c8a96e", margin: 0 }}>
          📍 봉안함 위치 안내
        </h2>
      </div>

      {/* 결과 상세 화면 */}
      {niche ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 24,
            paddingTop: 20,
          }}
        >
          <div
            className="kiosk-location-card"
            style={{ textAlign: "center", width: "100%", maxWidth: 640 }}
          >
            <p style={{ fontSize: 20, color: "rgba(240,240,240,0.6)", marginBottom: 8 }}>
              봉안함 위치
            </p>

            <p style={{ fontSize: 42, fontWeight: 900, color: "#c8a96e", margin: "0 0 8px" }}>
              {niche.name}
            </p>

            <p style={{ fontSize: 28, fontWeight: 700, color: "#f0f0f0", margin: "0 0 20px" }}>
              {niche.full_location}
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
              {[
                ["🏢 건물", niche.building],
                ["🔢 층", niche.floor + "층"],
                ["📌 위치", niche.room + "동 " + niche.number + "호"],
              ].map(([label, val]) => (
                <div
                  key={label}
                  style={{
                    background: "rgba(200,169,110,0.1)",
                    borderRadius: 2,
                    padding: "12px 8px",
                  }}
                >
                  <p style={{ fontSize: 13, color: "rgba(240,240,240,0.5)", margin: "0 0 4px" }}>
                    {label}
                  </p>
                  <p style={{ fontSize: 20, fontWeight: 700, color: "#f0f0f0", margin: 0 }}>
                    {val}
                  </p>
                </div>
              ))}
            </div>

            <p style={{ fontSize: 16, color: "rgba(240,240,240,0.45)", marginTop: 20 }}>
              ※ 엘리베이터로 {niche.floor}층 이동 후 {niche.room}동 안내 표지판을 따라가세요
            </p>

            <div
              style={{
                marginTop: 24,
                padding: "20px",
                background: "rgba(100,181,246,0.08)",
                borderRadius: 2,
                border: "1px solid rgba(100,181,246,0.2)",
              }}
            >
              <p style={{ fontSize: 16, color: "rgba(255,255,255,0.5)", margin: "0 0 12px" }}>
                🕯️ 남기신 추모의 글과 사진을 열람하실 수 있습니다
              </p>

              <button
                onClick={() => goMemorial(niche)}
                style={{ ...S.memorial, fontSize: 20, padding: "16px 36px" }}
              >
                🕯️ {niche.name}님 추모관 방문하기 →
              </button>
            </div>
          </div>

          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", justifyContent: "center" }}>
            <button
              onClick={() => speak(`${niche.name}님의 봉안함은 ${niche.full_location}입니다.`)}
              style={S.gold}
            >
              🔊 다시 듣기
            </button>

            <button onClick={resetSearch} style={S.dark}>
              🔍 다시 검색
            </button>

            <button onClick={() => navigate("/kiosk")} style={S.back}>
              ← 홈으로
            </button>
          </div>
        </div>
      ) : (
        /* 검색 UI */
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <p
            style={{
              fontSize: 22,
              color: "rgba(240,240,240,0.8)",
              textAlign: "center",
              marginBottom: 28,
            }}
          >
            고인의 성함을 입력하시거나 🎤 버튼을 <strong>꾹 누르며</strong> 말씀해 주세요
          </p>

          {/* 입력창 + 마이크(PTT) + 검색 */}
          <div style={{ display: "flex", gap: 10, marginBottom: 12, height: 72 }}>
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSearch();
                }
              }}
              placeholder="예: 홍길동"
              style={{
                flex: 1,
                fontSize: 26,
                padding: "18px 22px",
                borderRadius: 2,
                border: `2px solid ${pttState === "recording" ? "#ef5350" : "rgba(200,169,110,0.5)"}`,
                background: "rgba(255,255,255,0.08)",
                color: "#f0f0f0",
                outline: "none",
                transition: "border-color 0.2s",
              }}
            />

            {/* PTT 마이크 버튼 */}
            <button
              style={micBtnStyle}
              disabled={pttState === "processing"}
              onMouseDown={(e) => {
                e.preventDefault();
                startPTT();
              }}
              onMouseUp={(e) => {
                e.preventDefault();
                stopPTT_send();
              }}
              onMouseLeave={(e) => {
                e.preventDefault();
                if (pttRef.current === "recording") stopPTT_send();
              }}
              onTouchStart={(e) => {
                e.preventDefault();
                startPTT();
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                stopPTT_send();
              }}
              title="꾹 누르며 말씀해 주세요"
            >
              {pttState === "recording" ? "⏹" : pttState === "processing" ? "⏳" : "🎤"}
            </button>

            <button
              onClick={handleSearch}
              disabled={loading || pttState !== "idle"}
              style={{
                ...S.gold,
                fontSize: 20,
                padding: "0 28px",
                borderRadius: 2,
                opacity: loading || pttState !== "idle" ? 0.6 : 1,
                height: "100%",
              }}
            >
              {loading ? "검색중…" : "검색"}
            </button>
          </div>

          {/* PTT 안내 */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 12,
              padding: "10px 16px",
              borderRadius: 2,
              background: "rgba(30,136,229,0.12)",
              border: "1px solid rgba(30,136,229,0.25)",
            }}
          >
            <span style={{ fontSize: 20 }}>🎤</span>
            <span style={{ fontSize: 16, color: "rgba(200,220,255,0.8)" }}>
              마이크 버튼을 <strong>꾹 누르는 동안</strong> 말씀하시고,{" "}
              <strong>4초가 지나면 자동으로 종료</strong>됩니다
            </span>
          </div>

          {/* 마이크 상태 메시지 */}
          {micMsg && (
            <div
              style={{
                padding: "12px 20px",
                marginBottom: 12,
                background:
                  pttState === "recording"
                    ? "rgba(239,83,80,0.15)"
                    : pttState === "processing"
                      ? "rgba(255,180,0,0.1)"
                      : "rgba(255,255,255,0.05)",
                border: `1px solid ${
                  pttState === "recording"
                    ? "rgba(239,83,80,0.4)"
                    : pttState === "processing"
                      ? "rgba(255,180,0,0.3)"
                      : "rgba(255,255,255,0.1)"
                }`,
                borderRadius: 2,
                textAlign: "center",
                fontSize: 18,
                color:
                  pttState === "recording"
                    ? "#ef9a9a"
                    : pttState === "processing"
                      ? "#ffd54f"
                      : "rgba(240,240,240,0.7)",
              }}
            >
              {micMsg}
            </div>
          )}

          {/* 검색 에러 */}
          {error && (
            <p style={{ color: "#f08080", fontSize: 18, textAlign: "center", marginBottom: 16 }}>
              ⚠️ {error}
            </p>
          )}

          {chooseTitle && results.length > 1 && (
            <div
              style={{
                padding: "14px 20px",
                marginBottom: 16,
                background: "rgba(255,180,0,0.12)",
                border: "1px solid rgba(255,180,0,0.35)",
                borderRadius: 2,
                textAlign: "center",
                fontSize: 18,
                color: "#ffd54f",
              }}
            >
              👥 {chooseTitle}
            </div>
          )}

          {/* 검색 결과 — 동명이인 시 번호 배지 + 클릭 전체 선택 */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {results.map((item, i) => (
              <div
                key={i}
                onClick={() => handleSelect(item)}
                style={{
                  padding: "20px 24px",
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(200,169,110,0.3)",
                  borderRadius: 2,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                  cursor: "pointer",
                  transition: "background 0.15s",
                }}
                onMouseEnter={e => { e.currentTarget.style.background = "rgba(200,169,110,0.12)"; }}
                onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  {/* 번호 배지 (동명이인 2명 이상일 때만 표시) */}
                  {results.length > 1 && (
                    <div style={{
                      width: 44, height: 44, borderRadius: "50%",
                      background: "rgba(200,169,110,0.25)",
                      border: "2px solid rgba(200,169,110,0.6)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 20, fontWeight: 900, color: "#c8a96e", flexShrink: 0,
                    }}>
                      {i + 1}
                    </div>
                  )}
                  <div>
                    <strong style={{ fontSize: 22, color: "#c8a96e" }}>{item.name}</strong>
                    <span style={{ marginLeft: 12, color: "rgba(240,240,240,0.7)", fontSize: 17 }}>
                      {item.full_location || item.location || item.date || ""}
                    </span>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 10, flexShrink: 0 }}>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleSelect(item); }}
                    style={{ ...S.gold, padding: "12px 20px", fontSize: 16 }}
                  >
                    📍 위치 안내
                  </button>

                  <button
                    onClick={(e) => { e.stopPropagation(); goMemorial(item); }}
                    style={{ ...S.memorial, padding: "12px 20px", fontSize: 16 }}
                  >
                    🕯️ 추모관
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* 테스트 버튼 */}
          <div
            style={{
              marginTop: 32,
              padding: "16px 20px",
              background: "rgba(255,255,255,0.04)",
              borderRadius: 2,
              border: "1px solid rgba(255,255,255,0.1)",
            }}
          >
            <p style={{ fontSize: 14, color: "rgba(240,240,240,0.4)", margin: "0 0 10px" }}>
              🔍 테스트 검색어
            </p>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {["홍길동", "김영희", "이순자", "박상철", "최갑순"].map((n) => (
                <button
                  key={n}
                  onClick={() => {
                    setQuery(n);
                    doSearch(n);
                  }}
                  style={{
                    padding: "10px 18px",
                    fontSize: 16,
                    background: "rgba(200,169,110,0.15)",
                    border: "1px solid rgba(200,169,110,0.3)",
                    borderRadius: 2,
                    color: "#c8a96e",
                    cursor: "pointer",
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}