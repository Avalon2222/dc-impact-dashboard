"use client";
import { useMemo, useState } from "react";
import { int } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import type { Building } from "@/lib/types";
import { useWidth } from "./useWidth";
import css from "./charts.module.css";

/** Denah kampus dari atas, digambar dari garis bangunan di OpenStreetMap. */
export function Plan({ buildings }: { buildings: Building[] }) {
  const t = useT();
  const lang = useLang();
  const [ref, W, wait] = useWidth<HTMLDivElement>();
  const [on, setOn] = useState<number | null>(null);
  const g = useMemo(() => {
    const pts = buildings.flatMap((b) => b.r[0]);
    const lon = pts.map((p) => p[0]), lat = pts.map((p) => p[1]);
    const cx = (Math.min(...lon) + Math.max(...lon)) / 2, cy = (Math.min(...lat) + Math.max(...lat)) / 2, k = Math.cos((cy * Math.PI) / 180) * 111320;
    const w = Math.max((Math.max(...lon) - Math.min(...lon)) * k, 40), h = Math.max((Math.max(...lat) - Math.min(...lat)) * 110574, 30);
    return { w, h, at: (p: readonly [number, number]) => [(p[0] - cx) * k, (cy - p[1]) * 110574] as const };
  }, [buildings]);
  const H = Math.round(Math.min(W * 0.62, Math.max(170, (W * g.h) / g.w)));
  const s = Math.min((W - 24) / g.w, (H - 44) / g.h);
  const X = (p: readonly [number, number]) => {
    const [x, y] = g.at(p);
    return `${(W / 2 + x * s).toFixed(1)},${(H / 2 - 8 + y * s).toFixed(1)}`;
  };
  const bar = [2000, 1000, 500, 200, 100, 50, 20].find((m) => m * s < W * 0.3) ?? 10;
  const b = on === null ? null : buildings[on];
  return (
    <div ref={ref} className={css.plan}>
      <svg data-wait={wait || undefined} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={t(`Plan of ${buildings.length} buildings`, `Denah ${buildings.length} bangunan`)} onPointerLeave={() => setOn(null)}>
        {buildings.map((x, i) => (
          <path key={x.osm} d={x.r.map((r) => `M${r.map(X).join("L")}Z`).join("")} fillRule="evenodd" className={css.bldg} data-on={on === i || undefined} data-soon={x.st !== "operating" || undefined} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)} />
        ))}
        <path d={`M12,${H - 16}v6h${bar * s}v-6`} className={css.scale} />
        <text x={18 + bar * s} y={H - 9} className={css.tick}>
          {bar >= 1000 ? `${bar / 1000} km` : `${bar} m`}
        </text>
        <path d={`M${W - 16},${H - 10}v-16m-4,5l4,-5l4,5`} className={css.scale} />
        <text x={W - 28} y={H - 10} className={css.tick} textAnchor="end">
          {t("North", "Utara")}
        </text>
      </svg>
      <p className={css.planNote}>
        {b ? `${b.name ?? t("Building without a name", "Bangunan tanpa nama")}, ${int(b.m2, lang)} m²` : t("Point at a building to see its size.", "Arahkan ke satu bangunan untuk melihat luasnya.")}
      </p>
    </div>
  );
}
