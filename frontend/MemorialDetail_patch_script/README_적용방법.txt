# MemorialDetail 안전 패치 적용 방법

1. 이 ZIP 압축을 풉니다.
2. PowerShell을 관리자 권한이 아니어도 됩니다.
3. 아래 명령 실행:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\apply_memorial_detail_patch.ps1
```

4. frontend 폴더에서 검사:

```powershell
cd "C:\GitHub\04-01. eruso_eternal_memory\frontend"
Select-String -Path .\src\pages\MemorialDetail.js -Pattern "candidate_images.map|pipeline.map|dialogue_preview.map"
```

아무것도 안 나오면 정상입니다.

5. React 재시작:

```powershell
npm start
```

브라우저는 Ctrl + F5로 강력 새로고침하세요.
