# Eruso App — React Native (Expo)

## 개발 환경 실행

### 1. 의존성 설치
```powershell
$NODE = "C:\Users\user\AppData\Local\Volta\tools\image\node\20.20.0\node.exe"
$NPM  = "C:\Users\user\AppData\Local\Volta\tools\image\node\20.20.0\node_modules\npm\bin\npm-cli.js"

Set-Location "C:\GitHub\04-02. eruso_eternal_memory\eruso_app"
& $NODE $NPM install
```

### 2. Android 에뮬레이터 실행
- Android Studio 열기 → AVD Manager → 에뮬레이터 시작

### 3. Expo 앱 실행
```powershell
$NODE = "C:\Users\user\AppData\Local\Volta\tools\image\node\20.20.0\node.exe"
Set-Location "C:\GitHub\04-02. eruso_eternal_memory\eruso_app"
& $NODE node_modules\.bin\expo start --android
```

또는 스크립트로 한 번에:
```powershell
powershell -File "C:\GitHub\04-02. eruso_eternal_memory\eruso_app\start-app.ps1" -Android
```

### 4. 백엔드 서버 확인
- FastAPI: https://api.erum2026.co.kr (실행 중이어야 함)
- 에뮬레이터에서는 10.0.2.2:8200 으로 접근

## 실기기 테스트
1. `src/api/client.js`의 BASE_URL을 PC IP로 변경
   ```js
   export const BASE_URL = "http://192.168.0.10:8200"; // PC IP
   ```
2. 같은 WiFi 네트워크 연결 필요

## 프로젝트 구조
```
C:\GitHub\04-02. eruso_eternal_memory\eruso_app\
  App.js
  app.json
  start-app.ps1
  src/
    api/
      client.js      # Axios 인스턴스 (자동 토큰, 갱신)
      auth.js        # 인증 API + SecureStore
      memorial.js    # 추모관 API
    navigation/
      AppNavigator.js # 루트 네비게이터
    screens/
      LoginScreen.js
      RegisterScreen.js   # 원스텝 가입 + 추모관 자동생성
      HomeScreen.js       # 내 추모관 목록
      MemorialDetailScreen.js
      PhotoUploadScreen.js
      GuestbookScreen.js
      ProfileScreen.js
```

## API 서버
- 기본: `http://10.0.2.2:8200` (Android 에뮬레이터 → 호스트 PC)
- 문서: `C:\GitHub\04-02. eruso_eternal_memory\docs\앱_API_레퍼런스.md`
