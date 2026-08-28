# national_cemetery.py
# 국가보훈부_국립묘지 현황 (공공데이터포털 승인 API)
# API: https://api.odcloud.kr/api/15119448/v1/uddi:b70d1b64-0f8e-4294-b39c-b9a1278d7647
# 구분: 현충원 | 호국원 | 민주묘지 | 선열공원

from __future__ import annotations

import json, os, time
from pathlib import Path
from typing import Optional

import httpx
from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/api/national-cemetery", tags=["national-cemetery"])

API_KEY   = os.getenv("FUNERAL_API_KEY", "82cd9b112753e9b76f0341f3f951b77ca413ffe19550c7c5a39e0f3413103356")
API_EP    = "https://api.odcloud.kr/api/15119448/v1/uddi:b70d1b64-0f8e-4294-b39c-b9a1278d7647"
LOCAL_JSON = Path(__file__).parent.parent.parent / "data" / "national_cemeteries.json"
CACHE_TTL  = 86400  # 24시간

# 위치 정보 보완 매핑 (API 응답에 위치 없음)
_LOCATION_MAP = {
    "국립서울현충원":    {"region":"서울특별시","sigungu":"동작구","address":"서울특별시 동작구 현충로 210","lat":37.5006,"lng":126.9727,"transport":"4호선 동작역 8번 출구 도보 10분","website":"https://www.snmb.mil.kr/","admission":"무료","operating_hours":"06:00~18:00 (하절기 19:00)"},
    "국립대전현충원":    {"region":"대전광역시","sigungu":"유성구","address":"대전광역시 유성구 현충원로 251","lat":36.3684,"lng":127.2994,"transport":"대전터미널→버스","website":"https://www.dnc.go.kr","admission":"무료","operating_hours":"06:00~18:00 (하절기 19:00)"},
    "국립임실호국원":    {"region":"전북특별자치도","sigungu":"임실군","address":"전북특별자치도 임실군 강진면 호국로 420","lat":35.5121,"lng":127.1595,"transport":"임실터미널→택시","admission":"무료","operating_hours":"09:00~18:00"},
    "국립영천호국원":    {"region":"경상북도","sigungu":"영천시","address":"경상북도 영천시 고경면 호국로 1720","lat":35.9872,"lng":128.9585,"transport":"영천터미널→택시","admission":"무료","operating_hours":"09:00~18:00"},
    "국립괴산호국원":    {"region":"충청북도","sigungu":"괴산군","address":"충청북도 괴산군 문광면 호국로 159","lat":36.7918,"lng":127.8087,"transport":"괴산터미널→택시","admission":"무료","operating_hours":"09:00~18:00"},
    "국립이천호국원":    {"region":"경기도","sigungu":"이천시","address":"경기도 이천시 설성면 노성로 260","lat":37.1389,"lng":127.5224,"transport":"이천터미널→택시","admission":"무료","operating_hours":"09:00~18:00"},
    "국립산청호국원":    {"region":"경상남도","sigungu":"산청군","address":"경상남도 산청군 단성면 목화로170번길 57","lat":35.2942,"lng":127.9645,"transport":"산청터미널→택시","admission":"무료","operating_hours":"09:00~18:00"},
    "국립제주호국원":    {"region":"제주특별자치도","sigungu":"서귀포시","address":"제주특별자치도 서귀포시 표선면 가마로 91","lat":33.3501,"lng":126.8284,"transport":"서귀포터미널→택시","admission":"무료","operating_hours":"09:00~18:00"},
    "국립신암선열공원":  {"region":"대구광역시","sigungu":"동구","address":"대구광역시 동구 신암5동 산27","lat":35.8853,"lng":128.6274,"transport":"1호선 신암역 도보 15분","admission":"무료","operating_hours":"09:00~18:00"},
    "국립 4.19 민주묘지":{"region":"서울특별시","sigungu":"강북구","address":"서울특별시 강북구 4·19로 8길 17","lat":37.6380,"lng":127.0108,"transport":"수유역 3번 출구 도보 20분","website":"https://www.ncmis.go.kr","admission":"무료","operating_hours":"09:00~18:00"},
    "국립 3.15 민주묘지":{"region":"경상남도","sigungu":"창원시 마산합포구","address":"경상남도 창원시 마산합포구 3·15성역로 75","lat":35.1830,"lng":128.5482,"transport":"마산터미널→버스","admission":"무료","operating_hours":"09:00~18:00"},
    "국립 5.18 민주묘지":{"region":"광주광역시","sigungu":"북구","address":"광주광역시 북구 민주로 200","lat":35.2028,"lng":126.9219,"transport":"광주터미널→버스","website":"https://www.518.go.kr","admission":"무료","operating_hours":"09:00~18:00"},
}

_cache: list | None = None
_cache_time: float  = 0

# ── 내부 캐시 ─────────────────────────────────────────────────────────────────
def _load_local() -> list:
    if LOCAL_JSON.exists():
        with open(LOCAL_JSON, encoding="utf-8") as f:
            data = json.load(f)
        return data.get("items", [])
    return []

def _get_cached() -> list | None:
    global _cache, _cache_time
    if _cache and (time.time() - _cache_time) < CACHE_TTL:
        return _cache
    return None

def _set_cache(items: list):
    global _cache, _cache_time
    _cache = items
    _cache_time = time.time()

# ── API 실시간 조회 ────────────────────────────────────────────────────────────
async def _fetch_from_api() -> list:
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(API_EP, params={"serviceKey": API_KEY, "page": 1, "perPage": 100})
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail=f"공공API HTTP {resp.status_code}")
    d = resp.json()
    if d.get("code") and d.get("code") != 0:
        raise HTTPException(status_code=502, detail=f"공공API 오류: {d.get('msg')}")
    return _merge_with_location(d.get("data", []))

def _merge_with_location(raw: list) -> list:
    """API 응답 + 위치 정보 병합"""
    merged = []
    for i, item in enumerate(raw):
        name = item.get("명칭", "")
        loc  = _LOCATION_MAP.get(name, {})
        merged.append({
            "id":           f"NC{i+1:03d}",
            "순번":          item.get("순번"),
            "구분":          item.get("구분", ""),
            "명칭":          name,
            "면적":          item.get("면적(제곱미터)"),
            "승격일자":       item.get("승격일자", ""),
            "안장능력":       item.get("안장능력"),
            "전화번호":       item.get("전화번호", ""),
            "홈페이지":       item.get("홈페이지 주소", loc.get("website", "")),
            "비고":          item.get("비고", ""),
            "region":       loc.get("region", ""),
            "sigungu":      loc.get("sigungu", ""),
            "address":      loc.get("address", ""),
            "lat":          loc.get("lat"),
            "lng":          loc.get("lng"),
            "transport":    loc.get("transport", ""),
            "admission":    loc.get("admission", "무료"),
            "operating_hours": loc.get("operating_hours", "09:00~18:00"),
        })
    return merged

# ── 데이터 로드 (캐시 → 로컬 JSON → API 순) ──────────────────────────────────
async def _load_data() -> list:
    cached = _get_cached()
    if cached:
        return cached

    local = _load_local()
    if local:
        _set_cache(local)
        return local

    # API 실시간 조회
    items = await _fetch_from_api()
    _set_cache(items)
    return items

# ── 필터 ─────────────────────────────────────────────────────────────────────
def _filter(items: list, keyword="", gubun="", region="") -> list:
    result = items
    if gubun and gubun not in ("전체", "all", ""):
        result = [i for i in result if i.get("구분") == gubun]
    if region and region not in ("전체", "all", ""):
        result = [i for i in result if region in (i.get("region") or "")]
    if keyword:
        kw = keyword.lower()
        result = [
            i for i in result
            if kw in (i.get("명칭") or "").lower()
            or kw in (i.get("address") or "").lower()
            or kw in (i.get("region") or "").lower()
            or kw in (i.get("비고") or "").lower()
        ]

        def _name_rank(item: dict) -> tuple:
            name = (item.get("명칭") or "").lower()
            if name == kw:
                rank = 0
            elif name.startswith(kw):
                rank = 1
            elif kw in name:
                rank = 2
            else:
                rank = 3
            return (rank, name)

        result = sorted(result, key=_name_rank)
    return result

# ─────────────────────────────────────────────────────────────────────────────
# 엔드포인트
# ─────────────────────────────────────────────────────────────────────────────

@router.get("")
@router.get("/")
async def list_cemeteries(
    keyword: str = Query(default="",    description="검색어"),
    gubun:   str = Query(default="전체", description="구분: 현충원 | 호국원 | 민주묘지 | 선열공원 | 전체"),
    region:  str = Query(default="전체", description="지역 (시도명)"),
):
    """국립묘지 목록 — 구분(현충원/호국원/민주묘지/선열공원) 필터"""
    items = _filter(await _load_data(), keyword=keyword, gubun=gubun, region=region)
    return {"total": len(items), "items": items}


@router.get("/search")
async def search_cemeteries(
    keyword: str = Query(default="",    description="검색어"),
    gubun:   str = Query(default="전체", description="구분 필터"),
    region:  str = Query(default="전체", description="지역 필터"),
):
    """국립묘지 검색"""
    return await list_cemeteries(keyword=keyword, gubun=gubun, region=region)


@router.get("/gubun-list")
async def get_gubun_list():
    """구분 목록 (현충원/호국원/민주묘지/선열공원)"""
    items = await _load_data()
    gubun = sorted({i.get("구분", "") for i in items if i.get("구분")})
    counts = {g: sum(1 for i in items if i.get("구분") == g) for g in gubun}
    return {
        "gubun_list": gubun,
        "counts":     counts,
        "total":      len(items),
    }


@router.get("/regions")
async def get_regions():
    """시도 목록"""
    items   = await _load_data()
    regions = sorted({i.get("region", "") for i in items if i.get("region")})
    return {"regions": regions}


@router.get("/detail/{item_id}")
async def get_detail(item_id: str):
    """ID로 상세 조회 (예: NC001)"""
    items   = await _load_data()
    matched = [i for i in items if i.get("id") == item_id]
    if not matched:
        raise HTTPException(status_code=404, detail=f"ID '{item_id}'를 찾을 수 없습니다.")
    return matched[0]


@router.get("/nearby")
async def get_nearby(
    region:  str           = Query(..., description="시도명"),
    gubun:   Optional[str] = Query(None, description="구분 필터"),
):
    """지역별 국립묘지"""
    items = _filter(await _load_data(), gubun=gubun or "", region=region)
    return {"region": region, "total": len(items), "items": items}


@router.post("/refresh")
async def refresh():
    """공공데이터 API에서 최신 데이터 재수집 후 로컬 JSON 갱신"""
    global _cache, _cache_time
    _cache = None  # 캐시 무효화

    items = await _fetch_from_api()
    _set_cache(items)

    LOCAL_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(LOCAL_JSON, "w", encoding="utf-8") as f:
        json.dump({
            "source":       "국가보훈부_국립묘지 현황 (공공데이터포털)",
            "api_endpoint": API_EP,
            "updated":      time.strftime("%Y-%m-%d"),
            "total":        len(items),
            "gubun_list":   sorted({i["구분"] for i in items}),
            "items":        items,
        }, f, ensure_ascii=False, indent=2)

    counts = {}
    for i in items:
        g = i.get("구분", "기타")
        counts[g] = counts.get(g, 0) + 1

    return {"ok": True, "total": len(items), "counts": counts, "updated": time.strftime("%Y-%m-%d %H:%M:%S")}


@router.get("/status")
async def get_status():
    """API 및 데이터 상태"""
    items  = await _load_data()
    counts = {}
    for i in items:
        g = i.get("구분", "기타")
        counts[g] = counts.get(g, 0) + 1
    return {
        "total":             len(items),
        "counts_by_gubun":   counts,
        "local_json":        str(LOCAL_JSON),
        "local_json_exists": LOCAL_JSON.exists(),
        "api_endpoint":      API_EP,
        "source":            "공공데이터포털 국가보훈부",
    }
