# 디퓨전 공간 일관성 + 3DGS 추모 아바타

## Goal

SadTalker처럼 입 주변만 움직이는 토킹헤드 결과를 넘어서, 얼굴, 고개, 어깨, 상체의 작은 움직임과 공간감이 유지되는 전신형 추모 아바타를 만든다.

## Pipeline

1. 참고 사진 수집
2. 디퓨전 기반 아바타 소스 생성
3. 공간 일관성 제약 적용
4. 3D Gaussian Splatting 장면 재구성
5. 음성 기반 립싱크와 상체 모션 생성
6. 3DGS 카메라 경로 렌더링
7. 가족 검수용 MP4와 3D 산출물 저장

## Spatial Consistency

- 얼굴 정체성 고정
- 의상, 조명, 배경 구조 고정
- 프레임 간 깊이와 포즈 변화 제한
- 상체 움직임은 작고 느리게 유지
- 입, 눈, 고개, 어깨 움직임이 같은 발화 리듬을 따르도록 동기화

## 3DGS Role

- 단일 프레임 합성이 아니라 3D 공간 안에서 인물을 재구성한다.
- 부드러운 카메라 이동과 상체 움직임을 같은 공간 좌표계에서 렌더링한다.
- `.ply`, `.splat`, `.ksplat`, `.glb` 같은 중간 산출물을 보관해 재렌더링과 품질 검수를 가능하게 한다.

## Backend Contract

환경 변수 `AVATAR_ENGINE_PROVIDER=diffusion_3dgs`를 설정하면 백엔드는 `DIFFUSION_3DGS_DIR` 아래의 `DIFFUSION_3DGS_SCRIPT`를 실행한다.

실행 스크립트는 다음 인자를 받는다.

- `--manifest`
- `--source-image`
- `--reference-image`
- `--driven-audio`
- `--output-dir`
- `--renderer 3d_gaussian_splatting`
- `--spatial-consistency depth_pose_temporal`
- `--camera-path gentle_orbit`
- `--full-body-motion`

`output-dir` 안에 생성된 최신 MP4가 최종 추모 아바타 영상으로 등록된다. 3DGS 산출물은 프론트에서 별도 링크로 노출한다.

## Source Module Strategy

프로젝트 안에 직접 들고 갈 수 있는 엔진은 상용 API가 아니라 오픈소스 계열로 한정한다. 기본 후보는 다음 순서로 검토한다.

1. `LivePortrait`: SadTalker보다 자연스러운 얼굴, 고개, 표정 움직임을 목표로 하는 1차 대체 엔진
2. `MuseTalk`: 음성 기반 립싱크 품질 보강용 엔진
3. `EchoMimic` 또는 `Hallo`: 더 풍부한 오디오 기반 초상 애니메이션 후보
4. `EchoMimicV2` 등 반신/상체 계열: 전신에 가까운 움직임이 필요할 때 별도 GPU 환경에서 검토

각 엔진은 `ai_engines/{EngineName}/run_pipeline.py` 형태의 공통 계약을 맞춘다. 백엔드는 특정 모델 내부 구현을 알지 않고, 입력 사진과 음성, 출력 폴더만 넘기고 MP4 결과를 회수한다.

## Commercial Quality Boundary

HeyGen 같은 상용 API는 프로젝트 안에 소스를 내려받아 업데이트하는 방식이 아니라 외부 서비스 호출 방식이다. 따라서 고품질 전신 아바타, 장시간 영상, 고객 납품용 결과는 API 비용을 사전 고지하고 결제 후 생성하는 흐름으로 둔다.

오픈소스 로컬 모듈은 5초 미만 무료 샘플을 제공하되, 5초 이상은 GPU 사용량과 재시도 비용이 생기므로 API 기준 단가와 같은 방식으로 과금한다.

## MVP Configuration

```env
AVATAR_ENGINE_PROVIDER=diffusion_3dgs
DIFFUSION_3DGS_DIR=C:\GitHub\04-01. eruso_eternal_memory\ai_engines\Diffusion3DGS
DIFFUSION_3DGS_PYTHON=python
DIFFUSION_3DGS_SCRIPT=run_pipeline.py
DIFFUSION_3DGS_BODY_MOTION=true
DIFFUSION_3DGS_CAMERA_PATH=gentle_orbit
DIFFUSION_3DGS_SPATIAL_CONSISTENCY=depth_pose_temporal
DIFFUSION_3DGS_STEPS=28
DIFFUSION_3DGS_GUIDANCE_SCALE=4.5
DIFFUSION_3DGS_IDENTITY_LOCK=high
```

## Fallback

3DGS 엔진이 아직 설치되지 않았거나 실행에 실패하면 기존 서버 MP4 미리보기로 대체한다. 이때 API 응답에는 `engine_status`가 포함되어 어떤 설정이 빠졌는지 확인할 수 있다.
