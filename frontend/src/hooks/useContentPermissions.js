/**
 * useContentPermissions.js
 * 추모관 탭 권한을 서버에서 가져오는 훅
 *
 * 권한 저장 후 메뉴가 안 바뀌던 문제:
 * 모듈 캐시가 예전 is_enabled 를 계속 쓰던 것이 원인 →
 * 마운트마다 재조회 + 저장 시 clearPermissionCache() 호출
 */
import { useCallback, useEffect, useState } from "react";
import API from "../api";
import { normalizePermissionsPayload, PERMISSION_TAB_ORDER } from "../constants/memorialPermissions";

const CACHE = {}; // key = String(roomId) → { map, meta }

export function clearPermissionCache(roomId) {
  if (roomId == null || roomId === "") {
    Object.keys(CACHE).forEach((k) => delete CACHE[k]);
    return;
  }
  delete CACHE[String(roomId)];
  delete CACHE[Number(roomId)];
}

function toMap(list) {
  const map = {};
  (list || []).forEach((p) => {
    map[p.tab_id] = { ...p };
  });
  return map;
}

function cacheEntryFromResponse(data) {
  const normalized = normalizePermissionsPayload(data);
  return {
    map: toMap(normalized.permissions),
    meta: {
      planCode: normalized.planCode,
      planLabel: normalized.planLabel,
      permissionSummary: normalized.permissionSummary,
      maxPremiumGrants: normalized.maxPremiumGrants,
    },
  };
}

export default function useContentPermissions(roomId) {
  const [permissions, setPermissions] = useState(null); // null = 로딩 중
  const [permissionMeta, setPermissionMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchPermissions = useCallback(async () => {
    if (!roomId) return;
    const key = String(roomId);
    // stale-while-revalidate: 있으면 먼저 보여주고 서버로 갱신
    if (CACHE[key]) {
      setPermissions(CACHE[key].map);
      setPermissionMeta(CACHE[key].meta);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await API.get(`/memorial-rooms/${roomId}/permissions`);
      const entry = cacheEntryFromResponse(res.data);
      CACHE[key] = entry;
      setPermissions(entry.map);
      setPermissionMeta(entry.meta);
    } catch {
      if (!CACHE[key]) {
        setPermissions({});
        setPermissionMeta(null);
      }
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  /** tab_id가 활성화됐는지 확인 */
  const isEnabled = (tabId) => {
    if (!permissions) return false; // 로딩 중엔 AI 부가메뉴 숨김 (깜빡임 방지)
    // FREE 체험·ETERNAL: 전 기능 ON
    if (permissionMeta?.planCode === "FREE" || permissionMeta?.planCode === "ETERNAL") return true;
    return permissions[tabId]?.is_enabled === true;
  };

  /** 활성화된 탭 목록 */
  const enabledTabs = permissions
    ? PERMISSION_TAB_ORDER.map((id) => permissions[id]).filter((p) => p && p.is_enabled)
    : [];

  /** 권한 탭 전체 (표시 순서 유지) */
  const permissionTabs = permissions
    ? PERMISSION_TAB_ORDER.map((id) => permissions[id]).filter(Boolean)
    : [];

  /** 권한 캐시 무효화 후 재조회 */
  const invalidate = useCallback(() => {
    clearPermissionCache(roomId);
    return fetchPermissions();
  }, [roomId, fetchPermissions]);

  return {
    permissions,
    permissionMeta,
    loading,
    isEnabled,
    permissionTabs,
    enabledTabs,
    invalidate,
    refetch: fetchPermissions,
  };
}
