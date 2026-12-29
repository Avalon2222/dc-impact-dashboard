"use client";
import { useEffect, useRef, useState } from "react";
import type { Anchor } from "@/lib/cutaway";
import { join, num, power, water } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { foldMix } from "@/lib/labels";
import { riskWord } from "@/lib/model";
import type { Light } from "@/lib/store";
import type { SiteDetail } from "@/lib/types";
import css from "./cutaway.module.css";

export function Cutaway({ d, light }: { d: SiteDetail; light: Light }) {
  const t = useT();
  const lang = useLang();
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef<Partial<Record<Anchor, HTMLElement | null>>>({});
  const [state, setState] = useState<"wait" | "ready" | "failed">("wait");

  useEffect(() => {
    let stop = () => {}, gone = false;
    import("@/lib/cutaway")
      .then(({ cutaway }) => {
        if (gone || !canvas.current) return;
        stop = cutaway(canvas.current, d, {
          light,
          mix: d.grid ? foldMix(d.grid.mix) : [1, 1, 1, 1, 1],
          calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          ready: () => setState("ready"),
          moved: (s) => {
            // Dua label di atas balok digeser ke samping kalau saling menutup.
            const a = tags.current.heat, b = tags.current.grid;
            if (a && b) {
              const [l, r, L, R] = s.heat.x <= s.grid.x ? [a, b, s.heat, s.grid] : [b, a, s.grid, s.heat];
              const need = (l.firstElementChild as HTMLElement).offsetWidth / 2 + (r.firstElementChild as HTMLElement).offsetWidth / 2 + 8 - (R.x - L.x);
              const push = Math.abs(L.y - R.y) < 58 && need > 0 ? need / 2 : 0;
              l.style.setProperty("--dx", `${-push}px`);
              r.style.setProperty("--dx", `${push}px`);
            }
            for (const k of Object.keys(s) as Anchor[]) {
              const el = tags.current[k];
              if (!el) continue;
              el.style.transform = `translate(${s[k].x.toFixed(1)}px, ${s[k].y.toFixed(1)}px)`;
              el.style.opacity = s[k].on ? "1" : "0";
            }
          },
        });
      })
      .catch(() => setState("failed"));
    return () => {
      gone = true;
      stop();
    };
  }, [d, light]);

  const tag = (k: Anchor) => (el: HTMLElement | null) => {
    tags.current[k] = el;
  };
  return (
    <div className={css.wrap} data-ready={state === "ready" || undefined}>
      <canvas key={light} ref={canvas} aria-label={t(`3D model of ${d.name}`, `Model 3D ${d.name}`)} role="img" />
      {state === "failed" ? (
        <p className={css.fail}>{t("This device could not start the 3D model.", "Peranti ini tidak bisa menjalankan model 3D.")}</p>
      ) : (
        <>
          {d.mw && (
            <p className={css.tag} ref={tag("heat")}>
              <span>
                {t("Heat out", "Panas keluar")}
                <strong>{join(power(d.mw.v, lang))}</strong>
              </span>
            </p>
          )}
          {d.grid && (
            <p className={css.tag} ref={tag("grid")}>
              <span>
                {t("Grid power", "Listrik jaringan")}
                <strong>{num(d.grid.ci, lang)} g CO₂/kWh</strong>
              </span>
            </p>
          )}
          {d.risk.water !== null && (
            <p className={css.tag} ref={tag("water")} data-low="">
              <span>
                {t("Water stress", "Tekanan air")}
                <strong>{t(riskWord(d.risk.water))}</strong>
              </span>
            </p>
          )}
          {d.foot?.m3 && (
            <p className={css.tag} ref={tag("well")} data-left="">
              <span>
                {t("Cooling water a year", "Air pendingin setahun")}
                <strong>{join(water(d.foot.m3[1], lang))}</strong>
              </span>
            </p>
          )}
        </>
      )}
      <p className={css.note}>
        {d.buildings.length
          ? t("The surface and buildings are real. The soil, water level, pipe and power line are drawn to explain, not surveyed.", "Permukaan dan bangunannya asli. Lapisan tanah, garis air, pipa, dan jalur listrik digambar untuk menjelaskan, bukan hasil survei.")
          : t("The surface is real, but no building outline is mapped here yet. Soil, water level, pipe and power line are drawn to explain.", "Permukaannya asli, tetapi garis bangunannya belum terpetakan. Lapisan tanah, garis air, pipa, dan jalur listrik digambar untuk menjelaskan.")}{" "}
        {t("Imagery © Esri, Maxar.", "Citra © Esri, Maxar.")}
      </p>
    </div>
  );
}
