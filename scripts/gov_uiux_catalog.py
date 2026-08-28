# -*- coding: utf-8 -*-
"""디지털 정부 UI/UX 가이드라인(2025.08) — 이루소 적용 목록.

판정:
  적용     — 가이드 필수(접근성·사용성)를 코드에 맞춤
  부분적용 — 화면은 있으나 가이드 전항을 맞추지 않음
  미적용   — 쓰는 기능인데 가이드를 아직 안 맞춤
  해당없음 — 정부 전용·미사용 컴포넌트·웹 한국어 전용 등

check: 자동 점검 규칙. None 이면 수동 판정만 유지.
"""

# (id, 구분, 항목, 영문, 쪽, 기본판정, 비고, check)
# check: {"any_files": [...], "any_text": [...], "all_text": [...]}

ITEMS = [
    # ── 변경 대비표 ’25.8 (3항) ──
    ("chg-id", "변경대비표", "운영기관 식별자", "Identifier", 227, "해당없음",
     "민간 서비스. 정부 공식 식별자 없음.", None),
    ("chg-footer", "변경대비표", "푸터 개인정보 처리방침", "Footer privacy", 246, "적용",
     "이용약관과 별도. SiteLegalLinks.",
     {"any_files": ["frontend/src/components/SiteLegalLinks.jsx"], "any_text": ["개인정보 처리방침"]}),
    ("chg-login", "변경대비표", "로그인 방식 화면 맞춤 배치", "Login methods", 998, "적용",
     "원래부터 화면 폭에 맞춰 배치. 이번 작업에서 손대지 않음.",
     {"any_files": ["frontend/src/pages/LoginPage.js"]}),

    # ── 디자인 스타일 ──
    ("st-color", "디자인스타일", "색상", "Color", 74, "해당없음",
     "정부 청색 대신 이루소 네이비·골드 토큰.", None),
    ("st-type", "디자인스타일", "타이포그래피", "Typography", 102, "부분적용",
     "본문 16px·1rem 적용. 정부 서체 체계는 쓰지 않음.",
     {"any_text": ["font-size: 1rem", "font-size: calc(100% * var(--eruso-text-scale"]}),
    ("st-shape", "디자인스타일", "형태", "Shape", 126, "부분적용", "자체 radius 토큰. 가이드 전항 미대조.", None),
    ("st-layout", "디자인스타일", "레이아웃", "Layout", 139, "부분적용", "반응형·관리자 그리드 있음. 가이드 전항 미대조.", None),
    ("st-icon", "디자인스타일", "아이콘", "Icon", 162, "부분적용", "Phosphor. 정부 아이콘셋 아님.", None),
    ("st-elev", "디자인스타일", "엘리베이션", "Elevation", 177, "부분적용", "자체 shadow 토큰.", None),
    ("st-contrast", "디자인스타일", "선명한 화면 모드", "High contrast", 192, "적용",
     "html[data-contrast=high], HighContrastToggle.",
     {"any_files": ["frontend/src/components/HighContrastToggle.jsx", "frontend/src/contrastMode.js"]}),
    ("st-token", "디자인스타일", "디자인 토큰", "Design token", 205, "부분적용",
     "theme.css 자체 토큰. 정부 토큰명과 다름.",
     {"any_files": ["frontend/src/theme.css"]}),

    # ── 아이덴티티 ──
    ("id-mast", "아이덴티티", "공식 배너", "Masthead", 220, "해당없음", "정부 공식 배너 해당 없음.", None),
    ("id-ident", "아이덴티티", "운영기관 식별자", "Identifier", 227, "해당없음", "정부 운영기관 식별 해당 없음.", None),
    ("id-header", "아이덴티티", "헤더", "Header", 233, "부분적용",
     "사용자·관리자 헤더 있음. 가이드 구조(유틸 링크 등) 미대조.", None),
    ("id-footer", "아이덴티티", "푸터", "Footer", 246, "적용",
     "개인정보 처리방침 강조 링크. 정부 배너 없음.",
     {"any_text": ["개인정보 처리방침"]}),

    # ── 탐색 ──
    ("nav-skip", "탐색", "건너뛰기 링크", "Skip link", 254, "적용",
     "본문·주 메뉴 바로가기. App.js 첫 요소.",
     {"any_files": ["frontend/src/components/SkipLinks.jsx"]}),
    ("nav-main", "탐색", "메인 메뉴", "Main menu", 263, "부분적용",
     "사이드·헤더 메뉴 있음. 가이드 키보드·랜드마크 일부만.",
     {"any_text": ["id=\"primary-nav\"", "id='primary-nav'"]}),
    ("nav-crumb", "탐색", "브레드크럼", "Breadcrumb", 280, "적용",
     "AppBreadcrumb. 관리자 73px 헤더 안.",
     {"any_files": ["frontend/src/components/AppBreadcrumb.jsx"]}),
    ("nav-side", "탐색", "사이드 메뉴", "Side navigation", 293, "부분적용",
     "관리자 Layout aside. 접힘·현재위치 표시는 있음.",
     {"any_files": ["frontend/src/components/Layout.jsx"]}),
    ("nav-inpage", "탐색", "콘텐츠 내 탐색", "In-page navigation", 308, "미적용",
     "긴 약관·가이드 페이지에 목차 점프가 없음.", None),
    ("nav-pager", "탐색", "페이지네이션", "Pagination", 317, "부분적용",
     "추모관 목록 등에 aria-label. 전 화면 통일 컴포넌트 없음.",
     {"any_text": ["admin-list-pagination", "aria-label=\"추모관 목록 페이지\""]}),
    ("nav-tabbar", "탐색", "탭바", "Tab bars", 339, "부분적용",
     "추모관 상세 탭바. 가이드 스크롤·현재탭 전항 미대조.", None),

    # ── 레이아웃·표현 ──
    ("lay-slist", "레이아웃", "구조화 목록", "Structured list", 353, "부분적용", "dl/카드 목록 있음. 가이드 미대조.", None),
    ("lay-alert", "레이아웃", "긴급 공지", "Critical alerts", 360, "부분적용",
     "PilotNoticeModal 등. 긴급 전용 패턴 미통일.",
     {"any_files": ["frontend/src/components/PilotNoticeModal.jsx"]}),
    ("lay-cal", "레이아웃", "달력", "Calendar", 368, "부분적용", "일정·기간 입력 있음. 접근성 달력 위젯 없음.", None),
    ("lay-disc", "레이아웃", "디스클로저", "Disclosure", 379, "부분적용", "details/HelpHint. 가이드 전항 미대조.", None),
    ("lay-modal", "레이아웃", "모달", "Modal", 387, "부분적용",
     "useFocusTrap·Esc. 모든 모달이 함정인 것은 아님.",
     {"any_files": ["frontend/src/hooks/useFocusTrap.js"]}),
    ("lay-badge", "레이아웃", "배지", "Badge", 399, "부분적용", "AdminBadge 등. 가이드 미대조.", None),
    ("lay-acc", "레이아웃", "아코디언", "Accordion", 405, "부분적용", "details 사용처 있음. 전용 컴포넌트 없음.", None),
    ("lay-img", "레이아웃", "이미지", "Image", 416, "적용",
     "영정 alt=故이름. 장식은 alt 빈값. ‘미리보기’ 문구 제거.",
     {"any_text": ["alt={selectedRoom.title", "alt={portraitAlt"]}),
    ("lay-car", "레이아웃", "캐러셀", "Carousel", 424, "해당없음", "자동 회전 캐러셀 없음.", None),
    ("lay-tab", "레이아웃", "탭", "Tab", 445, "부분적용",
     "일부 role=tab. 전 화면 통일 아님.",
     {"any_text": ["role=\"tab\""]}),
    ("lay-table", "레이아웃", "표", "Table", 459, "적용",
     "caption + th scope. AdminDataTable 기본 caption.",
     {"any_files": ["frontend/src/components/admin/AdminDataTable.jsx"], "any_text": ["<caption"]}),
    ("lay-splash", "레이아웃", "스플래시 스크린", "Splash screen", 471, "해당없음",
     "웹 해당 없음. 앱 SplashScreen은 별도.", None),
    ("lay-tlist", "레이아웃", "텍스트 목록", "Text list", 484, "부분적용", "ul/ol 사용. 가이드 미대조.", None),

    # ── 액션 ──
    ("act-link", "액션", "링크", "Link", 495, "부분적용",
     "선명모드에서 밑줄. 아이콘만 링크는 일부 남음.", None),
    ("act-btn", "액션", "버튼", "Button", 510, "부분적용",
     "아이콘 버튼 일부 aria-label. 전수 점검 안 함.", None),

    # ── 선택 ──
    ("sel-radio", "선택", "라디오 버튼", "Radio button", 523, "부분적용", "가입·요금제 등. 가이드 미대조.", None),
    ("sel-check", "선택", "체크박스", "Checkbox", 538, "부분적용", "약관 동의 등. 가이드 미대조.", None),
    ("sel-select", "선택", "셀렉트", "Select", 551, "부분적용", "관리자 필터 등. 가이드 미대조.", None),
    ("sel-tag", "선택", "태그", "Tag", 559, "부분적용", "필터 칩 일부. 가이드 미대조.", None),
    ("sel-toggle", "선택", "토글 스위치", "Toggle switch", 570, "부분적용",
     "선명한 화면은 버튼. 전용 스위치 컴포넌트 미통일.", None),

    # ── 피드백 ──
    ("fb-step", "피드백", "단계 표시기", "Step indicator", 582, "부분적용", "가입 단계 있음. 가이드 미대조.", None),
    ("fb-spin", "피드백", "스피너", "Spinner", 589, "부분적용", "로딩 문구 위주. 전용 스피너 미통일.", None),

    # ── 도움 ──
    ("help-panel", "도움", "도움 패널", "Help panel", 598, "부분적용", "DisplayGuideModal. 가이드 패널 구조와 다름.", None),
    ("help-tut", "도움", "따라하기 패널", "Tutorial panel", 611, "미적용", "단계별 따라하기 패널 없음.", None),
    ("help-ctx", "도움", "맥락적 도움말", "Contextual help", 620, "부분적용",
     "HelpHint·AdminHelpTip(?).",
     {"any_files": ["frontend/src/components/UiFormHints.jsx", "frontend/src/components/admin/AdminHelpTip.jsx"]}),
    ("help-coach", "도움", "코치마크", "Coach mark", 636, "미적용", "신규 기능 코치마크 없음.", None),
    ("help-tip", "도움", "툴팁", "Tooltip", 649, "부분적용", "title·? 버튼. 가이드 툴팁 컴포넌트 없음.", None),

    # ── 입력 ──
    ("in-date", "입력", "날짜 입력 필드", "Date input", 664, "부분적용", "type=date·기간바. 가이드 미대조.", None),
    ("in-area", "입력", "텍스트 영역", "Textarea", 677, "부분적용", "본문 16px. 글자수·오류 전항 미대조.", None),
    ("in-text", "입력", "텍스트 입력 필드", "Text input", 686, "부분적용", "레이블 있는 곳/없는 곳 혼재.", None),
    ("in-file", "입력", "파일 업로드", "File upload", 697, "적용",
     "레이블·형식안내·visually-hidden input·말줄임.",
     {"any_files": ["frontend/src/components/ImageUpload.js"], "any_text": ["FileUploadHint"]}),

    # ── 설정·콘텐츠 ──
    ("set-lang", "설정", "언어 변경", "Language switcher", 716, "해당없음",
     "웹은 한국어만. 앱은 ko/en/ja/zh/hi.", None),
    ("set-resize", "설정", "화면 크기 조정", "Resize", 727, "적용",
     "5단계 레이블. html font-size 배율.",
     {"any_files": ["frontend/src/components/TextSizeControl.jsx", "frontend/src/textScale.js"]}),
    ("cnt-media", "콘텐츠", "접근 가능한 미디어", "Accessible multimedia", 738, "부분적용",
     "aria-label. 가족 업로드 자막·원고는 없음(대본 필드 없음).",
     {"any_files": ["frontend/src/components/AccessibleMedia.jsx"]}),
    ("cnt-hidden", "콘텐츠", "숨긴 콘텐츠", "Visually hidden", 747, "적용",
     ".visually-hidden (display:none 아님).",
     {"any_text": [".visually-hidden"]}),

    # ── 기본 패턴 ──
    ("p-pii", "기본패턴", "개인 식별 정보 입력", "", 754, "부분적용", "가입·상담. 수집 최소화 문구는 약관에.", None),
    ("p-help", "기본패턴", "도움", "", 774, "부분적용", "화면 안내·? 도움말.", None),
    ("p-agree", "기본패턴", "동의", "", 791, "적용",
     "이용약관→처리방침→수집이용→마케팅.",
     {"any_text": ["agree_privacy_policy", "개인정보 처리방침"]}),
    ("p-list", "기본패턴", "목록 탐색", "", 798, "부분적용", "관리자 리스트·검색바.", None),
    ("p-fb", "기본패턴", "사용자 피드백", "", 803, "부분적용", "커뮤니티 의견.", None),
    ("p-detail", "기본패턴", "상세 정보 확인", "", 813, "부분적용", "추모관·상담 상세.", None),
    ("p-err", "기본패턴", "오류", "", 827, "부분적용", "필드 오류 메시지 혼재. 가이드 미대조.", None),
    ("p-form", "기본패턴", "입력폼", "", 832, "부분적용", "레이블·필수표시 일부.", None),
    ("p-attach", "기본패턴", "첨부파일", "", 852, "부분적용", "파일 업로드와 겹침. 패턴 전항 미대조.", None),
    ("p-filter", "기본패턴", "필터링·정렬", "", 857, "부분적용", "관리자 기간·표 정렬.", None),
    ("p-confirm", "기본패턴", "확인", "", 878, "부분적용", "ConfirmModal.",
     {"any_files": ["frontend/src/components/ConfirmModal.jsx"]}),

    # ── 서비스 패턴 (요약) ──
    ("svc-visit", "서비스패턴", "방문", "", 888, "부분적용", "공개 추모관 방문 흐름.", None),
    ("svc-search", "서비스패턴", "검색", "", 904, "부분적용", "관리자·시설 검색. 가이드 6단계 미대조.", None),
    ("svc-login", "서비스패턴", "로그인", "", 980, "부분적용",
     "방식 배치는 적용. 찾기·완료·로그아웃 전항 미대조.", None),
    ("svc-apply", "서비스패턴", "신청", "", 1055, "부분적용", "상담·가입. 가이드 7단계 미대조.", None),
    ("svc-policy", "서비스패턴", "정책 정보 확인", "", 1146, "해당없음", "정부 정책 정보 서비스 아님.", None),
]


def as_rows():
    rows = []
    for item in ITEMS:
        rows.append({
            "id": item[0],
            "group": item[1],
            "name": item[2],
            "en": item[3],
            "page": item[4],
            "status": item[5],
            "note": item[6],
            "check": item[7],
        })
    return rows
