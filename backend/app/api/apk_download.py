"""
app/api/apk_download.py
APK 다운로드 페이지 — /apk 로 접속하면 목록 + 다운로드 링크
"""
import os
import glob
from pathlib import Path
from fastapi import APIRouter
from fastapi.responses import HTMLResponse, FileResponse

router = APIRouter(tags=["apk"])

# releases 폴더 경로 (backend 기준 두 단계 위)
RELEASES_DIR = Path(__file__).resolve().parents[3] / "releases"


def _get_apks():
    """releases/ 폴더에서 APK 목록 반환 (최신순)"""
    if not RELEASES_DIR.exists():
        return []
    files = sorted(
        RELEASES_DIR.glob("*.apk"),
        key=lambda f: f.stat().st_mtime,
        reverse=True,
    )
    result = []
    for f in files:
        size_mb = round(f.stat().st_size / 1024 / 1024, 1)
        result.append({"name": f.name, "size_mb": size_mb, "path": f})
    return result


@router.get("/apk", response_class=HTMLResponse)
def apk_index():
    """APK 다운로드 목록 페이지"""
    apks = _get_apks()

    rows = ""
    for a in apks:
        badge = ""
        if "device" in a["name"]:
            badge = '<span style="background:#c8a060;color:#1a2540;padding:2px 7px;border-radius:10px;font-size:11px;font-weight:700;margin-left:8px">실기기</span>'
        elif "emulator" in a["name"]:
            badge = '<span style="background:#4a7ab5;color:#fff;padding:2px 7px;border-radius:10px;font-size:11px;font-weight:700;margin-left:8px">에뮬레이터</span>'
        else:
            badge = '<span style="background:#4a5a7a;color:#fff;padding:2px 7px;border-radius:10px;font-size:11px;font-weight:700;margin-left:8px">debug</span>'

        rows += f"""
        <tr>
          <td style="padding:14px 16px">
            <span style="color:#e8d5b0;font-size:13px">{a['name']}</span>
            {badge}
          </td>
          <td style="padding:14px 16px;color:#8899aa;font-size:13px;text-align:center">{a['size_mb']} MB</td>
          <td style="padding:14px 16px;text-align:center">
            <a href="/apk/download/{a['name']}"
               style="background:#c8a060;color:#1a2540;padding:8px 18px;border-radius:8px;text-decoration:none;font-weight:700;font-size:13px">
              ⬇ 다운로드
            </a>
          </td>
        </tr>"""

    if not rows:
        rows = '<tr><td colspan="3" style="padding:30px;text-align:center;color:#8899aa">APK 파일이 없습니다</td></tr>'

    html = f"""<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Eruso 앱 다운로드</title>
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{ background: #0f1520; color: #e8d5b0; font-family: -apple-system, sans-serif; min-height: 100vh; }}
    .wrap {{ max-width: 700px; margin: 0 auto; padding: 40px 20px; }}
    h1 {{ font-size: 24px; color: #c8a060; margin-bottom: 6px; }}
    .sub {{ color: #8899aa; font-size: 14px; margin-bottom: 32px; }}
    table {{ width: 100%; border-collapse: collapse; background: #1a2540; border-radius: 12px; overflow: hidden; }}
    thead tr {{ background: #1e2d4a; }}
    thead th {{ padding: 12px 16px; text-align: left; color: #c8a060; font-size: 13px; font-weight: 600; }}
    tbody tr {{ border-top: 1px solid rgba(200,160,96,0.1); }}
    tbody tr:hover {{ background: #1e2d4a; }}
    .notice {{ margin-top: 24px; background: #1a2540; border: 1px solid rgba(200,160,96,0.2); border-radius: 10px; padding: 16px 20px; }}
    .notice p {{ font-size: 13px; color: #8899aa; line-height: 1.8; }}
    .notice strong {{ color: #c8a060; }}
  </style>
</head>
<body>
  <div class="wrap">
    <h1>🕊️ Eruso 추모 앱</h1>
    <p class="sub">아래 APK를 다운로드하여 직접 설치하세요</p>
    <table>
      <thead>
        <tr>
          <th>파일명</th>
          <th style="text-align:center">크기</th>
          <th style="text-align:center">다운로드</th>
        </tr>
      </thead>
      <tbody>{rows}</tbody>
    </table>
    <div class="notice">
      <p>
        <strong>설치 방법 (Android)</strong><br>
        1. 위 <strong>실기기</strong> APK 다운로드<br>
        2. 설정 → 보안 → <strong>출처를 알 수 없는 앱 허용</strong><br>
        3. 다운로드된 APK 파일 탭하여 설치<br><br>
        <strong>에뮬레이터</strong> APK는 Android Studio 에뮬레이터 전용입니다
      </p>
    </div>
  </div>
</body>
</html>"""
    return HTMLResponse(content=html)


@router.get("/apk/download/{filename}")
def apk_download(filename: str):
    """APK 파일 직접 다운로드"""
    # 경로 순회 방지
    if ".." in filename or "/" in filename or "\\" in filename:
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="invalid filename")

    file_path = RELEASES_DIR / filename
    if not file_path.exists():
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="APK not found")

    return FileResponse(
        path=str(file_path),
        filename=filename,
        media_type="application/vnd.android.package-archive",
    )
