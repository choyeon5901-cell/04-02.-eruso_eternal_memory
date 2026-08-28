/**
 * AdminPage / AdminPageHeader / AdminPageBody — page chrome
 * variant: navy | plain
 * 메뉴명 옆 sub/desc는 우측 ? 안내로 모음
 * Layout의 AdminChromeProvider가 있으면 헤더는 페이지 전환 시 유지되고 내용만 갱신
 */
import { createContext, memo, useContext, useLayoutEffect, useState } from "react";
import AdminHelpTip from "./AdminHelpTip";
import AppBreadcrumb from "../AppBreadcrumb";

const AdminChromeSetterContext = createContext(null);
const AdminChromeStateContext = createContext(null);

function HostedAdminHeader() {
  const chrome = useContext(AdminChromeStateContext);
  return (
    <AdminPageHeader
      title={chrome?.title}
      overline={chrome?.overline}
      sub={chrome?.sub}
      desc={chrome?.desc}
      action={chrome?.action}
    />
  );
}

const StableOutlet = memo(function StableOutlet({ children }) {
  return children;
});

export function AdminChromeProvider({ children }) {
  const [chrome, setChrome] = useState(null);
  return (
    <AdminChromeSetterContext.Provider value={setChrome}>
      <AdminChromeStateContext.Provider value={chrome}>
        <HostedAdminHeader />
      </AdminChromeStateContext.Provider>
      <StableOutlet>{children}</StableOutlet>
    </AdminChromeSetterContext.Provider>
  );
}

function HeaderHelpTip({ title, sub, desc }) {
  const parts = [sub, desc].filter((v) => {
    if (v == null || v === false) return false;
    if (typeof v === "string") return v.trim().length > 0;
    return true;
  });
  if (!parts.length) return null;
  const label = typeof title === "string" && title.trim() ? `${title} 안내` : "안내";
  return (
    <AdminHelpTip label={label}>
      {parts.map((part, i) => (
        <p
          key={i}
          className="admin-help-tip__note"
          style={{ margin: i === parts.length - 1 ? 0 : undefined }}
        >
          {part}
        </p>
      ))}
    </AdminHelpTip>
  );
}

export function AdminPageHeader({
  title,
  overline,
  sub,
  desc,
  action,
  className = "",
  ...rest
}) {
  const classes = ["admin-page-header", className].filter(Boolean).join(" ");
  const tip = <HeaderHelpTip title={title} sub={sub} desc={desc} />;

  return (
    <header className={classes} {...rest}>
      <div className="admin-page-header__meta">
        <AppBreadcrumb variant="admin" />
        {overline ? (
          <p className="admin-page-header__overline visually-hidden">{overline}</p>
        ) : null}
        <div className="admin-page-header__title-row">
          {title ? <h1 className="admin-page-header__title">{title}</h1> : null}
        </div>
      </div>
      <div className="admin-page-header__action">
        {action}
        {tip}
      </div>
    </header>
  );
}

export function AdminPageBody({ className = "", children, ...rest }) {
  const classes = ["admin-page-body", className].filter(Boolean).join(" ");
  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}

export default function AdminPage({
  title,
  overline,
  sub,
  desc,
  action,
  variant = "navy",
  className = "",
  children,
  ...rest
}) {
  const setChrome = useContext(AdminChromeSetterContext);
  const hosted = typeof setChrome === "function";
  const safeVariant = variant === "plain" ? "plain" : "navy";
  const classes = [
    "admin-page",
    `admin-page--${safeVariant}`,
    hosted ? "admin-page--hosted-header" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const hasHeader = Boolean(title || overline || sub || desc || action);

  useLayoutEffect(() => {
    if (!hosted) return undefined;
    setChrome({
      hasHeader,
      title,
      overline,
      sub,
      desc,
      action,
    });
  });

  useLayoutEffect(() => {
    if (!hosted) return undefined;
    return () => setChrome(null);
  }, [hosted, setChrome]);

  return (
    <div className={classes} {...rest}>
      {!hosted && hasHeader ? (
        <AdminPageHeader
          title={title}
          overline={overline}
          sub={sub}
          desc={desc}
          action={action}
        />
      ) : null}
      <AdminPageBody>{children}</AdminPageBody>
    </div>
  );
}
