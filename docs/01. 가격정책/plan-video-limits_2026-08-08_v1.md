# 추모영상 컷 수 정책 — 2026-08-08_v1

> 원본 `pricing-policy.md`를 덮어쓰지 않고, **일자_버전**으로 기록합니다.  
> 런타임 상수: `backend/app/constants/pricing.py` · DB: `028_plan_video_limits.sql`

## 결정 요지

| 요금제 | 추모영상 | 이유 |
|--------|----------|------|
| FREE (체험) | **1컷** | 체험용 유지 |
| PRESERVE (시작/보존) | **1컷** | 공유 대비 하위 차별 |
| SHARE (공유) | **2컷** | 시작보다 차별화 |
| ETERNAL (영속) | **3컷** | 3년 이용권 · 가입자 소수 전제 |

## 구현 메모

- 요금제 비교·플랜 API `features.videos`에 반영됨.
- **현재 배경영상 저장은 추모관당 1슬롯** (`bg_video_*`). 2·3컷 실제 업로드·전환 UI는 후속 과제.
- 한도 숫자는 정책·표시를 먼저 맞춘 상태이며, 멀티 영상 테이블/게이트는 별도 개발.

## 적용

```sql
-- MariaDB (호스트 1240 등)
SOURCE backend/db/migrations/028_plan_video_limits.sql;
```
