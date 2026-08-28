import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useNavigate, useLocation, Link, Outlet } from 'react-router-dom';
import {
  ChartBar, House, Scroll, ClipboardText, ChartLineUp, Gear, Bell,
  Desktop, User, SignOut, UsersThree, LinkSimple, VideoCamera, FlowerLotus,
  CaretDown, ChatCircle,
} from '@phosphor-icons/react';
import { logoutUser, getCurrentUser, getAccessToken } from '../auth';
import MobileSitemapDrawer, { HamburgerButton, SITEMAP_ICON_PROPS } from './MobileSitemapDrawer';
import DisplayGuideLink from './DisplayGuideLink';
import { AdminChromeProvider } from './admin';
import StableModalShell from './StableModalShell';

const NAV_GROUPS = [
  {
    id: 'summary',
    title: '메인 요약',
    items: [
      { name: '대시보드', Icon: ChartBar, path: '/admin/dashboard' },
    ],
  },
  {
    id: 'memorial',
    title: '추모 및 콘텐츠 관리',
    items: [
      { name: '추모관 관리', Icon: House, path: '/admin/home' },
      { name: '부고장 관리', Icon: Scroll, path: '/admin/funeral-notices' },
      { name: '고인 미디어', Icon: VideoCamera, path: '/admin/deceased-media' },
      { name: '제사방 현황', Icon: FlowerLotus, path: '/admin/jesa-sessions' },
    ],
  },
  {
    id: 'ops',
    title: '고객 및 서비스 운영',
    items: [
      { name: '상담·이용신청', Icon: ClipboardText, path: '/consultations' },
      { name: '사용자 배분', Icon: UsersThree, path: '/admin/user-assignments' },
      { name: '기일 알림', Icon: Bell, path: '/admin/anniversary-notify' },
    ],
  },
  {
    id: 'community',
    title: '커뮤니티 관리',
    items: [
      { name: '커뮤니티 의견', Icon: ChatCircle, path: '/admin/community' },
    ],
  },
  {
    id: 'system',
    title: '통계 및 시스템 설정',
    items: [
      { name: '통계 및 로그', Icon: ChartLineUp, path: '/admin/stats' },
      { name: '접속 URL 통계', Icon: LinkSimple, path: '/admin/page-visits' },
      { name: '시스템 관리', Icon: Gear, path: '/admin' },
    ],
  },
];

function navGroupIdForPath(pathname) {
  return NAV_GROUPS.find((g) =>
    g.items.some((item) =>
      item.path === '/admin'
        ? pathname === '/admin' || pathname === '/admin/'
        : pathname === item.path || pathname.startsWith(`${item.path}/`)
    )
  )?.id || NAV_GROUPS[0]?.id;
}

const MOBILE_MQ = '(max-width: 767px)';

const S = {
  wrap: {
    display: 'flex',
    height: '100dvh',
    maxHeight: '100dvh',
    overflow: 'hidden',
    background: 'var(--eruso-cream-50)',
    fontFamily: "var(--eruso-font-sans)",
  },
  aside: {
    width: 220, minWidth: 220, background: 'var(--eruso-navy-900)',
    display: 'flex', flexDirection: 'column',
    height: '100%',
    overflowY: 'auto', zIndex: 10, boxShadow: 'var(--eruso-shadow-md)',
    flexShrink: 0,
  },
  logo: {
    padding: '20px 20px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)',
  },
  userBlock: {
    padding: '14px 16px', borderBottom: '1px solid rgba(255,255,255,0.06)',
    background: 'rgba(199,166,91,0.06)',
  },
  userInner: {
    display: 'flex', alignItems: 'center', gap: 10,
  },
  avatar: {
    width: 36, height: 36, borderRadius: '50%',
    background: 'linear-gradient(135deg, var(--eruso-gold-600), var(--eruso-gold-700))',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    color: 'var(--eruso-cream-50)', fontWeight: 700, fontSize: 15, flexShrink: 0,
  },
  userName:   { color: 'var(--eruso-cream-50)', fontWeight: 700, fontSize: 13, margin: 0 },
  userRole:   { color: 'var(--eruso-gold-600)', fontSize: 11, marginTop: 1 },
  nav: { padding: '10px 10px 14px', flex: 1, display: 'flex', flexDirection: 'column', gap: 4 },
  navGroup: { marginTop: 0 },
  navGroupBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    width: '100%',
    margin: 0,
    padding: '9px 10px',
    border: 'none',
    borderRadius: 2,
    background: 'transparent',
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12,
    fontWeight: 700,
    fontFamily: 'inherit',
    textAlign: 'left',
    lineHeight: 1.35,
    wordBreak: 'keep-all',
    cursor: 'pointer',
  },
  navGroupBtnActive: {
    background: 'rgba(199,166,91,0.10)',
    color: 'var(--eruso-gold-600)',
  },
  navGroupItems: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    padding: '2px 0 6px 6px',
  },
  navLinkBase: {
    display: 'block', padding: '10px 14px', borderRadius: 2,
    color: 'rgba(255,255,255,0.55)', fontSize: 13, fontWeight: 500,
    textDecoration: 'none', transition: 'all 0.15s',
  },
  navLinkActive: {
    background: 'rgba(199,166,91,0.18)', color: 'var(--eruso-gold-600)',
    fontWeight: 700, border: '1px solid rgba(199,166,91,0.3)',
  },
  footer: {
    padding: '12px 12px 16px', borderTop: '1px solid rgba(255,255,255,0.06)',
  },
  mypageBtn: {
    display: 'flex', alignItems: 'center', gap: 8,
    width: '100%', padding: '9px 14px', borderRadius: 2, border: 'none',
    background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.6)',
    fontSize: 12, fontWeight: 500, cursor: 'pointer',
    textDecoration: 'none', marginBottom: 6, transition: 'all 0.15s',
  },
  logoutBtn: {
    display: 'flex', alignItems: 'center', gap: 8,
    width: '100%', padding: '10px 14px', borderRadius: 2, border: 'none',
    background: 'rgba(194,84,80,0.10)',
    color: 'var(--eruso-danger)',
    fontSize: 13, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
  },
  copyright: {
    color: 'rgba(255,255,255,0.2)', fontSize: 10, textAlign: 'center', marginTop: 10,
  },
  guideLink: {
    display: 'block',
    marginTop: 6,
    color: 'rgba(255,255,255,0.42)',
    fontSize: 10,
    textAlign: 'center',
    textDecoration: 'none',
  },
  main: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    height: '100%',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  },
  mobileTop: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    height: 56,
    padding: '0 14px',
    background: 'var(--eruso-navy-900)',
    flexShrink: 0,
    borderBottom: '1px solid rgba(255,255,255,0.08)',
  },
};

function useIsMobile() {
  const [mobile, setMobile] = useState(
    typeof window !== 'undefined' ? window.matchMedia(MOBILE_MQ).matches : false
  );
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_MQ);
    const onChange = () => setMobile(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return mobile;
}

const ADMIN_API_BASE = (process.env.REACT_APP_API_BASE_URL || 'https://api.erum2026.co.kr/api')
  .replace(/\/api\/?$/, '');

function formatNoticeWhen(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
    return d.toLocaleString('ko-KR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(iso).slice(0, 16);
  }
}

function previewNoticeBody(text, max = 72) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max)}…`;
}

function AdminNoticeModal({ items, unread, onClose, onOpenConsultations, onSelectNotice }) {
  const [selectedId, setSelectedId] = useState(items[0]?.id || null);

  useEffect(() => {
    setSelectedId((prev) => {
      if (prev && items.some((item) => item.id === prev)) return prev;
      return items[0]?.id || null;
    });
  }, [items]);

  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) || items[0] || null,
    [items, selectedId]
  );

  const node = (
    <StableModalShell onClose={onClose} maxWidth={920} fixedHeight zIndex={13000}>
      <div className="admin-notice-modal">
        <div className="admin-notice-modal__body">
          <section className="admin-notice-modal__list" aria-label="알림 목록">
            <div className="admin-notice-modal__list-head">
              <div>
                <p className="admin-notice-modal__eyebrow">ADMIN NOTICE</p>
                <h2 className="admin-notice-modal__title">관리자 알림</h2>
              </div>
              <span className="admin-notice-modal__count">
                전체 {items.length}건 · 미확인 {unread}건
              </span>
            </div>
            <div className="admin-notice-modal__items">
              {items.length ? items.map((item) => {
                const active = item.id === selected?.id;
                const unreadItem = !item.is_read;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`admin-notice-modal__item${active ? ' is-active' : ''}`}
                    onClick={() => {
                      setSelectedId(item.id);
                      onSelectNotice?.(item);
                    }}
                  >
                    <div className="admin-notice-modal__item-top">
                      <strong>{item.title || '알림'}</strong>
                      {unreadItem ? <span className="admin-notice-modal__badge">새 알림</span> : null}
                    </div>
                    <p className="admin-notice-modal__item-body">
                      {previewNoticeBody(item.body, 88) || '내용 없음'}
                    </p>
                    <span className="admin-notice-modal__item-time">
                      {formatNoticeWhen(item.created_at)}
                    </span>
                  </button>
                );
              }) : (
                <div className="admin-notice-modal__empty">새 알림이 없습니다.</div>
              )}
            </div>
          </section>

          <section className="admin-notice-modal__detail" aria-label="알림 상세">
            {selected ? (
              <>
                <div className="admin-notice-modal__detail-head">
                  <span className="admin-notice-modal__detail-badge">
                    {selected.is_read ? '확인됨' : '미확인'}
                  </span>
                  <span className="admin-notice-modal__detail-time">
                    {formatNoticeWhen(selected.created_at)}
                  </span>
                </div>
                <h3 className="admin-notice-modal__detail-title">
                  {selected.title || '알림'}
                </h3>
                <div className="admin-notice-modal__detail-text">
                  {selected.body || '내용이 없습니다.'}
                </div>
              </>
            ) : (
              <div className="admin-notice-modal__empty admin-notice-modal__empty--detail">
                확인할 알림이 없습니다.
              </div>
            )}
          </section>
        </div>

        <div className="admin-notice-modal__footer">
          <button
            type="button"
            className="admin-notice-modal__btn admin-notice-modal__btn--secondary"
            onClick={onClose}
          >
            닫기
          </button>
          <button
            type="button"
            className="admin-notice-modal__btn admin-notice-modal__btn--primary"
            onClick={() => {
              onClose?.();
              onOpenConsultations?.();
            }}
          >
            상담·이용신청 보기
          </button>
        </div>
      </div>
    </StableModalShell>
  );

  if (typeof document === 'undefined') return node;
  return createPortal(node, document.body);
}

function AdminNoticeBell({ onOpenConsultations }) {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);

  const load = useCallback(async () => {
    const token = getAccessToken({ context: 'admin' }) || getAccessToken();
    if (!token) return;
    try {
      const res = await fetch(`${ADMIN_API_BASE}/api/app/notices?limit=8`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      setUnread(Number(data.unread_count || 0));
      setItems(Array.isArray(data.notices) ? data.notices : []);
    } catch {
      /* 알림 API 실패 시 뱃지 숨김 */
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 20000);
    return () => window.clearInterval(timer);
  }, [load]);

  const markRead = useCallback(async (notice) => {
    const noticeId = Number(notice?.id);
    if (!noticeId || notice?.is_read) return;
    const token = getAccessToken({ context: 'admin' }) || getAccessToken();
    if (!token) return;

    setItems((prev) => prev.map((item) => (
      Number(item.id) === noticeId ? { ...item, is_read: true } : item
    )));
    setUnread((prev) => Math.max(0, prev - 1));

    try {
      const res = await fetch(`${ADMIN_API_BASE}/api/app/notices/${noticeId}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('read-failed');
    } catch {
      setItems((prev) => prev.map((item) => (
        Number(item.id) === noticeId ? { ...item, is_read: false } : item
      )));
      setUnread((prev) => prev + 1);
    }
  }, []);

  return (
    <>
    <div style={{ position: 'relative', marginLeft: 'auto' }}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={unread > 0 ? `관리자 알림, 읽지 않음 ${unread}건` : '관리자 알림'}
        style={{
          position: 'relative', border: 'none', background: 'rgba(255,255,255,0.08)',
          color: '#fff', width: 34, height: 34, borderRadius: 2, cursor: 'pointer',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <Bell size={16} weight="regular" />
        {unread > 0 && (
          <span style={{
            position: 'absolute', top: -4, right: -4, minWidth: 16, height: 16, padding: '0 4px',
            borderRadius: 2, background: '#dc2626', color: '#fff', fontSize: 10, fontWeight: 800,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
    </div>
    {open ? (
      <AdminNoticeModal
        items={items}
        unread={unread}
        onClose={() => setOpen(false)}
        onOpenConsultations={onOpenConsultations}
        onSelectNotice={markRead}
      />
    ) : null}
    </>
  );
}

export default function Layout({ children }) {
  const navigate    = useNavigate();
  const location    = useLocation();
  const currentUser = getCurrentUser({ context: "admin" });
  const userName    = currentUser?.name || currentUser?.login_id || '관리자';
  const [hoveredPath, setHoveredPath]     = useState(null);
  const [hoveredGroup, setHoveredGroup]   = useState(null);
  const [logoutHover, setLogoutHover]     = useState(false);
  const [mypageHover, setMypageHover]     = useState(false);
  const [menuOpen, setMenuOpen]           = useState(false);
  const [openGroupId, setOpenGroupId]     = useState(() => navGroupIdForPath(location.pathname));
  const isMobile = useIsMobile();

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyHeight: body.style.height,
    };
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.height = '100%';
    return () => {
      html.style.overflow = prev.htmlOverflow;
      body.style.overflow = prev.bodyOverflow;
      body.style.height = prev.bodyHeight;
    };
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const openMypage = useCallback(() => {
    navigate(`/mypage?from=admin`, {
      state: { adminContext: true, returnTo: location.pathname },
    });
  }, [navigate, location.pathname]);

  const handleLogout = useCallback(() => {
    logoutUser({ context: "admin" });
    navigate('/admin-login', { replace: true });
  }, [navigate]);

  const isActivePath = (path) =>
    path === '/admin'
      ? location.pathname === '/admin' || location.pathname === '/admin/'
      : location.pathname === path || location.pathname.startsWith(path + '/');

  const activeGroupId = NAV_GROUPS.find((g) =>
    g.items.some((item) => isActivePath(item.path))
  )?.id || NAV_GROUPS[0]?.id;

  useEffect(() => {
    setOpenGroupId(activeGroupId);
  }, [activeGroupId]);

  const toggleGroup = (id) => {
    setOpenGroupId((prev) => (prev === id ? null : id));
  };

  const sitemapItems = NAV_GROUPS.map((group) => ({
    id: `group-${group.id}`,
    type: 'group',
    label: group.title,
    open: group.id === openGroupId,
    items: group.items.map((item) => ({
      id: item.path,
      label: item.name,
      icon: <item.Icon {...SITEMAP_ICON_PROPS} />,
      active: isActivePath(item.path),
      to: item.path,
    })),
  }));

  const sitemapFooter = [
    {
      id: 'guide',
      label: '화면 표시 가이드',
      icon: <Desktop {...SITEMAP_ICON_PROPS} />,
      to: '/guide/display/admin',
    },
    {
      id: 'mypage',
      label: '마이페이지',
      icon: <User {...SITEMAP_ICON_PROPS} />,
      onClick: openMypage,
    },
    {
      id: 'logout',
      label: '로그아웃',
      icon: <SignOut {...SITEMAP_ICON_PROPS} />,
      onClick: handleLogout,
    },
  ];

  const renderDesktopNav = () => (
    <aside id="primary-nav" style={S.aside} className="admin-desktop-sidebar">
      <div className="admin-desktop-sidebar__brand" style={{ ...S.logo, display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{
          width: 36, height: 36, borderRadius: 2, flexShrink: 0,
          background: "var(--eruso-gradient-navy)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <span style={{ color: "var(--eruso-gold-600)", fontSize: 18, fontWeight: 800 }}>E</span>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{
            color: "var(--eruso-gold-600)", fontSize: 14, fontWeight: 700,
            letterSpacing: "0.02em", lineHeight: 1.4, wordBreak: "keep-all",
            whiteSpace: "normal",
          }}>영원한 기억 속으로</div>
        </div>
      </div>

      <div style={S.userBlock}>
        <div style={S.userInner}>
          <div style={S.avatar}>{userName.charAt(0).toUpperCase()}</div>
          <div>
            <p style={S.userName}>{userName}</p>
            <p style={S.userRole}>관리자</p>
          </div>
          <AdminNoticeBell onOpenConsultations={() => navigate('/consultations')} />
        </div>
      </div>

      <nav style={S.nav}>
        {NAV_GROUPS.map((group) => {
          const groupActive = group.items.some((item) => isActivePath(item.path));
          const expanded = openGroupId === group.id;
          const groupHover = hoveredGroup === group.id;
          return (
            <div key={group.id} style={S.navGroup}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => toggleGroup(group.id)}
                onMouseEnter={() => setHoveredGroup(group.id)}
                onMouseLeave={() => setHoveredGroup(null)}
                style={{
                  ...S.navGroupBtn,
                  ...(groupActive ? S.navGroupBtnActive : {}),
                  ...(groupHover && !groupActive
                    ? { background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.88)' }
                    : {}),
                }}
              >
                <span>{group.title}</span>
                <CaretDown
                  size={14}
                  weight="bold"
                  style={{
                    flexShrink: 0,
                    transform: expanded ? 'rotate(0deg)' : 'rotate(-90deg)',
                    transition: 'transform 0.15s',
                    opacity: 0.7,
                  }}
                />
              </button>
              {expanded ? (
                <div style={S.navGroupItems}>
                  {group.items.map((item) => {
                    const active = isActivePath(item.path);
                    const isHover = hoveredPath === item.path;
                    const ItemIcon = item.Icon;
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        end={item.path === '/admin'}
                        style={{
                          ...S.navLinkBase,
                          padding: '8px 12px',
                          ...(active ? S.navLinkActive : {}),
                          ...(isHover && !active
                            ? { background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.8)' }
                            : {}),
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                        onMouseEnter={() => setHoveredPath(item.path)}
                        onMouseLeave={() => setHoveredPath(null)}
                      >
                        <ItemIcon size={16} weight="regular" style={{ flexShrink: 0 }} />
                        {item.name}
                      </NavLink>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div style={S.footer}>
        <button
          onClick={openMypage}
          style={{
            ...S.mypageBtn,
            ...(mypageHover ? { background: 'rgba(255,255,255,0.10)', color: 'rgba(255,255,255,0.85)' } : {}),
          }}
          onMouseEnter={() => setMypageHover(true)}
          onMouseLeave={() => setMypageHover(false)}
        >
          <User size={16} weight="regular" />
          <span>{userName} 님 · 마이페이지</span>
        </button>

        <button
          onClick={handleLogout}
          style={{
            ...S.logoutBtn,
            ...(logoutHover
              ? { background: 'rgba(194,84,80,0.20)', color: 'var(--eruso-danger)' }
              : {}),
          }}
          onMouseEnter={() => setLogoutHover(true)}
          onMouseLeave={() => setLogoutHover(false)}
        >
          <SignOut size={16} weight="regular" />
          <span>LOGOUT</span>
        </button>

        <p style={S.copyright}>© 2025 eruso.co.kr</p>
        <Link to="/guide/display/admin" style={S.guideLink}>화면 표시 가이드 (운영)</Link>
      </div>
    </aside>
  );

  return (
    <div className="admin-layout-shell">
      <div
        className="admin-layout-shell__body"
        style={{
          ...S.wrap,
          height: 'auto',
          maxHeight: 'none',
          flex: 1,
          minHeight: 0,
          flexDirection: isMobile ? 'column' : 'row',
        }}
      >
        {isMobile ? (
          <header style={S.mobileTop} className="admin-mobile-topbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <div style={{
                width: 32, height: 32, borderRadius: 2, flexShrink: 0,
                background: 'var(--eruso-gradient-navy)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <span style={{ color: 'var(--eruso-gold-600)', fontSize: 14, fontWeight: 800 }}>E</span>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{
                  color: 'var(--eruso-gold-600)', fontSize: 13, fontWeight: 700,
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                }}>영원한 기억 속으로</div>
                <div style={{ color: 'rgba(255,255,255,0.45)', fontSize: 11 }}>{userName} · 관리자</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <AdminNoticeBell onOpenConsultations={() => { setMenuOpen(false); navigate('/consultations'); }} />
              <HamburgerButton onClick={() => setMenuOpen(true)} label="관리자 메뉴" />
            </div>
          </header>
        ) : (
          renderDesktopNav()
        )}

        <main id="main-content" tabIndex={-1} style={S.main}>
          <AdminChromeProvider>
            {children ?? <Outlet />}
          </AdminChromeProvider>
        </main>
      </div>

      <aside className="admin-layout-guide" aria-label="화면 표시 안내">
        <DisplayGuideLink variant="dark" audience="admin" mode="modal" />
      </aside>

      <MobileSitemapDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="관리자 메뉴"
        subtitle="이동할 메뉴를 선택하세요"
        items={sitemapItems}
        footerItems={sitemapFooter}
      />
    </div>
  );
}
