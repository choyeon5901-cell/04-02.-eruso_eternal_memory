# Google Play 스토어 등록 문구 (5개 언어)

패키지: `kr.co.eruso.app`  
기본 언어: **한국어 (ko-KR)**  
추가 스토어 언어: English, 简体中文, 日本語, हिन्दी

> Play Console → **스토어 설정 → 기본 스토어 등록정보** 및 **번역 관리**에 아래 문구를 붙여넣으세요.  
> 스크린샷은 각 언어 UI(설정 → 언어 변경)로 촬영하거나, 한국어 스크린샷 + 캡션 번역을 사용할 수 있습니다.

---

## 한국어 (ko-KR) — 기본

| 항목 | 내용 |
|------|------|
| **앱 이름** (30자) | 이루소 영원한 기억 |
| **간단한 설명** (80자) | 소중한 이의 추억을 영원히 간직하는 온라인 추모 플랫폼 |
| **자세한 설명** | 이루소(Eruso)는 고인을 기리고 가족·지인과 추억을 나누는 온라인 추모 서비스입니다.\n\n• 나만의 추모관 생성 및 관리\n• 사진·방명록·추모 메시지\n• AI 기반 기억 안내 및 콘텐츠\n• 온라인 제사당 연동\n• 요금제·포인트로 프리미엄 기능 이용\n\n언어: 한국어, English, 中文, 日本語, हिन्दी\n\n고객센터: https://erum2026.co.kr/consultation |

---

## English (en-US)

| Field | Content |
|-------|---------|
| **App name** | Eruso Eternal Memory |
| **Short description** | Online memorial platform to cherish memories of loved ones forever |
| **Full description** | Eruso is an online memorial service to honor loved ones and share memories with family and friends.\n\n• Create and manage your memorial space\n• Photos, guestbook, and tribute messages\n• AI-powered memory guidance and content\n• Online ritual hall integration\n• Premium features via plans and points\n\nLanguages: Korean, English, Chinese, Japanese, Hindi\n\nSupport: https://erum2026.co.kr/consultation |

---

## 简体中文 (zh-CN)

| 项目 | 内容 |
|------|------|
| **应用名称** | Eruso 永恒记忆 |
| **简短说明** | 在线追思平台，永远珍藏对逝者的记忆 |
| **完整说明** | Eruso（이루소）是一款在线追思服务，帮助您缅怀逝者并与亲友分享回忆。\n\n• 创建和管理追思馆\n• 照片、留言簿与追思消息\n• AI 记忆引导与内容\n• 在线祭祀堂联动\n• 通过套餐与积分使用高级功能\n\n支持语言：韩语、英语、中文、日语、印地语\n\n客服：https://erum2026.co.kr/consultation |

---

## 日本語 (ja-JP)

| 項目 | 内容 |
|------|------|
| **アプリ名** | Eruso 永遠の記憶 |
| **簡単な説明** | 大切な方の記憶を永遠に残すオンライン追悼プラットフォーム |
| **詳しい説明** | Eruso（イルソ）は、故人を偲び、家族や知人と思い出を分かち合うオンライン追悼サービスです。\n\n• 追悼館の作成・管理\n• 写真・ゲストブック・追悼メッセージ\n• AIによる記憶ガイドとコンテンツ\n• オンライン祭祀堂連携\n• プラン・ポイントでプレミアム機能\n\n対応言語：韓国語、英語、中国語、日本語、ヒンディー語\n\nサポート：https://erum2026.co.kr/consultation |

---

## हिन्दी (hi-IN)

| फ़ील्ड | सामग्री |
|--------|---------|
| **ऐप का नाम** | Eruso शाश्वत स्मृति |
| **संक्षिप्त विवरण** | प्रियजनों की यादों को हमेशा संजोने का ऑनलाइन स्मारक मंच |
| **पूर्ण विवरण** | Eruso एक ऑनलाइन स्मारक सेवा है जो प्रियजनों को याद करने और परिवार व मित्रों के साथ यादें साझा करने में मदद करती है।\n\n• अपना स्मारक स्थान बनाएँ और प्रबंधित करें\n• फ़ोटो, अतिथि पुस्त और श्रद्धांजलि संदेश\n• AI आधारित स्मृति मार्गदर्शन\n• ऑनलाइन अनुष्ठान हॉल एकीकरण\n• योजनाओं और पॉइंट्स से प्रीमियम सुविधाएँ\n\nभाषाएँ: कोरियाई, अंग्रेज़ी, चीनी, जापानी, हिन्दी\n\nसहायता: https://erum2026.co.kr/consultation |

---

## 4. 스크린샷 제작

**HTML 목업 (즉시 사용):** `docs/store/screenshots/play-screenshots.html`  
브라우저에서 열고 언어별 7장(홈·로그인·추모관·방명록·요금제·설정·피처그래픽) 캡처.

**실제 앱 캡처:** `docs/store/screenshots/README.md` 참고 — 설정 → 언어 변경 후 에뮬레이터 스크린샷 권장.

---

## 빌드·제출 체크리스트

1. `cd eruso_app && npm install`
2. 스토어용 AAB: `eas build -p android --profile production`
3. Play Console 앱 생성 → 패키지명 `kr.co.eruso.app` 일치 확인
4. **앱 콘텐츠** (등급, 개인정보, 데이터 안전) 작성
5. **스토어 등록정보** 5개 언어 번역 추가
6. `eas submit -p android --profile production` 또는 수동 AAB 업로드
7. 내부 테스트 → 비공개 테스트 → 프로덕션 순 롤아웃

## 앱 내 언어 변경

설정 → **언어** → 한국어 / English / 简体中文 / 日本語 / हिन्दी

## 남은 작업 (후속)

- 나머지 화면(추모관 상세, 요금제, 방명록 등) 문자열 `t()` 마이그레이션
- 법적 문서(약관·개인정보) 각 언어 웹 페이지 또는 앱 내 번역
- Play 스토어 스크린샷 5개 언어별 제작
