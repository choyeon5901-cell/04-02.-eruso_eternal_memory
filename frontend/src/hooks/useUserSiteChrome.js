import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import API, { freshGet } from "../api";
import { listMyNotices } from "../api/notices";
import {
  getCurrentUser,
  isFamilyMemberAccount,
  loginUser,
  logoutUser,
} from "../auth";
import { getPlanGradeBadge } from "../data/planCatalog";
import { familyRoleLabel, ownerRoleLabel } from "../utils/memorialRoleLabel";
import {
  openUserConsultHistoryModal,
  openUserConsultModal,
} from "../utils/userSiteModalBus";

const BRAND_OR_PLACEHOLDER = /^(이루소|eruso|eruso님|관리자|admin)$/i;

function resolveUserName(user) {
  const rawName = String(user?.name || "").trim();
  const loginId = String(user?.login_id || user?.username || "").trim();
  const looksEncrypted = rawName.startsWith("aes256gcm:");
  return (
    (rawName && !looksEncrypted && !BRAND_OR_PLACEHOLDER.test(rawName) ? rawName : null)
    || loginId
    || "사용자"
  );
}

export default function useUserSiteChrome({ homePath = "/home" } = {}) {
  const navigate = useNavigate();
  const [user] = useState(() => getCurrentUser());
  const familyMember = isFamilyMemberAccount(user);
  const userId = user?.id || user?.user_id || "";
  const userName = resolveUserName(user);

  const [rooms, setRooms] = useState([]);
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const [planCode, setPlanCode] = useState(
    () => String(user?.plan_code || user?.selected_plan || "FREE").toUpperCase()
  );
  const [unreadNotices, setUnreadNotices] = useState(0);
  const [jesaAccess, setJesaAccess] = useState(null);

  const fetchRooms = useCallback(async () => {
    if (!userId) {
      setRoomsLoaded(true);
      return;
    }
    try {
      const res = await API.get("/memorial-rooms/", {
        params: { current_user_id: userId, current_user_role: "user" },
      });
      setRooms(Array.isArray(res.data) ? res.data : []);
    } catch {
      setRooms([]);
    } finally {
      setRoomsLoaded(true);
    }
  }, [userId]);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await API.get("/auth/me");
        if (cancelled || !res?.data) return;
        loginUser({ ...user, ...res.data }, { context: "user" });
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await API.get("/v1/me/subscription");
        const code = String(res.data?.plan_code || "FREE").toUpperCase();
        if (!cancelled) setPlanCode(code);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || familyMember) return undefined;
    let cancelled = false;
    let timer = null;
    const stopPoll = () => {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const load = async () => {
      try {
        const res = await freshGet("/v1/me/jesa-access");
        if (cancelled) return;
        const data = res.data || null;
        setJesaAccess(data);
        const pending = (data?.pending_deposits || []).length > 0;
        if (pending && !timer) timer = window.setInterval(load, 3000);
        if (!pending) stopPoll();
      } catch {
        if (!cancelled) setJesaAccess(null);
        stopPoll();
      }
    };
    load();
    return () => {
      cancelled = true;
      stopPoll();
    };
  }, [userId, familyMember]);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    let timer = null;
    let bc = null;

    const refreshUnread = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const res = await listMyNotices(100);
        if (cancelled) return;
        setUnreadNotices(Number(res.data?.unread_count || 0));
      } catch {
        /* ignore */
      }
    };

    refreshUnread();
    timer = window.setInterval(refreshUnread, 15000);
    const onVis = () => {
      if (document.visibilityState === "visible") refreshUnread();
    };
    const onLocal = () => refreshUnread();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onLocal);
    window.addEventListener("eruso:notices-changed", onLocal);
    try {
      bc = new BroadcastChannel("eruso-notices");
      bc.onmessage = () => refreshUnread();
    } catch {
      bc = null;
    }

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onLocal);
      window.removeEventListener("eruso:notices-changed", onLocal);
      try {
        bc?.close();
      } catch {
        /* ignore */
      }
    };
  }, [userId]);

  const familyOnlyFromRooms =
    roomsLoaded &&
    rooms.length > 0 &&
    rooms.every((r) => r.viewer_role === "family" || r.viewer_role === "ilchon") &&
    !rooms.some((r) => r.viewer_role === "owner");
  const isFamilyViewer = familyMember || familyOnlyFromRooms;

  const roleBadgeLabel = useMemo(() => {
    if (isFamilyViewer) {
      const r =
        rooms.find((x) => x.viewer_role === "family")
        || rooms.find((x) => x.viewer_role === "ilchon")
        || rooms[0];
      return familyRoleLabel(r);
    }
    const r = rooms.find((x) => x.viewer_role === "owner") || rooms[0];
    return ownerRoleLabel(r);
  }, [isFamilyViewer, rooms]);

  const gradeBadge = getPlanGradeBadge(planCode);

  const handleLogout = () => {
    logoutUser();
    navigate("/login", { replace: true });
  };

  const handlePricing = () => navigate("/pricing");

  const handleConsult = () => openUserConsultModal();

  const handleConsultHistory = () => {
    openUserConsultHistoryModal(user?.phone || "");
  };

  return {
    user,
    userName,
    roleBadgeLabel,
    isFamilyViewer,
    gradeBadge,
    unreadNotices,
    jesaAccess,
    homePath,
    handleLogout,
    handlePricing,
    handleConsult,
    handleConsultHistory,
  };
}
