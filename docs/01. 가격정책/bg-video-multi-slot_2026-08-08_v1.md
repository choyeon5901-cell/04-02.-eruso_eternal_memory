# 배경영상 멀티 슬롯 구현 — 2026-08-08 v1

## 한도 (요금제)
| Plan | videos |
|------|--------|
| FREE / PRESERVE | 1 |
| SHARE | 2 |
| ETERNAL | 3 |

## DB
- `backend/db/migrations/028_plan_video_limits.sql` — plan_features.videos
- `backend/db/migrations/029_memorial_bg_videos.sql` — `memorial_room_bg_videos` + 레거시 이관

## API (`/api/app/memorial/...`)
| Method | Path | 설명 |
|--------|------|------|
| GET | `/{id}/background-videos` | 목록·한도·활성 id |
| POST | `/{id}/background-video` | 업로드 (한도 1이면 교체, 초과 시 403) |
| POST | `/{id}/background-videos/activate` | `{ track_id }` 활성 전환 |
| DELETE | `/{id}/background-videos/{track_id}` | 단일 삭제 |
| DELETE | `/{id}/background-video` | 전체 삭제 (레거시) |
| GET | `/{id}/background-video/status` | 활성 미러 상태 |
| PATCH | `/{id}/hero-type` | image \| video |

활성 클립은 `memorial_rooms.bg_video_*`에 동기화 → 공개관은 기존 필드만 사용.

## FE
- `memorialRoomApi.js`: list / activate / deleteTrack
- `MemorialDetail.js` 배경영상 탭: 컷 목록, 추가, 공개 재생 전환, 삭제
