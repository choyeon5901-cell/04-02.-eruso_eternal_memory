# STEP 4 — 추모관 배경영상 기능 구현 지시서

> 앱(RN) + 웹(공개추모관) HERO 영역에 가족이 업로드한 배경영상을 재생하는 기능.
> 서버 부하와 사용자 UX 사이의 균형을 최우선으로 판단하며 구현.

---

## 0. 결정된 스펙 (사용자 확정)

| 항목 | 값 |
|---|---|
| 적용 범위 | **앱 + 웹 둘 다** (동일한 `bg_video_url` 공유) |
| 지원 포맷 | 다양한 포맷 (mp4·mov·webm·hevc 등) → **서버가 mp4/h264로 정규화** |
| 최대 파일 크기 | **50MB** (업로드 시점 기준) |
| 최대 재생 길이 | **15초** |
| 재생 방식 | **자동재생 · 무음 · 루프** |
| 폴백 | 영상 없으면 기존 이미지 (`memorial.image_url`) |

---

## 1. 서버 부하 판단 가이드 (구현자가 사전 숙지)

**배경영상은 무한 재생 자원이다.** 이미지와 달리 조회할 때마다 스트리밍 트래픽이 발생한다. 단순 "50MB·15초" 제한만으로는 서버가 죽는다. 아래 5중 방어를 반드시 적용한다.

### 1-1. 업로드 시점 — Hard limits

```
[클라이언트 게이트] — 서버 리소스 절약
  ├─ 파일 크기 > 50MB → 즉시 거부 (업로드 시도 X)
  ├─ 재생 길이 > 15초 → 즉시 거부 (expo-video-thumbnails 또는 native probe)
  ├─ 해상도 > 1920×1920 → 경고 + 축소 유도
  └─ 확장자 whitelist: mp4, mov, m4v, webm, hevc, avi, mkv (기타 거부)

[서버 게이트] — 이중 방어 (클라이언트 우회 대비)
  ├─ Multer/formidable file size limit = 50MB (미들웨어 레벨)
  ├─ ffprobe로 duration 재검증 → > 15.5초면 거부 (0.5초 여유)
  ├─ ffprobe로 codec 검증 → 지원 포맷 아니면 거부
  └─ 업로드 완료 후 바이러스 스캔 (선택, ClamAV)
```

### 1-2. 정규화 (Normalization) — 핵심 방어선

**모든 업로드 영상은 서버에서 mp4/h264/aac로 재인코딩한다.**

이유: 클라이언트가 올린 원본을 그대로 서빙하면 코덱 호환성·용량이 제각각이라 CDN 캐시 효율이 떨어지고, iOS Safari가 재생 못하는 경우가 발생함.

```bash
# ffmpeg 정규화 표준 커맨드
ffmpeg -i <input> \
  -c:v libx264 -profile:v main -level 3.1 -pix_fmt yuv420p \
  -crf 28 -preset medium \
  -vf "scale='min(1080,iw)':-2" \
  -c:a aac -b:a 64k -ac 1 \
  -movflags +faststart \
  -t 15 \
  <output.mp4>
```

**정규화 결과 예측 크기:**
- 15초 × 1080p × CRF 28 ≈ **3~8MB** (원본 50MB → 90% 이상 감소)
- 서빙 대역폭이 원본의 1/10 수준으로 감소

**정규화 실패 시 처리:**
- 큐잉: BullMQ / Celery로 백그라운드 처리 (업로드 API는 즉시 응답)
- 실패 알림: 가족에게 푸시/이메일 "영상 처리 실패, 다시 시도해주세요"
- 원본 폐기: 정규화 완료 후 원본 파일 삭제 (스토리지 절약)

### 1-3. 저장 및 서빙 — CDN 필수

```
[스토리지] AWS S3 또는 Cloudflare R2
  ├─ 원본: /originals/<uuid>.<ext> (정규화 완료 후 삭제)
  ├─ 정규화본: /videos/<uuid>.mp4 (서빙용)
  └─ 포스터 프레임: /posters/<uuid>.jpg (첫 프레임, 클라이언트 로딩 중 표시)

[CDN] CloudFront / CloudFlare
  ├─ Cache-Control: public, max-age=2592000 (30일)
  ├─ Range 요청 지원 (Partial Content) — 필수
  ├─ 지역별 엣지 서빙 (한국 리전 우선)
  └─ Hotlink 방지 (Referer 검증)

[대역폭 상한] — 폭주 방어
  ├─ 추모관당 월 100GB 초과 시 알림
  ├─ 1000GB 초과 시 자동 정지 + 가족에게 안내
  └─ WAF Rate Limiting: 동일 IP 초당 5요청 이상 429
```

### 1-4. 클라이언트 재생 최적화 — 트래픽 절감

```
[모바일 데이터 감지]
  ├─ 앱: NetInfo.type === 'cellular' → 자동재생 OFF (사용자 탭 시 재생)
  ├─ 웹: navigator.connection.saveData === true → 자동재생 OFF
  └─ 사용자 설정에서 강제 활성/비활성 가능

[가시성 감지] — Intersection Observer
  ├─ HERO 화면 밖으로 스크롤 → 재생 일시정지
  ├─ 다른 탭으로 이동 → visibilitychange 이벤트로 정지
  └─ 재진입 시 재개

[Preload 전략]
  ├─ preload="metadata" (초기 로드 시 헤더만)
  ├─ 포스터 이미지 먼저 표시
  └─ 사용자가 HERO 영역 진입 후 실제 다운로드 시작
```

### 1-5. 관측 및 조기 경보

```
[메트릭 수집]
  ├─ 영상 재생 요청 수 (일별)
  ├─ 정규화 성공/실패율
  ├─ 평균 파일 크기
  ├─ CDN egress (GB/일)
  └─ 스토리지 사용량 (GB/추모관)

[알림 임계값]
  ├─ CDN egress 일 100GB 초과 → 슬랙 알림
  ├─ 정규화 실패율 10% 초과 → 즉시 알림
  ├─ 스토리지 500GB 초과 → 정리 계획 검토
  └─ 단일 영상 재생 1M회 초과 → 인기 콘텐츠 별도 캐싱
```

**핵심 원칙**: 배경영상은 **가족의 정성**이지 **필수 기능이 아니다.** 서버가 위태로우면 즉시 이미지 폴백으로 전환한다.

---

## 2. 데이터 모델 변경

### 2-1. DB 마이그레이션

```sql
-- memorial 테이블에 컬럼 추가
ALTER TABLE memorial ADD COLUMN bg_video_url VARCHAR(500) NULL;
ALTER TABLE memorial ADD COLUMN bg_video_poster_url VARCHAR(500) NULL;
ALTER TABLE memorial ADD COLUMN bg_video_duration DECIMAL(4,2) NULL;
ALTER TABLE memorial ADD COLUMN bg_video_size_bytes BIGINT NULL;
ALTER TABLE memorial ADD COLUMN bg_video_uploaded_at TIMESTAMP NULL;
ALTER TABLE memorial ADD COLUMN bg_video_status VARCHAR(20) DEFAULT 'none';
  -- 'none' | 'processing' | 'ready' | 'failed'

CREATE INDEX idx_memorial_bg_video_status ON memorial(bg_video_status)
  WHERE bg_video_status IN ('processing', 'failed');
```

**필드 의미:**
- `bg_video_url`: 정규화된 mp4 CDN URL (서빙용)
- `bg_video_poster_url`: 첫 프레임 jpg URL (로딩 폴백)
- `bg_video_duration`: 재생 길이 (초, 소수점 2자리)
- `bg_video_size_bytes`: 정규화 후 파일 크기 (통계용)
- `bg_video_uploaded_at`: 업로드 완료 시각
- `bg_video_status`: 처리 상태 (클라이언트에 표시)

### 2-2. API 스펙

**업로드**
```
POST /api/app/memorial/{id}/background-video
Content-Type: multipart/form-data

Body:
  video: File (필수)
  duration: number (클라이언트 측정값, 검증용)

Response 200 (즉시 응답, 처리는 백그라운드):
{
  "status": "processing",
  "estimated_ready_seconds": 30,
  "temp_poster_url": "..."
}

Response 4xx:
  400: 파일 크기 초과 / 길이 초과 / 포맷 미지원
  413: Payload Too Large (Multer limit)
  422: 재검증 실패 (ffprobe)
```

**상태 조회 (폴링)**
```
GET /api/app/memorial/{id}/background-video/status

Response:
{
  "status": "ready" | "processing" | "failed" | "none",
  "bg_video_url": "...",
  "bg_video_poster_url": "...",
  "bg_video_duration": 14.32,
  "error_message": null | "지원하지 않는 코덱입니다"
}
```

**삭제**
```
DELETE /api/app/memorial/{id}/background-video

Response 200:
{ "status": "none" }
```

**메모리얼 조회 응답에 추가**
```json
{
  "id": "...",
  "name": "...",
  "image_url": "...",         // 기존 이미지 (폴백)
  "bg_video_url": "...",      // 신규 (nullable)
  "bg_video_poster_url": "...",
  "bg_video_status": "ready"
}
```

---

## 3. 앱(RN) 구현

### 3-1. 라이브러리 확인 및 설치

**확인:**
```bash
# expo-video 설치 여부
grep '"expo-video"' package.json
```

**미설치 시:**
```bash
npx expo install expo-video expo-video-thumbnails
```

**용도:**
- `expo-video`: 배경영상 재생 (expo-av 대체, expo-av는 deprecated)
- `expo-video-thumbnails`: 업로드 전 duration 검증

### 3-2. LifeTab에 "배경영상 변경" 버튼 추가

**위치**: `src/screens/MemorialDetailScreen.js` 내 `LifeTab` 컴포넌트 (또는 별도 관리 화면)

**단, 삶 탭은 조문객도 보는 화면이므로 "가족(관리자)만" 볼 수 있어야 함.**

```js
// LifeTab 내부
{isOwner && (
  <View style={S.ownerActions}>
    <TouchableOpacity onPress={handlePickBgVideo} style={S.bgVideoBtn}>
      <Ionicons name={ICONS.videocam} size={16} color={C.gold600} />
      <Text style={S.bgVideoBtnText}>배경영상 변경</Text>
    </TouchableOpacity>
    {memorial.bg_video_status === 'processing' && (
      <Text style={S.bgVideoStatus}>영상 처리 중... 잠시 후 자동 반영됩니다</Text>
    )}
    {memorial.bg_video_url && (
      <TouchableOpacity onPress={handleRemoveBgVideo}>
        <Text style={S.bgVideoRemove}>배경영상 제거</Text>
      </TouchableOpacity>
    )}
  </View>
)}
```

**추가 필요 아이콘**: `iconMap.js`에 `videocam: "videocam-outline"` 추가 (없다면).

### 3-3. 업로드 핸들러

```js
async function handlePickBgVideo() {
  // 1. 권한
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert('권한 필요', '갤러리 접근 권한이 필요합니다');
    return;
  }

  // 2. 갤러리 열기 (동영상만)
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Videos,
    allowsEditing: true,
    videoMaxDuration: 15,        // iOS만 지원, Android는 사후 검증
    quality: 0.7,
  });

  if (result.canceled) return;
  const asset = result.assets[0];

  // 3. 클라이언트 검증 — Hard limits
  // 3-a. 파일 크기
  if (asset.fileSize && asset.fileSize > 50 * 1024 * 1024) {
    Alert.alert(
      '용량 초과',
      `50MB 이하 영상만 업로드 가능합니다.\n(현재 ${(asset.fileSize / 1024 / 1024).toFixed(1)}MB)`
    );
    return;
  }

  // 3-b. 재생 길이 (Android 대비 재검증)
  const duration = asset.duration ? asset.duration / 1000 : null;
  if (duration && duration > 15.5) {
    Alert.alert(
      '길이 초과',
      `15초 이하 영상만 업로드 가능합니다.\n(현재 ${duration.toFixed(1)}초)`
    );
    return;
  }

  // 4. 확인 다이얼로그 (서버 부하 인식 UX)
  Alert.alert(
    '배경영상 업로드',
    '영상은 처리에 30초~1분 정도 소요됩니다. 계속하시겠어요?',
    [
      { text: '취소', style: 'cancel' },
      { text: '업로드', onPress: () => uploadBgVideo(asset, duration) },
    ]
  );
}

async function uploadBgVideo(asset, duration) {
  setUploading(true);
  try {
    const formData = new FormData();
    formData.append('video', {
      uri: asset.uri,
      name: `bg-${Date.now()}.mp4`,
      type: 'video/mp4',
    });
    if (duration) formData.append('duration', String(duration));

    const res = await fetch(`${API_BASE}/api/app/memorial/${memorial.id}/background-video`, {
      method: 'POST',
      body: formData,
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || '업로드 실패');
    }

    // 5. 처리 완료 폴링 시작
    startBgVideoPolling();
    Alert.alert('업로드 완료', '영상 처리가 완료되면 자동으로 반영됩니다');
  } catch (e) {
    Alert.alert('업로드 실패', e.message);
  } finally {
    setUploading(false);
  }
}

// 처리 상태 폴링 (10초 간격, 최대 5분)
function startBgVideoPolling() {
  let attempts = 0;
  const poll = async () => {
    if (attempts++ > 30) return; // 5분 초과 시 중단
    const res = await fetch(`${API_BASE}/api/app/memorial/${memorial.id}/background-video/status`);
    const data = await res.json();
    if (data.status === 'ready') {
      // memorial 상태 갱신 → HERO 영상으로 전환
      setMemorial(prev => ({ ...prev, ...data }));
    } else if (data.status === 'failed') {
      Alert.alert('처리 실패', data.error_message || '다시 시도해주세요');
    } else {
      setTimeout(poll, 10000);
    }
  };
  setTimeout(poll, 10000);
}
```

### 3-4. HERO 영역 영상 재생

```js
// MemorialDetailScreen.js의 Hero 컴포넌트
import { VideoView, useVideoPlayer } from 'expo-video';
import NetInfo from '@react-native-community/netinfo';

function Hero({ memorial }) {
  const [isCellular, setIsCellular] = useState(false);
  const [shouldPlayVideo, setShouldPlayVideo] = useState(true);

  useEffect(() => {
    // 셀룰러 감지 → 자동재생 판단
    NetInfo.fetch().then(state => {
      setIsCellular(state.type === 'cellular');
      // 셀룰러이고 저용량 모드가 아닐 때만 자동재생
      if (state.type === 'cellular' && state.details?.isConnectionExpensive) {
        setShouldPlayVideo(false);
      }
    });
  }, []);

  const hasVideo = memorial.bg_video_url && memorial.bg_video_status === 'ready';
  const player = useVideoPlayer(hasVideo ? memorial.bg_video_url : null, (p) => {
    p.loop = true;
    p.muted = true;
    if (shouldPlayVideo) p.play();
  });

  return (
    <View style={S.hero}>
      {hasVideo && shouldPlayVideo ? (
        <>
          {/* 포스터 이미지 먼저 표시, 영상 로드 완료 시 페이드아웃 */}
          <Image
            source={{ uri: memorial.bg_video_poster_url || memorial.image_url }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
          <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            nativeControls={false}
          />
        </>
      ) : (
        <ImageBackground
          source={{ uri: memorial.image_url || defaultHeroImg }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      )}
      <LinearGradient
        colors={['rgba(31,53,86,0.05)', 'rgba(31,53,86,0.7)']}
        style={StyleSheet.absoluteFill}
      />
      {/* 셀룰러 재생 안내 (선택) */}
      {isCellular && hasVideo && !shouldPlayVideo && (
        <TouchableOpacity
          onPress={() => setShouldPlayVideo(true)}
          style={S.playVideoHint}
        >
          <Text style={S.playVideoHintText}>▶ 데이터로 배경영상 재생</Text>
        </TouchableOpacity>
      )}
      {/* NAV 버튼들 */}
      ...
    </View>
  );
}
```

### 3-5. 화면 이탈 시 영상 정지

```js
useFocusEffect(
  useCallback(() => {
    if (player && shouldPlayVideo) player.play();
    return () => player?.pause();
  }, [player, shouldPlayVideo])
);
```

---

## 4. 웹 공개추모관 구현

### 4-1. HERO 영역 교체

**대상 파일**: `MemorialPublicView.jsx` (또는 웹 공개추모관 컴포넌트)

```jsx
function HeroSection({ memorial }) {
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [saveData, setSaveData] = useState(false);
  const videoRef = useRef(null);

  useEffect(() => {
    // Save-Data 헤더 감지
    if (navigator.connection?.saveData) setSaveData(true);

    // Intersection Observer로 화면 이탈 시 정지
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!videoRef.current) return;
        if (entry.isIntersecting) videoRef.current.play().catch(() => {});
        else videoRef.current.pause();
      },
      { threshold: 0.1 }
    );

    if (videoRef.current) observer.observe(videoRef.current);
    return () => observer.disconnect();
  }, []);

  const hasVideo = memorial.bg_video_url && memorial.bg_video_status === 'ready' && !saveData;

  return (
    <div className="hero-section">
      {/* 항상 포스터 이미지가 baseline */}
      <img
        src={memorial.bg_video_poster_url || memorial.image_url}
        alt=""
        className="hero-image"
        style={{ opacity: videoLoaded ? 0 : 1 }}
      />
      {hasVideo && (
        <video
          ref={videoRef}
          src={memorial.bg_video_url}
          className="hero-video"
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          poster={memorial.bg_video_poster_url}
          onLoadedData={() => setVideoLoaded(true)}
          onError={() => setVideoLoaded(false)} // 실패 시 이미지 유지
        />
      )}
      <div className="hero-gradient" />
      {/* NAV, 위패 등 */}
    </div>
  );
}
```

**CSS:**
```css
.hero-section {
  position: relative;
  width: 100%;
  height: 260px;
  overflow: hidden;
  background: #1F3556; /* 로드 실패 폴백 */
}
.hero-image,
.hero-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.hero-image {
  transition: opacity 0.6s ease-out;
}
.hero-gradient {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(31,53,86,0.05), rgba(31,53,86,0.7));
  pointer-events: none;
}
```

**폴백 계층:**
1. 영상 준비됨 + Save-Data OFF → `<video>` 재생
2. 영상 준비됨 + Save-Data ON → 포스터 이미지만
3. 영상 없음 → `memorial.image_url` (기존 이미지)
4. 이미지도 없음 → navy900 배경 (Hero 컨테이너 CSS)

---

## 5. 백엔드 구현 (핵심만)

### 5-1. 업로드 엔드포인트

```js
// Express + Multer 예시
const multer = require('multer');
const upload = multer({
  storage: multer.diskStorage({ destination: '/tmp/uploads' }),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    const allowed = ['video/mp4', 'video/quicktime', 'video/x-m4v', 'video/webm', 'video/hevc'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('지원하지 않는 포맷입니다'));
  },
});

app.post('/api/app/memorial/:id/background-video',
  authMiddleware,
  ownerCheck, // 가족(관리자)만
  upload.single('video'),
  async (req, res) => {
    const memorialId = req.params.id;
    const file = req.file;

    // 1. ffprobe 재검증
    const probe = await ffprobeAsync(file.path);
    if (probe.duration > 15.5) {
      fs.unlinkSync(file.path);
      return res.status(422).json({ message: '영상이 15초를 초과합니다' });
    }

    // 2. DB 상태 업데이트 → processing
    await db.memorial.update(memorialId, {
      bg_video_status: 'processing',
      bg_video_uploaded_at: new Date(),
    });

    // 3. 백그라운드 큐에 정규화 작업 등록
    await videoQueue.add('normalize', {
      memorialId,
      tempPath: file.path,
      originalDuration: probe.duration,
    });

    // 4. 즉시 응답 (사용자 대기 방지)
    res.json({
      status: 'processing',
      estimated_ready_seconds: 30,
    });
  }
);
```

### 5-2. 정규화 워커

```js
// BullMQ 워커
videoQueue.process('normalize', async (job) => {
  const { memorialId, tempPath, originalDuration } = job.data;

  try {
    const outputPath = `/tmp/normalized/${memorialId}.mp4`;
    const posterPath = `/tmp/posters/${memorialId}.jpg`;

    // 1. ffmpeg 정규화
    await execAsync(`
      ffmpeg -i ${tempPath}
        -c:v libx264 -profile:v main -level 3.1 -pix_fmt yuv420p
        -crf 28 -preset medium
        -vf "scale='min(1080,iw)':-2"
        -c:a aac -b:a 64k -ac 1
        -movflags +faststart
        -t 15
        -y ${outputPath}
    `);

    // 2. 포스터 프레임 추출
    await execAsync(`
      ffmpeg -i ${outputPath} -ss 00:00:01 -vframes 1 -q:v 2 -y ${posterPath}
    `);

    // 3. S3 업로드
    const videoUrl = await uploadToS3(outputPath, `videos/${memorialId}.mp4`, 'video/mp4');
    const posterUrl = await uploadToS3(posterPath, `posters/${memorialId}.jpg`, 'image/jpeg');

    // 4. DB 업데이트
    const stats = fs.statSync(outputPath);
    await db.memorial.update(memorialId, {
      bg_video_url: videoUrl,
      bg_video_poster_url: posterUrl,
      bg_video_duration: originalDuration,
      bg_video_size_bytes: stats.size,
      bg_video_status: 'ready',
    });

    // 5. 임시 파일 정리
    [tempPath, outputPath, posterPath].forEach(p => fs.unlinkSync(p));

    // 6. 클라이언트에 푸시 알림 (선택)
    await sendPushToOwner(memorialId, '배경영상이 준비되었습니다');
  } catch (e) {
    await db.memorial.update(memorialId, {
      bg_video_status: 'failed',
      bg_video_error: e.message,
    });
    // 관리자 알림
    logger.error('Video normalization failed', { memorialId, error: e });
  }
});
```

### 5-3. CDN + Range 요청 처리

S3 앞에 CloudFront 배치, `Cache-Control: public, max-age=2592000` 설정.

**중요**: `Range` 요청을 반드시 지원해야 함 (iOS Safari가 partial content로 요청). S3+CloudFront는 기본 지원.

### 5-4. 대역폭 모니터링

```
매일 배치 작업:
  - CloudFront 사용량 API 조회
  - 추모관별 egress 집계
  - 임계값 초과 시 슬랙 알림 + 관리자 대시보드 표시
```

---

## 6. 산출물 (보고 형식)

```
## 변경 파일
- DB 마이그레이션: migrations/YYYYMMDD_add_bg_video_to_memorial.sql
- 백엔드: src/routes/memorial/background-video.js (신규)
- 백엔드: src/workers/videoNormalizer.js (신규)
- 앱: src/screens/MemorialDetailScreen.js (Hero, LifeTab 수정)
- 앱: src/constants/iconMap.js (videocam 아이콘 추가)
- 웹: components/MemorialPublicView.jsx (HeroSection 수정)
- package.json: expo-video, expo-video-thumbnails 추가

## 서버 부하 방어 체크리스트
- [ ] Multer file size limit 50MB 설정
- [ ] ffprobe duration 재검증
- [ ] ffmpeg 정규화 (CRF 28, 1080p max, 15초 컷)
- [ ] 백그라운드 큐 처리 (즉시 응답 API)
- [ ] S3 + CloudFront CDN
- [ ] Cache-Control 30일
- [ ] Range 요청 지원 확인
- [ ] 클라이언트 셀룰러 감지
- [ ] Intersection Observer로 화면 이탈 시 정지
- [ ] 포스터 이미지 preload
- [ ] preload="metadata" 설정
- [ ] 대역폭 모니터링 (CloudFront)
- [ ] 스토리지 정리 (원본 삭제)

## 기능 체크리스트
- [ ] 앱: LifeTab에 "배경영상 변경" 버튼 (isOwner만)
- [ ] 앱: 갤러리 → 크기/길이 검증 → 업로드 → 폴링
- [ ] 앱: HERO에서 bg_video_url 있으면 VideoView 재생, 없으면 이미지
- [ ] 앱: 셀룰러 감지 시 자동재생 OFF + 사용자 탭으로 재생
- [ ] 웹: HeroSection에 <video> 태그 (autoplay/loop/muted/playsInline)
- [ ] 웹: Save-Data ON 시 포스터만 표시
- [ ] 웹: Intersection Observer로 화면 밖 정지
- [ ] 백엔드: 업로드 API + 상태 조회 API + 삭제 API
- [ ] 백엔드: 정규화 워커 + 큐잉
- [ ] 백엔드: 실패 시 알림
- [ ] DB: bg_video_* 컬럼 추가

## 실기기 확인 시나리오
1. 앱에서 갤러리 → 60MB 영상 선택 → 즉시 거부 안내
2. 앱에서 20초 영상 선택 → 즉시 거부 안내
3. 앱에서 5MB / 10초 mov 영상 → 업로드 → 30초 후 자동 반영
4. HERO에 영상 재생, 뒤로가기 시 정지, 재진입 시 재개
5. 셀룰러 데이터로 접속 → 자동재생 OFF, "재생" 탭 시 시작
6. 웹에서 동일 추모관 접속 → HERO 영상 재생
7. 웹에서 데이터 절약 모드 ON → 포스터 이미지만
8. 영상 삭제 → HERO 이미지로 즉시 폴백
9. HEIC/HEVC 영상 업로드 → mp4로 정규화 완료
10. 처리 실패 시나리오 (손상 파일) → "실패" 안내
```

---

## 7. 절대 금지 (재확인)

- ❌ **원본 영상 그대로 서빙** (반드시 ffmpeg 정규화 경유)
- ❌ **동기 정규화** (업로드 API에서 ffmpeg 대기 → 사용자 5분 대기 발생)
- ❌ CDN 없이 S3 직접 서빙 (대역폭 폭발)
- ❌ 셀룰러 무제한 자동재생 (사용자 데이터 소진)
- ❌ Range 요청 미지원 (iOS Safari 재생 불가)
- ❌ 클라이언트 검증만 신뢰 (서버 재검증 필수)
- ❌ 배경영상 없어도 앱이 죽는 구조 (이미지 폴백 필수)
- ❌ 15초 이하 하드 컷 없이 재생 (ffmpeg `-t 15` 필수)

---

## 8. Phase 별 진행 순서

**Phase 1 (우선순위 최상, 1주)**
- [ ] DB 마이그레이션
- [ ] 백엔드 업로드 API + 정규화 워커
- [ ] 앱 업로드 UI + HERO 영상 재생
- [ ] 로컬 테스트 (10개 영상 정규화)

**Phase 2 (Phase 1 검증 후, 1주)**
- [ ] 웹 공개추모관 HERO 영상
- [ ] 셀룰러/Save-Data 감지
- [ ] Intersection Observer 정지
- [ ] 실기기 검증

**Phase 3 (출시 후, 상시)**
- [ ] 대역폭 모니터링 자동화
- [ ] 대량 사용 추모관 CDN 최적화
- [ ] 정규화 실패율 개선

---

## 9. 시작

Phase 1부터 착수. DB 마이그레이션 → 백엔드 → 앱 순서로 진행하되, 서버 부하 방어 체크리스트를 매 단계 확인하며 진행할 것.