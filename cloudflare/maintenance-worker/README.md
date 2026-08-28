# Cloudflare 점검 페이지 (서버 전원 OFF에도 표시)

도메인 `erum2026.co.kr` 은 이미 Cloudflare NS를 쓰고 있습니다.
아래 Worker를 배포하면 **원본 서버가 꺼져도** Cloudflare가 안내 페이지를 보여줍니다.

## 1. 로그인 · 배포

```powershell
cd cloudflare\maintenance-worker
npx wrangler login
npx wrangler deploy
```

## 2. 라우트 연결 (필수)

Cloudflare Dashboard → Workers & Pages → `eruso-maintenance` → Settings → Domains & Routes → Add route:

| Route | Zone |
|-------|------|
| `erum2026.co.kr/*` | erum2026.co.kr |
| `www.erum2026.co.kr/*` | erum2026.co.kr |
| `api.erum2026.co.kr/*` | erum2026.co.kr (선택) |

DNS 레코드는 **Proxied (주황 구름)** 이어야 합니다.

## 3. 강제 점검 ON/OFF (서버 살아 있어도)

대시보드 → Worker → Settings → Variables → `MAINTENANCE`

- `1` = 무조건 점검 페이지
- `0` = 원본 연결, 원본 죽으면 자동으로 점검 페이지

또는:

```powershell
npx wrangler secret put MAINTENANCE
# 값으로 1 입력
```

## 동작

| 상황 | 결과 |
|------|------|
| 서버 정상 | 기존 사이트 그대로 |
| 서버 전원 OFF / 521·522 | 점검 안내 페이지 |
| `MAINTENANCE=1` | 점검 안내 페이지 |

문구: 「소스 반영을 위해 잠시 서버 점검 중입니다.」
