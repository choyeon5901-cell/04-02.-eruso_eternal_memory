import { useState } from "react";

function fmtNum(n) {
  return Number(n || 0).toLocaleString("ko-KR");
}

function fmtMd(iso) {
  const p = String(iso || "").slice(5).split("-");
  if (p.length < 2) return iso || "";
  return `${Number(p[0])}/${Number(p[1])}`;
}

function fmtYmdSlash(iso) {
  const p = String(iso || "").split("-");
  if (p.length < 3) return iso || "";
  return `${p[0]}/${p[1]}/${p[2]}`;
}

function dayTotal(d, series) {
  if (series?.length) {
    return series.reduce((s, x) => s + Number(d[x.key] || 0), 0);
  }
  return Number(d.count || 0);
}

function xTickSet(data, series) {
  const hits = [];
  (data || []).forEach((d, i) => {
    if (dayTotal(d, series) > 0) hits.push(i);
  });
  if (!hits.length) return new Set();
  if (hits.length <= 6) return new Set(hits);
  const minGap = data.length > 16 ? 3 : 2;
  const ticks = new Set([hits[0], hits[hits.length - 1]]);
  let last = hits[0];
  hits.slice(1, -1).forEach((i) => {
    if (i - last >= minGap) {
      ticks.add(i);
      last = i;
    }
  });
  return ticks;
}

function niceCeil(n) {
  const v = Math.max(0, Number(n) || 0);
  if (v <= 1) return 1;
  if (v <= 5) return 5;
  if (v <= 10) return 10;
  const exp = 10 ** Math.floor(Math.log10(v));
  const m = v / exp;
  const nice = m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10;
  return nice * exp;
}

function yTickValues(max) {
  const top = Math.max(1, Number(max) || 1);
  const mid = top / 2;
  const midLabel = Number.isInteger(mid) ? mid : Math.round(mid * 10) / 10;
  return [top, midLabel, 0];
}

function barTipRows(date, cnt, yLabel, d, series, formatY) {
  const day = fmtYmdSlash(date);
  const show = formatY || ((n) => `${fmtNum(n)}${yLabel}`);
  if (series?.length && d) {
    return [
      { key: day, label: day },
      ...series
        .filter((s) => Number(d[s.key] || 0) > 0)
        .map((s) => ({ key: s.key, label: s.label, value: show(d[s.key] || 0) })),
    ];
  }
  return [{ key: day, label: day, value: show(cnt), wrap: true }];
}

function BarTip({ rows }) {
  return (
    <div className="dash-vbar__tip" role="tooltip">
      {rows.map((row) => (
        <em key={row.key}>
          {row.value ? (
            row.wrap ? (
              <>
                {row.label} (<strong>{row.value}</strong>)
              </>
            ) : (
              <>
                {row.label} <strong>{row.value}</strong>
              </>
            )
          ) : (
            row.label
          )}
        </em>
      ))}
    </div>
  );
}

export default function AdminVBars({
  data = [],
  color = "var(--eruso-navy-600,#2D5390)",
  yLabel = "건",
  title = "일별 누적",
  emptyText = "기간 데이터 없음",
  series = null,
  hideLegend = false,
  formatY = null,
  className = "",
}) {
  const [pinned, setPinned] = useState(null);
  const rawMax = data.length
    ? Math.max(...data.map((d) => dayTotal(d, series)), 0)
    : 0;
  const max = niceCeil(rawMax);
  if (!data.length) {
    return <p className="dash-empty">{emptyText}</p>;
  }
  const ticks = xTickSet(data, series);
  const yTicks = yTickValues(max);
  const showY = formatY || ((n) => `${fmtNum(n)}${yLabel}`);
  const togglePin = (date) => {
    setPinned((cur) => (cur === date ? null : date));
  };
  return (
    <div className={["dash-dchart", className].filter(Boolean).join(" ")}>
      <div className="dash-dchart__head">
        <span>{title}</span>
        {series?.length ? null : <strong>{showY(rawMax)}</strong>}
      </div>
      <div className="dash-vchart" role="img" aria-label={`${title} ${showY(rawMax)}`}>
        <div className={`dash-vchart__y${formatY ? " is-won" : ""}`} aria-hidden="true">
          {yTicks.map((n) => (
            <span key={`y-${n}`}>{formatY ? formatY(n) : fmtNum(n)}</span>
          ))}
        </div>
        <div className="dash-vchart__main">
          <div className="dash-vbars">
            <div className="dash-vchart__grid" aria-hidden="true">
              {yTicks.map((n) => (
                <i key={`g-${n}`} />
              ))}
            </div>
            {data.map((d) => {
              const cnt = dayTotal(d, series);
              const open = pinned === d.date;
              const tip = cnt ? (
                <BarTip rows={barTipRows(d.date, cnt, yLabel, d, series, formatY)} />
              ) : null;
              const cls = [
                "dash-vbar",
                series?.length ? "dash-vbar--stack" : "",
                cnt ? "" : "is-empty",
                open ? "is-open" : "",
              ].filter(Boolean).join(" ");
              const barH = `${Math.max((cnt / max) * 100, cnt ? 4 : 0)}%`;
              return (
                <div
                  key={d.date}
                  className={cls}
                  role={cnt ? "button" : undefined}
                  tabIndex={cnt ? 0 : undefined}
                  aria-pressed={cnt ? open : undefined}
                  onClick={cnt ? () => togglePin(d.date) : undefined}
                  onKeyDown={cnt ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      togglePin(d.date);
                    }
                  } : undefined}
                >
                  {series?.length ? (
                    <div className="dash-vbar__stack" style={{ height: barH }}>
                      {series.map((s) => {
                        const v = Number(d[s.key] || 0);
                        return (
                          <span
                            key={s.key}
                            className={v ? "is-on" : undefined}
                            style={{
                              height: cnt ? `${(v / cnt) * 100}%` : "0",
                              background: s.color,
                            }}
                          />
                        );
                      })}
                      {tip}
                    </div>
                  ) : (
                    <div className="dash-vbar__fill" style={{ height: barH, background: color }}>
                      {tip}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="dash-vchart__x" aria-hidden="true">
            {data.map((d, i) => (
              <span key={d.date} className={ticks.has(i) ? "is-on" : undefined}>
                {ticks.has(i) ? fmtMd(d.date) : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
      {series?.length && !hideLegend ? (
        <ul className="dash-vlegend">
          {series.map((s) => {
            const n = data.reduce((sum, d) => sum + Number(d[s.key] || 0), 0);
            return (
              <li key={s.key}>
                <i style={{ background: s.color }} />
                {s.label}
                <strong>{fmtNum(n)}{yLabel}</strong>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
