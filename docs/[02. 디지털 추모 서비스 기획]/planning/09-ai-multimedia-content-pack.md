# AI 기반 멀티미디어 추모 콘텐츠 팩

## Goal

단조로운 텍스트 생성 기능을 넘어, 사용자가 입력한 사연 키워드와 사진을 바탕으로 즉시 공유 가능한 디지털 추모 콘텐츠 팩을 생성한다.

## MVP Output

- AI 추모 캘리그래피 카드뉴스 PNG
- 감성 추모 시문 3줄
- 추모 플레이리스트 추천
- 향후 음악 생성 API에 넘길 BGM 생성 프롬프트
- 모바일 추모 앨범 공유 URL
- QR 코드 이미지
- 카카오톡 공유용 링크와 공유 문구

## Menu Decision

상세 페이지 안에 별도 탭 `AI 콘텐츠팩`으로 제공한다. 위치 안내와 단순 텍스트 생성은 `위치/콘텐츠` 탭에 남기고, 카드뉴스, BGM, QR 공유처럼 완성 산출물이 나오는 흐름은 별도 메뉴로 분리한다.

## Backend Flow

1. 사용자가 사연, 무드, 사진을 입력한다.
2. 백엔드가 Gemma-2-2B/Ollama용 엄격 프롬프트를 구성한다.
3. `OLLAMA_CONTENT_PACK_ENABLED=true`이면 Ollama를 호출하고, 실패하거나 비활성 상태면 로컬 템플릿으로 안전하게 대체한다.
4. Pillow로 모바일 카드뉴스 PNG를 렌더링한다.
5. QR 이미지를 생성한다.
6. 플레이리스트와 음악 생성 프롬프트를 함께 반환한다.

## Storage Policy

초기 개발 단계는 `backend/app/uploads/restoration/room_{id}`에 저장한다. 상용화 시점에는 카드뉴스, QR, 업로드 사진, 음악 파일을 S3 또는 네이버 클라우드 Object Storage로 분리한다.

## Environment

```env
OLLAMA_CONTENT_PACK_ENABLED=false
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=gemma2:2b
MEDIA_STORAGE_MODE=local_uploads
MEDIA_OBJECT_STORAGE_BUCKET=
```
