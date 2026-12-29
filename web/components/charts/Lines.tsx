"use client";
import { useMemo, useState } from "react";
import { useT, type Text } from "@/lib/i18n";
import { nice, useWidth } from "./useWidth";
import css from "./charts.module.css";

export type Series = { id: string; name: Text; color: string; pts: (readonly [number, number])[] };
type Props = {
  title: Text;
  series: Series[];
  x: (v: number) => string;
  y: (v: number) => string;
  ticks: number[];
  height?: number;
  zero?: boolean;
  /** Garis tangga: nilainya bertahan sampai perubahan berikutnya. */
  step?: boolean;
  area?: boolean;
  /** Setelah titik ini grafik dianggap rencana dan digambar lebih pudar. */
  now?: { at: number; label: Text };
  line?: { at: number; label: Text };
  xName: Text;
};


export function Lines({ title, series, x, y, ticks, height = 190, zero, step, area, now, line, xName }: Props) {
  const t = useT();
  const [ref, W, wait] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const all = series.flatMap((s) => s.pts);
  const xs = useMemo(() => [...new Set(series.flatMap((s) => s.pts.map((p) => p[0])))].sort((a, b) => a - b), [series]);
  const x0 = xs[0], x1 = xs[xs.length - 1];
  const vals = [...all.map((p) => p[1]), ...(line ? [line.at] : [])];
  const grid = nice(zero ? Math.min(0, ...vals) : Math.min(...vals), Math.max(...vals), height < 150 ? 2 : 4);
  const y0 = grid[0], y1 = grid[grid.length - 1];
  // Ruang untuk angka sumbu, supaya garisnya tidak menabrak tulisan.
  const M = { l: Math.max(...grid.map((g) => y(g).length)) * 6.7 + 12, r: 5, t: 12, b: 26 };
  const px = (v: number) => M.l + ((v - x0) / (x1 - x0 || 1)) * (W - M.l - M.r);
  const py = (v: number) => height - M.b - ((v - y0) / (y1 - y0 || 1)) * (height - M.t - M.b);
  const d = (pts: Series["pts"]) =>
    pts.map((p, i) => (i === 0 ? `M${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}` : step ? `H${px(p[0]).toFixed(1)}V${py(p[1]).toFixed(1)}` : `L${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`)).join("");
  const valueAt = (s: Series, v: number) => {
    let out: number | null = null;
    for (const p of s.pts) {
      if (p[0] > v) break;
      if (step || p[0] === v) out = p[1];
    }
    return out;
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), v = x0 + ((e.clientX - b.left - M.l) / (W - M.l - M.r)) * (x1 - x0);
    setAt(xs.reduce((a, c) => (Math.abs(c - v) < Math.abs(a - v) ? c : a), xs[0]));
  };
  const left = at === null ? 0 : px(at);
  // Label yang akan bertabrakan di layar sempit dijarangkan dengan jarak yang tetap rata.
  const label = (v: number) => {
    const w = x(v).length * 6.7, c = px(v), end = W - c < w / 2;
    return { v, c, end, from: end ? c - w : c - w / 2, to: end ? c : c + w / 2 };
  };
  let every = 1, labels = ticks.map(label);
  while (every < ticks.length && labels.some((l, i) => i > 0 && l.from < labels[i - 1].to + 8)) {
    every++;
    labels = ticks.filter((_, i) => i % every === 0).map(label);
  }

  return (
    <figure className={css.chart}>
      <figcaption className={css.title}>{t(title)}</figcaption>
      {series.length > 1 && (
        <ul className={css.keys}>
          {series.map((s) => (
            <li key={s.id}>
              <i style={{ background: s.color }} />
              {t(s.name)}
            </li>
          ))}
        </ul>
      )}
      <div ref={ref} className={css.plot}>
        <svg data-wait={wait || undefined} viewBox={`0 0 ${W} ${height}`} width={W} height={height} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} role="img" aria-label={t(title)}>
          {now && now.at < x1 && (
            <defs>
              <clipPath id={`p-${series[0].id}`}>
                <rect x="0" y="0" width={px(now.at)} height={height} />
              </clipPath>
            </defs>
          )}
          {grid.map((g) => (
            <g key={g}>
              <line x1={M.l} x2={W} y1={py(g)} y2={py(g)} className={css.grid} data-base={g === y0 || undefined} />
              <text x={0} y={py(g) + 4} className={css.tick}>
                {y(g)}
              </text>
            </g>
          ))}
          {labels.map((l) => (
            <text key={l.v} x={l.c} y={height - 6} className={css.tick} textAnchor={l.end ? "end" : "middle"}>
              {x(l.v)}
            </text>
          ))}
          {line && (
            <g>
              <line x1={M.l} x2={W} y1={py(line.at)} y2={py(line.at)} className={css.ref} />
              <text x={W} y={py(line.at) - 6} className={css.tick} textAnchor="end">
                {t(line.label)}
              </text>
            </g>
          )}
          {series.map((s) => {
            const p = d(s.pts), clip = now && now.at < x1 ? `url(#p-${series[0].id})` : undefined;
            const fill = `${p}V${py(y0)}H${px(s.pts[0][0])}Z`;
            return (
              <g key={s.id}>
                {area && <path d={fill} fill={s.color} opacity={0.1} />}
                {area && clip && <path d={fill} fill={s.color} opacity={0.18} clipPath={clip} />}
                {clip && <path d={p} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" />}
                <path d={p} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" clipPath={clip} />
              </g>
            );
          })}
          {now && now.at > x0 && now.at < x1 && (
            <g>
              <line x1={px(now.at)} x2={px(now.at)} y1={M.t - 6} y2={height - M.b} className={css.now} />
              <text x={px(now.at) + (px(now.at) > W - 70 ? -6 : 6)} y={M.t} className={css.tick} data-strong="" textAnchor={px(now.at) > W - 70 ? "end" : "start"}>
                {t(now.label)}
              </text>
            </g>
          )}
          {at !== null && (
            <g pointerEvents="none">
              <line x1={left} x2={left} y1={M.t - 6} y2={height - M.b} className={css.cross} />
              {series.map((s) => {
                const v = valueAt(s, at);
                return v === null ? null : <circle key={s.id} cx={left} cy={py(v)} r={4.5} fill={s.color} className={css.dot} />;
              })}
            </g>
          )}
        </svg>
        {at !== null && (
          <div className={css.tip} style={left > W / 2 ? { right: W - left + 10 } : { left: left + 10 }}>
            <span>{x(at)}</span>
            {series.map((s) => {
              const v = valueAt(s, at);
              return v === null ? null : (
                <strong key={s.id}>
                  {series.length > 1 && <i style={{ background: s.color }} />}
                  {y(v)}
                </strong>
              );
            })}
          </div>
        )}
      </div>
      <details className={css.table}>
        <summary>{t("Show as table", "Tampilkan sebagai tabel")}</summary>
        <div className={css.tableBox} tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>{t(xName)}</th>
                {series.map((s) => (
                  <th key={s.id}>{t(s.name)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {xs.map((v) => (
                <tr key={v}>
                  <td>{x(v)}</td>
                  {series.map((s) => {
                    const n = valueAt(s, v);
                    return <td key={s.id}>{n === null ? "" : y(n)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
