/**
 * CRA setupProxy
 * - 정적 번들 캐시 방지
 * - /api · /uploads → backend 프록시
 * - Elevisor 동시접속: userId / guestId presence
 * - 만료 클라이언트 자동 정리 (10초 주기) — 실시간 현행화
 */
const fs = require("fs");
const path = require("path");
const { createProxyMiddleware } = require("http-proxy-middleware");

const SEEN_PATH =
  process.env.ELEVISOR_HTTP_CLIENTS_FILE ||
  path.join("C:", "GitHub", "19-01. eruso_elevisor", ".exporters", "http-clients.json");
const ACCESS_LOG_PATH =
  process.env.ELEVISOR_ACCESS_LOG_FILE ||
  path.join("C:", "GitHub", "19-01. eruso_elevisor", ".exporters", "access-log.jsonl");
const ACCESS_STATE_PATH =
  process.env.ELEVISOR_ACCESS_LOG_STATE ||
  path.join("C:", "GitHub", "19-01. eruso_elevisor", ".exporters", "access-log-state.json");
/** heartbeat 30s 기준 — 2회 미수신 시 제외 */
const WINDOW_MS = Number(process.env.ELEVISOR_HTTP_WINDOW_MS || 60_000);
const PRUNE_EVERY_MS = Number(process.env.ELEVISOR_PRUNE_MS || 10_000);
const ACCESS_DEDUPE_SEC = 300;
const ACCESS_UI_LIMIT = 200;

/** @type {Map<string, { last: number, internal: boolean, via: string, kind: string, ip: string }>} */
const seen = new Map();
let flushTimer = null;
let pruneTimer = null;

function normalizeIp(ip) {
  if (!ip || typeof ip !== "string") return null;
  let v = ip.trim();
  if (v.startsWith("::ffff:")) v = v.slice(7);
  if (v === "::1") return "127.0.0.1";
  return v || null;
}

function isInternalIp(ip) {
  if (!ip) return false;
  if (ip === "127.0.0.1" || ip.startsWith("127.")) return true;
  if (/^10\./.test(ip)) return true;
  if (/^192\.168\./.test(ip)) return true;
  if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(ip)) return true;
  if (/^169\.254\./.test(ip)) return true;
  return false;
}

function clientIpFromReq(req) {
  const cf = req.headers["cf-connecting-ip"];
  if (cf) return { ip: normalizeIp(String(cf)), via: "cloudflare" };

  const xff = req.headers["x-forwarded-for"];
  if (xff) {
    const first = String(xff).split(",")[0];
    return { ip: normalizeIp(first), via: "xff" };
  }

  const trueClient = req.headers["true-client-ip"];
  if (trueClient) return { ip: normalizeIp(String(trueClient)), via: "true-client-ip" };

  return {
    ip: normalizeIp(req.socket && req.socket.remoteAddress),
    via: "direct",
  };
}

function pruneSeen(now = Date.now()) {
  let removed = 0;
  for (const [id, meta] of seen.entries()) {
    if (now - meta.last > WINDOW_MS) {
      seen.delete(id);
      removed += 1;
    }
  }
  return removed;
}

function sanitizeUrl(raw) {
  if (!raw) return "";
  try {
    let s = String(raw).trim();
    if (s.length > 200) s = s.slice(0, 200);
    s = s.replace(/[\u0000-\u001f\u007f]/g, "");
    return s;
  } catch {
    return "";
  }
}

function resolveAccessSite(url) {
  const raw = String(url || "").trim();
  if (!raw) return "other";
  let host = "";
  let pathname = "/";
  let port = "";
  try {
    if (/^https?:\/\//i.test(raw)) {
      const u = new URL(raw);
      host = String(u.hostname || "").replace(/^www\./i, "").toLowerCase();
      pathname = u.pathname || "/";
      port = u.port || "";
    } else {
      const lower = raw.toLowerCase();
      const m = lower.match(/^([^/:]+)(?::(\d+))?(\/.*)?$/);
      if (m && (m[1].includes(".") || m[1] === "localhost")) {
        host = m[1].replace(/^www\./, "");
        port = m[2] || "";
        pathname = m[3] || "/";
      } else if (lower.startsWith("/")) {
        pathname = lower.split("?")[0] || "/";
      }
    }
  } catch {
    /* ignore */
  }
  const p = String(pathname || "/").toLowerCase();
  if (host === "jesa-g.erum2026.co.kr" || host.startsWith("jesa-g.")) return "jesa_general";
  if (host === "jesa-p.erum2026.co.kr" || host.startsWith("jesa-p.")) return "jesa_premium";
  if (host === "jesa-3p.erum2026.co.kr" || host.startsWith("jesa-3p.")) return "jesa_3d";
  const isLocal = !host || host === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(host);
  if (isLocal) {
    if (port === "1000" || port === "5500" || port === "8080") return "homepage";
    if (port === "1500") return "jesa_general";
    if (port === "1600") return "jesa_premium";
    if (port === "1700" || port === "5175") return "jesa_3d";
  }
  if (host === "eruso.co.kr" || host.endsWith(".eruso.co.kr")) return "homepage";
  if (
    p === "/admin" ||
    p.startsWith("/admin/") ||
    p === "/admin-login" ||
    p.startsWith("/admin-login/") ||
    p === "/cms" ||
    p.startsWith("/cms/") ||
    p === "/consultations" ||
    p.startsWith("/consultations/") ||
    p.startsWith("/guide/display/admin")
  ) {
    return "admin";
  }
  if (
    p.startsWith("/memorials/wall") ||
    p.startsWith("/kiosk/memorial-wall") ||
    /\/memorial\/[^/]+\/(view|public)(\/|$)/.test(p)
  ) {
    return "public_memorial";
  }
  if (
    host === "erum2026.co.kr" ||
    (host.endsWith(".erum2026.co.kr") && !host.startsWith("jesa-"))
  ) {
    return "memorial";
  }
  if (port === "1500") return "jesa_general";
  if (port === "1600") return "jesa_premium";
  if (port === "1700" || port === "5175") return "jesa_3d";
  if (isLocal && p && p !== "/") return "memorial";
  return "other";
}

function formatAccessAt(tsSec) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(tsSec * 1000));
    const get = (t) => parts.find((p) => p.type === t)?.value || "00";
    return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
  } catch {
    return new Date(tsSec * 1000).toISOString();
  }
}

function dailyAccessLogPath(tsSec) {
  const stamp = formatAccessAt(tsSec).slice(0, 10).replace(/-/g, "");
  return path.join(path.dirname(ACCESS_LOG_PATH), "access-logs", `access-${stamp}.jsonl`);
}

function appendAccessLog({ id, kind, ip, via, url, internal }) {
  const cleanUrl = sanitizeUrl(url);
  const site = resolveAccessSite(cleanUrl);
  // 외부만 기본 기록. 홈페이지·제사당은 사내 IP여도 site 필터용으로 남김
  if (
    internal &&
    site !== "homepage" &&
    site !== "jesa_general" &&
    site !== "jesa_premium" &&
    site !== "jesa_3d"
  ) {
    return;
  }
  const key = String(id || "").trim() || (ip ? `ip:${ip}` : "");
  if (!key && !ip) return;
  const nowSec = Math.floor(Date.now() / 1000);
  try {
    let state = {};
    if (fs.existsSync(ACCESS_STATE_PATH)) {
      try {
        state = JSON.parse(fs.readFileSync(ACCESS_STATE_PATH, "utf8")) || {};
      } catch {
        state = {};
      }
    }
    const prev = state[key];
    let event = "seen";
    if (prev) {
      const same =
        prev.ip === String(ip || "") &&
        prev.url === cleanUrl &&
        nowSec - Number(prev.ts || 0) < ACCESS_DEDUPE_SEC;
      if (same) return;
      if (prev.url !== cleanUrl) event = "url_change";
    }
    const entry = {
      at: formatAccessAt(nowSec),
      ip: String(ip || ""),
      url: cleanUrl,
      kind: String(kind || "unknown"),
      via: String(via || "unknown"),
      event,
      site: resolveAccessSite(cleanUrl),
      ts: nowSec,
      id: key,
      internal: false,
    };
    const line = `${JSON.stringify(entry)}\n`;

    // 1) 일자별 서버 로그 (영구) — 항상 기록
    const daily = dailyAccessLogPath(nowSec);
    fs.mkdirSync(path.dirname(daily), { recursive: true });
    fs.appendFileSync(daily, line, "utf8");

    // 2) 화면용 hot (최근 20건)
    fs.mkdirSync(path.dirname(ACCESS_LOG_PATH), { recursive: true });
    fs.appendFileSync(ACCESS_LOG_PATH, line, "utf8");
    try {
      const raw = fs.readFileSync(ACCESS_LOG_PATH, "utf8");
      const lines = raw.split(/\r?\n/).filter(Boolean);
      if (lines.length > ACCESS_UI_LIMIT) {
        const kept = lines.slice(-ACCESS_UI_LIMIT);
        fs.writeFileSync(ACCESS_LOG_PATH, `${kept.join("\n")}\n`, "utf8");
      }
    } catch {
      /* ignore */
    }

    state[key] = { ts: nowSec, ip: String(ip || ""), url: cleanUrl };
    fs.writeFileSync(ACCESS_STATE_PATH, JSON.stringify(state), "utf8");
  } catch {
    /* ignore log errors */
  }
}

function buildMergedClients() {
  pruneSeen();
  /** @type {Map<string, { last: number, internal: boolean, via: string, kind: string, ip: string, url: string }>} */
  const merged = new Map();
  const now = Date.now();

  try {
    if (fs.existsSync(SEEN_PATH)) {
      const prev = JSON.parse(fs.readFileSync(SEEN_PATH, "utf8"));
      for (const c of prev.clients || []) {
        if (!c) continue;
        const id = c.id || (c.ip ? `ip:${c.ip}` : null);
        if (!id) continue;
        const lastMs = Number(c.last) * 1000;
        if (now - lastMs > WINDOW_MS) continue;
        merged.set(String(id), {
          last: lastMs,
          internal: !!c.internal,
          via: String(c.via || "unknown"),
          kind: String(c.kind || "unknown"),
          ip: String(c.ip || ""),
          url: sanitizeUrl(c.url || c.path || ""),
        });
      }
    }
  } catch (_) {
    /* ignore */
  }

  for (const [id, meta] of seen.entries()) {
    const prev = merged.get(id);
    if (!prev || meta.last >= prev.last) merged.set(id, meta);
  }
  return merged;
}

function flushSeen() {
  try {
    const dir = path.dirname(SEEN_PATH);
    fs.mkdirSync(dir, { recursive: true });
    const merged = buildMergedClients();
    // 메모리도 파일 기준으로 동기화(만료분 제거)
    seen.clear();
    for (const [id, meta] of merged.entries()) seen.set(id, meta);

    const clients = [...merged.entries()].map(([id, meta]) => ({
      id,
      kind: meta.kind,
      ip: meta.ip,
      url: meta.url || "",
      last: Math.floor(meta.last / 1000),
      internal: meta.internal,
      via: meta.via,
    }));
    fs.writeFileSync(
      SEEN_PATH,
      JSON.stringify({
        updatedAt: Math.floor(Date.now() / 1000),
        windowSeconds: Math.floor(WINDOW_MS / 1000),
        clients,
      }),
      "utf8"
    );
    return clients.length;
  } catch (err) {
    if (process.env.ELEVISOR_DEBUG) {
      // eslint-disable-next-line no-console
      console.warn("[elevisor] http-clients flush failed:", err.message);
    }
    return -1;
  }
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushSeen();
  }, 400);
}

function touchClient(id, kind, ip, via, url) {
  if (!id) return;
  const key = String(id);
  const prev = seen.get(key);
  const nextUrl = sanitizeUrl(url) || (prev && prev.url) || "";
  const internal = isInternalIp(ip);
  seen.set(key, {
    last: Date.now(),
    internal,
    via: via || "unknown",
    kind: kind || (key.startsWith("user:") ? "user" : key.startsWith("guest:") ? "guest" : "unknown"),
    ip: ip || "",
    url: nextUrl,
  });
  appendAccessLog({
    id: key,
    kind: kind || "unknown",
    ip: ip || "",
    via: via || "unknown",
    url: nextUrl,
    internal,
  });
  scheduleFlush();
}

function purgeAll() {
  seen.clear();
  try {
    const dir = path.dirname(SEEN_PATH);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      SEEN_PATH,
      JSON.stringify({
        updatedAt: Math.floor(Date.now() / 1000),
        windowSeconds: Math.floor(WINDOW_MS / 1000),
        clients: [],
      }),
      "utf8"
    );
  } catch (_) {
    /* ignore */
  }
}

function ensureAutoPrune() {
  if (pruneTimer) return;
  pruneTimer = setInterval(() => {
    flushSeen();
  }, PRUNE_EVERY_MS);
  if (pruneTimer.unref) pruneTimer.unref();
}

module.exports = function setupProxy(app) {
  ensureAutoPrune();

  function allowElevisorCors(req, res) {
    const origin = String(req.headers.origin || "");
    let allow = false;
    if (origin) {
      try {
        const h = new URL(origin).hostname.toLowerCase();
        allow =
          h === "localhost" ||
          h === "127.0.0.1" ||
          h === "eruso.co.kr" ||
          h.endsWith(".eruso.co.kr") ||
          h === "erum2026.co.kr" ||
          h.endsWith(".erum2026.co.kr");
      } catch {
        allow = false;
      }
    }
    if (allow && origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, X-Elevisor-Client-Id, X-Elevisor-Client-Kind, X-Elevisor-Url"
      );
    }
  }

  app.use((req, res, next) => {
    if (
      req.path.startsWith("/static/")
      || req.path.startsWith("/assets/videos/")
      || req.path === "/index.html"
      || req.path === "/"
    ) {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.setHeader("CDN-Cache-Control", "no-store");
      res.setHeader("Cloudflare-CDN-Cache-Control", "no-store");
    }
    next();
  });

  app.options("/__elevisor/ping", (req, res) => {
    allowElevisorCors(req, res);
    res.setHeader("Cache-Control", "no-store");
    res.status(204).end();
  });

  app.get("/__elevisor/ping", (req, res) => {
    try {
      allowElevisorCors(req, res);
      const { ip, via } = clientIpFromReq(req);
      const id =
        req.query.clientId ||
        req.headers["x-elevisor-client-id"];
      const kind =
        req.query.kind ||
        req.headers["x-elevisor-client-kind"] ||
        (String(id || "").startsWith("user:") ? "user" : "guest");
      const url =
        req.query.url ||
        req.headers["x-elevisor-url"] ||
        "";
      const retire = req.query.retire ? String(req.query.retire) : "";
      if (retire && retire.startsWith("guest:")) {
        seen.delete(retire);
      }
      if (id) touchClient(String(id), String(kind), ip, via, url);
      else scheduleFlush();
      res.setHeader("Cache-Control", "no-store");
      res.json({
        ok: true,
        id: id ? String(id) : null,
        kind,
        internal: isInternalIp(ip),
        url: sanitizeUrl(url) || null,
        retired: retire || null,
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err && err.message) });
    }
  });

  app.get("/__elevisor/clients", (req, res) => {
    flushSeen();
    const scope = String(req.query.scope || "all");
    let rows = [...seen.entries()].map(([id, meta]) => ({
      id,
      kind: meta.kind,
      ip: meta.ip,
      url: meta.url || "",
      internal: meta.internal,
      via: meta.via,
      ageSeconds: Math.floor((Date.now() - meta.last) / 1000),
    }));
    if (scope === "external") rows = rows.filter((r) => !r.internal);
    if (scope === "internal") rows = rows.filter((r) => r.internal);
    res.json({
      windowSeconds: Math.floor(WINDOW_MS / 1000),
      pruneEverySeconds: Math.floor(PRUNE_EVERY_MS / 1000),
      clients: rows,
    });
  });

  /** 만료분만 정리 */
  app.post("/__elevisor/prune", (req, res) => {
    const before = seen.size;
    const count = flushSeen();
    res.json({ ok: true, mode: "prune", before, after: count });
  });
  app.get("/__elevisor/prune", (req, res) => {
    const before = seen.size;
    const count = flushSeen();
    res.json({ ok: true, mode: "purge-expired", before, after: count });
  });

  /** 전체 초기화 */
  app.post("/__elevisor/purge", (req, res) => {
    purgeAll();
    res.json({ ok: true, mode: "purge-all", clients: 0 });
  });
  app.get("/__elevisor/purge", (req, res) => {
    purgeAll();
    res.json({ ok: true, mode: "purge-all", clients: 0 });
  });

  const target = process.env.REACT_APP_PROXY_TARGET || "http://127.0.0.1:1210";

  app.use(
    "/api",
    createProxyMiddleware({
      target,
      changeOrigin: true,
      logLevel: "warn",
    })
  );

  app.use(
    "/uploads",
    createProxyMiddleware({
      target,
      changeOrigin: true,
      logLevel: "warn",
    })
  );
};
