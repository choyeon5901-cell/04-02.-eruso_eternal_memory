/**
 * erum2026 — Cloudflare Worker
 * 원본(서버)이 죽거나 MAINTENANCE=1 이면 점검 안내 페이지를 반환합니다.
 *
 * 배포:
 *   cd cloudflare/maintenance-worker
 *   npx wrangler login
 *   npx wrangler deploy
 *
 * 강제 점검 ON (대시보드 Variables 또는):
 *   npx wrangler secret put MAINTENANCE   → 값 1
 * OFF: MAINTENANCE 를 0 또는 삭제
 */

const MAINTENANCE_HTML = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="Cache-Control" content="no-store" />
  <title>일시 점검 중 · 영원한 기억</title>
  <style>
    :root {
      --navy: #1F3556;
      --gold: #C7A65B;
      --ink: #3D342C;
      --muted: #6B5E50;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 32px 20px;
      font-family: "Pretendard", "Noto Sans KR", sans-serif;
      color: var(--ink);
      background:
        radial-gradient(ellipse 80% 50% at 50% -10%, rgba(199,166,91,0.18), transparent 55%),
        linear-gradient(165deg, #1a2a45 0%, #243a5c 42%, #1F3556 100%);
    }
    .card {
      width: min(440px, 100%);
      background: rgba(255,252,247,0.96);
      border-radius: 18px;
      padding: 40px 32px 36px;
      text-align: center;
      box-shadow: 0 24px 60px rgba(0,0,0,0.28);
      border: 1px solid rgba(199,166,91,0.25);
    }
    .eyebrow {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--gold);
      margin: 0 0 14px;
    }
    h1 {
      margin: 0 0 12px;
      font-size: 24px;
      font-weight: 800;
      color: var(--navy);
      letter-spacing: -0.02em;
    }
    p {
      margin: 0;
      font-size: 15px;
      line-height: 1.65;
      color: var(--muted);
    }
    .dot {
      width: 10px; height: 10px;
      border-radius: 50%;
      background: var(--gold);
      margin: 0 auto 18px;
      animation: pulse 1.4s ease-in-out infinite;
    }
    @keyframes pulse {
      0%, 100% { opacity: 0.45; transform: scale(0.9); }
      50% { opacity: 1; transform: scale(1.15); }
    }
    .foot {
      margin-top: 28px;
      padding-top: 18px;
      border-top: 1px solid rgba(31,53,86,0.08);
      font-size: 12px;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="dot" aria-hidden="true"></div>
    <p class="eyebrow">Eternal Memory</p>
    <h1>잠시 서버 점검 중입니다</h1>
    <p>
      소스 반영을 위해 잠시 서버 점검 중입니다.<br />
      잠시 후 다시 접속해 주세요.
    </p>
    <p class="foot">이루소 · 영원한 기억 속으로</p>
  </div>
  <script>
    setInterval(function () {
      fetch(location.href, { method: "GET", cache: "no-store", headers: { "Accept": "text/html" } })
        .then(function (r) {
          if (r.ok && r.headers.get("X-Maintenance") !== "1") location.reload();
        })
        .catch(function () {});
    }, 30000);
  </script>
</body>
</html>`;

function maintenanceResponse() {
  return new Response(MAINTENANCE_HTML, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Maintenance": "1",
      "Retry-After": "60",
    },
  });
}

/** Cloudflare가 원본 장애 시 주는 상태코드 */
function isOriginDown(status) {
  return status === 521 || status === 522 || status === 523 || status === 524 || status === 525 || status === 526;
}

export default {
  async fetch(request, env, ctx) {
    const force = String(env.MAINTENANCE || "").trim();
    if (force === "1" || force.toLowerCase() === "true" || force.toLowerCase() === "on") {
      return maintenanceResponse();
    }

    const url = new URL(request.url);
    const accept = request.headers.get("Accept") || "";
    const isApi = url.pathname.startsWith("/api") || url.hostname.startsWith("api.");
    const wantsHtml = !isApi && accept.includes("text/html");

    try {
      // 동일 URL fetch → Worker 재진입 없이 원본(오리진)으로 전달
      const response = await fetch(request);

      if (wantsHtml && isOriginDown(response.status)) {
        return maintenanceResponse();
      }

      return response;
    } catch {
      if (wantsHtml) return maintenanceResponse();
      return new Response(JSON.stringify({ error: "service_unavailable", message: "서버 점검 중입니다." }), {
        status: 503,
        headers: { "Content-Type": "application/json", "X-Maintenance": "1" },
      });
    }
  },
};
