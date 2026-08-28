/**
 * src/api/photoRestore.js
 * AI 사진 복원 API — 비동기 잡 큐 + 폴링
 */
import client from "./client";
import i18n from "../i18n";

const RESTORE_TIMEOUT = 30000;
const POLL_INTERVAL_MS = 1000;
const POLL_MAX_MS = 180000;

export const getRestorePricing = () =>
  client.get("/photo-restore/pricing").then((r) => r.data);

export const getRestoreJob = (jobId) =>
  client.get(`/photo-restore/jobs/${jobId}`).then((r) => r.data);

export const RESTORE_MODE_IDS = ["enhance", "color", "vintage", "bw"];

export function getRestoreModes(t = (key) => i18n.t(key)) {
  return RESTORE_MODE_IDS.map((mode) => ({
    mode,
    label: t(`photoRestore.modes.${mode}.label`),
    desc: t(`photoRestore.modes.${mode}.desc`),
  }));
}

/**
 * 잡 상태가 succeeded/failed 될 때까지 폴링
 */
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
      const err = new Error(job.error_message || i18n.t("photoRestore.jobFailed"));
      err.job = job;
      throw err;
    }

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
  throw new Error(i18n.t("photoRestore.timeout"));
}

/**
 * 사진첩 기존 사진 복원 (비동기 기본 → 폴링까지 완료 후 결과 반환)
 */
export async function restorePhoto(photoId, opts = {}) {
  const mode = opts.mode || "enhance";
  const faceEnhance = opts.faceEnhance !== false;
  const scale = opts.scale || 2;
  const useAsync = opts.async !== false;

  const enqueued = await client
    .post(`/photo-restore/photos/${photoId}/restore`, null, {
      params: {
        mode,
        face_enhance: faceEnhance,
        scale,
        confirm_points: true,
        async: useAsync,
      },
      timeout: RESTORE_TIMEOUT,
    })
    .then((r) => r.data);

  if (!useAsync || enqueued.status === "succeeded" || enqueued.restored_url) {
    return enqueued;
  }
  if (!enqueued.job_id) {
    return enqueued;
  }
  return waitForRestoreJob(enqueued.job_id, { onProgress: opts.onProgress });
}

export const adoptRestoredPhoto = (photoId, action = "replace") =>
  client
    .post(`/photo-restore/photos/${photoId}/adopt`, null, {
      params: { action },
    })
    .then((r) => r.data);

/** 잡 status·progress_pct → UI용 단계/라벨 */
export function getRestoreProgressMeta(jobOrProgress = {}, t = (k) => i18n.t(k)) {
  const status = jobOrProgress.status || jobOrProgress.stage || "";
  const pct = Math.max(0, Math.min(100, Number(jobOrProgress.progress_pct ?? jobOrProgress.pct) || 0));

  if (status === "failed" || status === "cancelled") {
    return { stage: "failed", label: t("photoRestore.restoreFailed"), pct, icon: "close-circle", spinning: false };
  }
  if (status === "succeeded" || pct >= 100) {
    return { stage: "done", label: t("photoRestore.done"), pct: 100, icon: "checkmark-circle", spinning: false };
  }
  if (status === "queueing") {
    return { stage: "queueing", label: t("photoRestore.queueing"), pct, icon: "sync-outline", spinning: true };
  }
  if (status === "queued" || pct < 8) {
    return { stage: "queued", label: t("photoRestore.queued"), pct: Math.max(pct, 2), icon: "ellipse-outline", spinning: true };
  }
  if (pct < 48) {
    return { stage: "preparing", label: t("photoRestore.preparing"), pct, icon: "scan-outline", spinning: true };
  }
  if (pct < 85) {
    return { stage: "restoring", label: t("photoRestore.running"), pct, icon: "sparkles-outline", spinning: true };
  }
  return { stage: "saving", label: t("photoRestore.savingResult"), pct, icon: "cloud-upload-outline", spinning: true };
}

export const DEFAULT_RESTORE_COSTS = {
  enhance: 100,
  color: 150,
  vintage: 30,
  bw: 30,
};
