/**
 * frontend/src/api/photoRestore.js
 * AI 사진 복원 API — 비동기 잡 + 폴링
 */
import API from "./api";

const RESTORE_TIMEOUT = 30000;
const POLL_INTERVAL_MS = 1000;
const POLL_MAX_MS = 180000;

export const getRestorePricing = () =>
  API.get("/photo-restore/pricing").then((r) => r.data);

export const getRestoreJob = (jobId) =>
  API.get(`/photo-restore/jobs/${jobId}`).then((r) => r.data);

export async function waitForRestoreJob(jobId, { onProgress } = {}) {
  const started = Date.now();
  let softPct = 0;
  let lastServerPct = 0;
  let lastStatus = "queued";

  const emit = (job, pct) => {
    onProgress?.({
      ...job,
      progress_pct: Math.max(0, Math.min(99, Math.floor(pct))),
    });
  };

  while (Date.now() - started < POLL_MAX_MS) {
    const job = await getRestoreJob(jobId);
    lastStatus = job.status || lastStatus;
    const serverPct = Number(job.progress_pct) || 0;
    lastServerPct = Math.max(lastServerPct, serverPct);
    softPct = Math.max(softPct, lastServerPct);
    emit(job, softPct);

    if (job.status === "succeeded") {
      onProgress?.({ ...job, progress_pct: 100 });
      return job;
    }
    if (job.status === "failed" || job.status === "cancelled") {
      const err = new Error(job.error_message || "복원 잡이 실패했습니다.");
      err.job = job;
      throw err;
    }

    // 폴링 사이 미세 상승 — 서버가 한동안 같은 %여도 UI가 멈추지 않음
    const slice = Math.max(4, Math.floor(POLL_INTERVAL_MS / 250));
    for (let i = 0; i < slice; i += 1) {
      await new Promise((r) => setTimeout(r, 250));
      if (lastStatus === "running" || lastStatus === "queued") {
        const cap = lastStatus === "queued" ? Math.max(lastServerPct, 12) : 94;
        if (softPct < cap) {
          softPct = Math.min(cap, softPct + (lastStatus === "queued" ? 0.25 : 0.45));
          emit(job, softPct);
        }
      }
    }
  }
  throw new Error("복원 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.");
}

export async function restorePhoto(photoId, { mode = "enhance", faceEnhance = true, scale = 2, onProgress, async: useAsync = true } = {}) {
  const enqueued = await API.post(`/photo-restore/photos/${photoId}/restore`, null, {
    params: {
      mode,
      face_enhance: faceEnhance,
      scale,
      confirm_points: true,
      async: useAsync,
    },
    timeout: RESTORE_TIMEOUT,
  }).then((r) => r.data);

  if (!useAsync || enqueued.status === "succeeded" || enqueued.restored_url) {
    return enqueued;
  }
  if (!enqueued.job_id) return enqueued;
  return waitForRestoreJob(enqueued.job_id, { onProgress });
}

export const adoptRestoredPhoto = (photoId, action = "replace") =>
  API.post(`/photo-restore/photos/${photoId}/adopt`, null, {
    params: { action },
  }).then((r) => r.data);

/** 잡 status·progress_pct → UI용 단계/라벨/아이콘 키 */
export function getRestoreProgressMeta(jobOrProgress = {}) {
  const status = jobOrProgress.status || "";
  const pct = Math.max(0, Math.min(100, Number(jobOrProgress.progress_pct ?? jobOrProgress.pct) || 0));
  const hinted = jobOrProgress.stage || "";

  if (status === "failed" || status === "cancelled" || hinted === "failed") {
    return { stage: "failed", label: "복원 실패", pct, spinning: false };
  }
  if (status === "succeeded" || hinted === "done" || pct >= 100) {
    return { stage: "done", label: "복원 완료", pct: 100, spinning: false };
  }
  if (status === "queueing" || hinted === "queueing") {
    return { stage: "queueing", label: "대기열 등록 중…", pct, spinning: true };
  }
  if (hinted === "queued" || status === "queued" || pct < 8) {
    return { stage: "queued", label: "대기 중…", pct: Math.max(pct, 2), spinning: true };
  }
  if (hinted === "preparing" || pct < 48) {
    return { stage: "preparing", label: "원본 준비·얼굴 복원 중…", pct, spinning: true };
  }
  if (hinted === "restoring" || pct < 85) {
    return { stage: "restoring", label: "AI 복원 처리 중…", pct, spinning: true };
  }
  return { stage: "saving", label: "결과 저장 중…", pct, spinning: true };
}

export const RESTORE_MODES = [
  { mode: "enhance", label: "선명 복원", points: 100, desc: "얼굴·스크래치 복원 + 선명화" },
  { mode: "color",   label: "컬러 복원", points: 150, desc: "흑백·褪色 → 자연 컬러" },
  { mode: "vintage", label: "빈티지",   points: 30,  desc: "세피아 톤" },
  { mode: "bw",      label: "흑백",     points: 30,  desc: "고대비 흑백" },
];
