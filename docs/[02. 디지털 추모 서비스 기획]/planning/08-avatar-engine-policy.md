# 추모 아바타 엔진 운영 정책

## Direction

추모 아바타는 무료 기능으로 무제한 제공하지 않는다. 품질 요구와 생성 시간이 올라갈수록 GPU, 모델 유지, 외부 API 비용이 커지므로 무료 체험, 로컬 오픈소스, 상용 API를 분리한다.

## Engine Tiers

| Tier | Engine | 운영 방식 | 과금 기준 |
| --- | --- | --- | --- |
| MVP Preview | `local_ffmpeg` | 사진 슬라이드 기반 로컬 MP4 | 무료 |
| Local Open Source | `LivePortrait`, `MuseTalk`, `EchoMimic`, `Hallo` | 프로젝트 내부 `ai_engines` 모듈 | 5초 미만 무료, 5초 이상 유료 |
| Spatial/3D Research | `diffusion_3dgs` | 공간 일관성, 3DGS 계약 러너 또는 실제 연구 모델 | 5초 미만 무료, 5초 이상 유료 |
| Commercial API | `heygen_avatar_iv` | 외부 API 호출 | 항상 유료 |

## Pricing Rule

기본 정책은 다음과 같다.

- 오픈소스 로컬 모듈은 고객 설득용 5초 미만 샘플만 무료로 제공한다.
- 5초 이상 생성은 전체 생성 길이를 기준으로 초 단위 과금한다.
- API 기준 단가는 우선 `AVATAR_API_REFERENCE_USD_PER_MINUTE=3.00`으로 둔다.
- HeyGen Avatar IV Photo Avatar 같은 상용 API는 외부 공급사 비용이 발생하므로 무료 제공하지 않는다.
- 실패, 재시도, 품질 보정은 운영 정책을 별도로 둔다. 초기에는 운영자 승인 후 1회 재생성만 무료로 검토한다.

## Product Copy

사용자에게는 기술명보다 결과와 비용 기준을 먼저 설명한다.

- 무료 샘플: "5초 미만의 짧은 아바타 미리보기를 만들어 분위기를 확인합니다."
- 유료 생성: "긴 영상 또는 고품질 아바타 생성은 영상 길이에 따라 사전 견적 후 진행합니다."
- 상용 API: "외부 고품질 아바타 엔진을 사용하는 경우 별도 생성 비용이 포함됩니다."

## Backend Policy

백엔드는 `app.services.avatar_pricing`에서 견적 정책을 계산한다.

- `AVATAR_OPEN_SOURCE_FREE_SECONDS=5`
- `AVATAR_API_REFERENCE_USD_PER_MINUTE=3.00`
- `HEYGEN_AVATAR_IV_PHOTO_USD_PER_MINUTE=3.00`
- `HEYGEN_AVATAR_IV_DIGITAL_TWIN_USD_PER_MINUTE=4.00`
- `HEYGEN_AVATAR_III_USD_PER_MINUTE=1.00`

아바타 생성 응답에는 `billing_estimate`를 붙여 프론트에서 결제 확인, 무료/유료 뱃지, 사전 견적 문구에 사용할 수 있게 한다.

## Implementation Roadmap

1. LivePortrait를 `ai_engines/LivePortrait`에 소스 모듈로 연결한다.
2. MuseTalk를 립싱크 보강 모듈로 연결한다.
3. EchoMimic 또는 Hallo를 품질 비교 후보로 붙인다.
4. 실제 GPU 서버 또는 RunPod/Vast.ai 같은 임시 GPU 환경에서 5초, 10초, 30초 샘플을 비교한다.
5. 고객 납품용 품질 기준을 넘지 못하면 HeyGen급 API를 유료 옵션으로만 제공한다.
