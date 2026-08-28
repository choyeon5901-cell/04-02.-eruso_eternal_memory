# funeral_facility.py
# 보건복지부 전국 장례식장 현황 API 프록시
# ─ 로컬 JSON 캐시(backend/data/funeral_facilities.json) 우선 사용
# ─ 캐시 미존재 시 공공데이터 API 실시간 조회
# Base: https://apis.data.go.kr/1352000/ODMS_DATA_04_1/callData04_1Api

import os, json, time, asyncio, xml.etree.ElementTree as ET
from pathlib import Path
from typing import Optional

import httpx
from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/funeral-facilities", tags=["funeral-facilities"])

BASE_URL   = "https://apis.data.go.kr/1352000/ODMS_DATA_04_1/callData04_1Api"
LOCAL_JSON = Path(__file__).parent.parent.parent / "data" / "funeral_facilities.json"
CACHE_TTL  = 86400  # 24시간

_cache: dict = {}

# ── 테스트/파트너 시설 (공공데이터에 없을 때 검색용으로 주입) ─────────────────
# facility_key: 홈페이지 봉안당 배치도와 매칭 (FF-{fcltNm}-{addr})
TEST_PARTNER_FACILITIES = [
    {
        "ctpv": "세종특별자치시",
        "sigungu": "조치원읍",
        "fcltNm": "세종봉안당",
        "addr": "세종특별자치시 조치원읍 장안로 41",
        "telno": "010-2960-8688",
        "fxno": None,
        "homepageUrl": "https://www.eruso.co.kr",
        "tpkct": None,
        "gubun": "사설",
        "mtaCnt": None,
        "ehrCnt": None,
        "diningFclt": None,
        "store": None,
        "pklt": "Y",
        "bereavedWaitRm": None,
        "sdblsPfFclt": None,
        "operType": "봉안당(테스트)",
        "_test": True,
        "_partner_key": "sejong-columbarium",
    },
]


def _with_test_facilities(items: list) -> list:
    """공공 목록 앞에 테스트 파트너 시설을 붙인다(이름 중복 시 스킵)."""
    names = {(i.get("fcltNm") or "").strip() for i in items}
    extras = [f for f in TEST_PARTNER_FACILITIES if (f.get("fcltNm") or "").strip() not in names]
    return extras + list(items)

# ── 서비스 키 ─────────────────────────────────────────────────────────────────
def _get_service_key() -> str:
    key = os.getenv("FUNERAL_API_KEY", "")
    if not key:
        raise HTTPException(status_code=503, detail="FUNERAL_API_KEY 미설정")
    return key

# ── 인메모리 캐시 ─────────────────────────────────────────────────────────────
def _cache_get(key: str):
    entry = _cache.get(key)
    if entry and (time.time() - entry[0]) < CACHE_TTL:
        return entry[1]
    return None

def _cache_set(key: str, data):
    _cache[key] = (time.time(), data)

# ── XML 파싱 ─────────────────────────────────────────────────────────────────
def _parse_xml(xml_text: str) -> dict:
    root = ET.fromstring(xml_text)
    result_code = root.findtext(".//resultCode") or ""
    result_msg  = root.findtext(".//resultMsg") or ""
    if result_code not in ("00", "0000", ""):
        raise HTTPException(status_code=502, detail=f"공공API 오류: {result_msg} ({result_code})")

    total_count = int(root.findtext(".//totalCount") or 0)
    num_of_rows = int(root.findtext(".//numOfRows") or 0)
    page_no     = int(root.findtext(".//pageNo") or 1)

    items = []
    for item in root.findall(".//item"):
        def t(tag): v = item.findtext(tag); return v.strip() if v else None
        items.append({
            "ctpv": t("ctpv"), "sigungu": t("sigungu"), "fcltNm": t("fcltNm"),
            "addr": t("addr"), "telno": t("telno"), "fxno": t("fxno"),
            "homepageUrl": t("homepageUrl"), "tpkct": t("tpkct"), "gubun": t("gubun"),
            "mtaCnt": t("mtaCnt"), "ehrCnt": t("ehrCnt"), "diningFclt": t("diningFclt"),
            "store": t("store"), "pklt": t("pklt"), "bereavedWaitRm": t("bereavedWaitRm"),
            "sdblsPfFclt": t("sdblsPfFclt"), "operType": t("operType"),
        })
    return {"totalCount": total_count, "pageNo": page_no, "numOfRows": num_of_rows, "items": items}

# ── 전체 데이터 로드 (로컬 JSON → API 순서) ─────────────────────────────────
async def _load_all_data() -> list:
    cached = _cache_get("all:ALL")
    if cached is not None:
        return _with_test_facilities(cached)

    items: list = []

    # 1) 로컬 JSON 우선
    if LOCAL_JSON.exists():
        try:
            with open(LOCAL_JSON, encoding="utf-8") as f:
                data = json.load(f)
            items = data.get("items", [])
        except Exception:
            items = []

    # 2) 공공 API 실시간 조회 (로컬 비어 있을 때)
    if not items:
        try:
            items = await _fetch_all_from_api()
        except Exception:
            items = []

    items = _with_test_facilities(items)
    _cache_set("all:ALL", items)
    return items

async def _fetch_page(service_key: str, page_no: int, num_of_rows: int) -> dict:
    params = {"serviceKey": service_key, "pageNo": page_no, "numOfRows": num_of_rows}
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(BASE_URL, params=params)
    if resp.status_code == 401:
        raise HTTPException(status_code=401, detail="API 인증 실패")
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail=f"공공API HTTP {resp.status_code}")
    return _parse_xml(resp.text)

async def _fetch_all_from_api() -> list:
    service_key = _get_service_key()
    first = await _fetch_page(service_key, 1, 100)
    total = first["totalCount"]
    result = list(first["items"])
    pages = (total + 99) // 100
    if pages > 1:
        tasks = [_fetch_page(service_key, p, 100) for p in range(2, pages + 1)]
        responses = await asyncio.gather(*tasks, return_exceptions=True)
        for r in responses:
            if isinstance(r, dict):
                result.extend(r["items"])
    return result

# ── 공통 필터 함수 ────────────────────────────────────────────────────────────
def _filter_items(
    items: list,
    q: Optional[str] = None,
    ctpv: Optional[str] = None,
    sigungu: Optional[str] = None,
    gubun: Optional[str] = None,
) -> list:
    result = items
    if ctpv:
        result = [i for i in result if i.get("ctpv") and ctpv in i["ctpv"]]
    if sigungu:
        result = [i for i in result if i.get("sigungu") and sigungu in i["sigungu"]]
    if gubun:
        result = [i for i in result if i.get("gubun") and gubun in i["gubun"]]
    if q:
        q_lower = q.lower()
        result = [
            i for i in result
            if (i.get("fcltNm") and q_lower in i["fcltNm"].lower())
            or (i.get("addr")   and q_lower in i["addr"].lower())
            or (i.get("sigungu") and q_lower in i["sigungu"].lower())
        ]
    return result

# ─────────────────────────────────────────────────────────────────────────────
# 엔드포인트
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/search")
async def search_funeral_facilities(
    q:       Optional[str] = Query(None, description="시설명/주소/시군구 키워드"),
    ctpv:    Optional[str] = Query(None, description="시도 (예: 서울특별시, 경기도)"),
    sigungu: Optional[str] = Query(None, description="시군구 키워드"),
    gubun:   Optional[str] = Query(None, description="공설 | 사설"),
    page:    int           = Query(1,    ge=1),
    size:    int           = Query(20,   ge=1, le=100),
):
    """전국 장례식장 검색 — 시도/시군구/키워드/공사설 필터"""
    all_data = await _load_all_data()
    filtered = _filter_items(all_data, q=q, ctpv=ctpv, sigungu=sigungu, gubun=gubun)

    # 테스트 파트너 시설이 필터에서 빠졌어도, 검색어/시도가 맞으면 강제 포함
    def _partner_matches(fac: dict) -> bool:
        name = (fac.get("fcltNm") or "")
        if q:
            ql = q.lower()
            if ql not in name.lower() and ql not in (fac.get("addr") or "").lower():
                if "세종" not in q and "봉안" not in q:
                    return False
        if ctpv and ctpv not in (fac.get("ctpv") or ""):
            return False
        if sigungu and sigungu not in (fac.get("sigungu") or ""):
            return False
        if gubun and gubun not in (fac.get("gubun") or ""):
            return False
        return True

    existing_names = {(i.get("fcltNm") or "").strip() for i in filtered}
    for fac in TEST_PARTNER_FACILITIES:
        nm = (fac.get("fcltNm") or "").strip()
        if nm in existing_names:
            continue
        # 조건 없음(전체 조회)이거나 매칭되면 맨 앞에 삽입
        if (not q and not ctpv and not sigungu and not gubun) or _partner_matches(fac):
            filtered.insert(0, fac)
            existing_names.add(nm)

    # 시설명 일치 우선 정렬 (이름 완전일치 > 시작 > 포함 > 주소만)
    if q:
        q_lower = q.lower()

        def _name_rank(item: dict) -> tuple:
            name = (item.get("fcltNm") or "").lower()
            addr = (item.get("addr") or "").lower()
            if name == q_lower:
                rank = 0
            elif name.startswith(q_lower):
                rank = 1
            elif q_lower in name:
                rank = 2
            elif q_lower in addr:
                rank = 3
            else:
                rank = 4
            return (rank, name)

        filtered = sorted(filtered, key=_name_rank)

    total = len(filtered)
    start = (page - 1) * size
    paged = filtered[start:start + size]

    return {
        "total":      total,
        "page":       page,
        "size":       size,
        "totalPages": max(1, (total + size - 1) // size),
        "items":      paged,
        "source":     "local_cache" if LOCAL_JSON.exists() else "api",
    }


@router.get("/regions")
async def get_regions():
    """시도 목록 (중복 제거, 가나다 정렬)"""
    all_data = await _load_all_data()
    regions  = sorted({i["ctpv"] for i in all_data if i.get("ctpv")})
    return {"regions": regions, "total": len(regions)}


@router.get("/sigungu-list")
async def get_sigungu_list(ctpv: str = Query(..., description="시도명")):
    """특정 시도의 시군구 목록"""
    all_data = await _load_all_data()
    filtered = [i for i in all_data if i.get("ctpv") and ctpv in i["ctpv"]]
    sglist   = sorted({i["sigungu"] for i in filtered if i.get("sigungu")})
    return {"ctpv": ctpv, "sigungu_list": sglist}


@router.get("/nearby")
async def get_nearby_facilities(
    ctpv:    str           = Query(..., description="시도"),
    sigungu: Optional[str] = Query(None, description="시군구"),
    size:    int           = Query(10, ge=1, le=50),
):
    """인근 장례식장 목록 (은하수공원 봉안당 인근 안내용)"""
    all_data = await _load_all_data()
    filtered = _filter_items(all_data, ctpv=ctpv, sigungu=sigungu)

    # 정렬: 빈소 많은 순 → 시설명 가나다
    def sort_key(i):
        try:    mtacnt = float(i.get("mtaCnt") or 0)
        except: mtacnt = 0
        return (-mtacnt, i.get("fcltNm") or "")

    filtered.sort(key=sort_key)
    return {
        "ctpv":    ctpv,
        "sigungu": sigungu,
        "total":   len(filtered),
        "items":   filtered[:size],
    }


@router.get("/detail")
async def get_facility_detail(
    fcltNm: str           = Query(..., description="시설명"),
    ctpv:   Optional[str] = Query(None),
):
    """시설명으로 단건 상세 조회"""
    all_data = await _load_all_data()
    matched  = [i for i in all_data if i.get("fcltNm") == fcltNm]
    if ctpv:
        matched = [i for i in matched if i.get("ctpv") and ctpv in i["ctpv"]]
    if not matched:
        raise HTTPException(status_code=404, detail="시설을 찾을 수 없습니다.")
    return matched[0]


@router.post("/refresh")
async def refresh_data():
    """공공 API에서 최신 데이터 재수집 후 로컬 JSON 갱신 (관리자용)"""
    items = await _fetch_all_from_api()

    # 로컬 JSON 갱신
    LOCAL_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(LOCAL_JSON, "w", encoding="utf-8") as f:
        json.dump({
            "source":  "보건복지부_전국 장례식장 현황",
            "updated": time.strftime("%Y-%m-%d"),
            "total":   len(items),
            "items":   items,
        }, f, ensure_ascii=False, indent=2)

    merged = _with_test_facilities(items)
    _cache.clear()
    _cache_set("all:ALL", merged)

    return {
        "ok": True,
        "total": len(merged),
        "partner_facilities": [f["fcltNm"] for f in TEST_PARTNER_FACILITIES],
        "updated": time.strftime("%Y-%m-%d %H:%M:%S"),
    }


@router.delete("/cache")
async def clear_cache():
    """캐시 초기화 (관리자용)"""
    _cache.clear()
    return {"ok": True, "message": "캐시 초기화 완료"}


@router.get("/status")
async def api_status():
    """API 상태 확인"""
    key = os.getenv("FUNERAL_API_KEY", "")
    cached = _cache_get("all:ALL")
    return {
        "key_configured":  bool(key),
        "key_preview":     key[:8] + "..." if key else None,
        "local_json":      str(LOCAL_JSON),
        "local_json_exists": LOCAL_JSON.exists(),
        "local_json_size": LOCAL_JSON.stat().st_size if LOCAL_JSON.exists() else 0,
        "in_memory_cached": cached is not None,
        "cached_count":    len(cached) if cached else 0,
    }
