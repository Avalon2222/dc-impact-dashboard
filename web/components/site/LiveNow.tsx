"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ago, dateText, fixed, int, num } from "@/lib/format";
import { km } from "@/lib/geo";
import { gridFor } from "@/lib/gridFor";
import { useLang, useT } from "@/lib/i18n";
import { useLive } from "@/lib/live";
import type { GridsReply, HazardsReply, WeatherReply } from "@/lib/liveTypes";
import { efficiency } from "@/lib/model";
import { itAverage } from "@/lib/reading";
import type { SiteDetail } from "@/lib/types";
import { Lines } from "../charts/Lines";
import { MixBar } from "../charts/MixBar";
import { Loading, Src } from "../ui";
import css from "./site.module.css";

/** Meteran yang berjalan sejak halaman dibuka. Lajunya dari cuaca dan jaringan listrik saat ini. */
function Meter({ kwh, litres, kg }: { kwh: number; litres: number; kg: number }) {
  const t = useT();
  const lang = useLang();
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t0 = performance.now();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = 0;
    const out = el.current!.querySelectorAll("strong");
    const show = (v: number) => (v >= 100 ? int(v, lang) : v >= 10 ? fixed(v, 1, lang) : fixed(v, 2, lang));
    const step = (n: number) => {
      raf = requestAnimationFrame(step);
      if (n - last < (calm ? 1000 : 90)) return;
      last = n;
      const s = (n - t0) / 1000;
      [kwh, litres, kg].forEach((r, i) => (out[i].textContent = show(r * s)));
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [kwh, litres, kg, lang]);
  return (
    <div className={css.meter} ref={el}>
      <p className={css.meterHead}>
        <Src kind="estimated" /> {t("Since you opened this page", "Sejak halaman ini kamu buka")}
      </p>
      <dl>
        <div>
          <dd>
            <strong>0</strong> kWh
          </dd>
          <dt>{t("of electricity", "listrik")}</dt>
        </div>
        <div>
          <dd>
            <strong>0</strong> L
          </dd>
          <dt>{t("of cooling water", "air pendingin")}</dt>
        </div>
        <div>
          <dd>
            <strong>0</strong> kg
          </dd>
          <dt>{t("of CO₂", "CO₂")}</dt>
        </div>
      </dl>
    </div>
  );
}

export function LiveNow({ d, tz }: { d: SiteDetail; tz: string }) {
  const t = useT();
  const lang = useLang();
  const w = useLive<WeatherReply>(`/api/live/weather?lat=${d.lat.toFixed(2)}&lon=${d.lon.toFixed(2)}`, 900_000);
  const g = useLive<GridsReply>("/api/live/grids", 300_000);
  const h = useLive<HazardsReply>("/api/live/hazards", 180_000);
  const grid = g.data ? gridFor(g.data.grids, d) : undefined;
  const [now] = useState(() => Date.now());

  const near = useMemo(
    () =>
      (h.data?.events ?? [])
        .map((e) => ({ e, km: km(d.lat, d.lon, e.lat, e.lon) }))
        .filter((x) => x.km <= (x.e.kind === "quake" ? 500 : 300))
        .sort((a, b) => a.km - b.km)
        .slice(0, 4),
    [h.data, d.lat, d.lon],
  );

  const it = d.status === "operating" ? itAverage(d) : 0;
  const wb = w.data?.wb ?? d.env.wba ?? 12;
  const eff = efficiency(wb, "evaporative", d.seg);
  const ci = grid?.ci ?? d.grid?.ci ?? 459;
  const kwh = (it * eff.pue * 1000) / 3600, litres = (it * eff.wue * 1000) / 3600, kg = (kwh * ci) / 1000;
  const mode = wb < 13 ? t("Outside air alone can carry the cooling.", "Udara luar saja sudah cukup untuk mendinginkan.") : wb < 20 ? t("Outside air helps, with some evaporation on top.", "Udara luar membantu, ditambah sedikit penguapan.") : t("Too humid for free cooling. Evaporation or chillers do the work.", "Terlalu lembap untuk pendinginan gratis. Penguapan atau chiller yang bekerja.");
  const hour = (v: number) => new Date(v).toLocaleTimeString(lang === "id" ? "id-ID" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz });
  const pts = (w.data?.hours ?? []).map((x) => [Date.parse(x.t), x] as const);

  return (
    <>
      {it > 0 && <Meter kwh={kwh} litres={litres} kg={kg} />}
      <div className={css.now}>
        <div className={css.nowCard}>
          <h3>
            {w.data && <Src kind="live" />} {t("Weather on site", "Cuaca di lokasi")}
          </h3>
          {w.data ? (
            <>
              <p className={css.nowBig}>
                {fixed(w.data.temp, 1, lang)} °C
                <small>{t(`wet bulb ${fixed(w.data.wb, 1, lang)} °C`, `bola basah ${fixed(w.data.wb, 1, lang)} °C`)}</small>
              </p>
              <p>{mode}</p>
              <p className={css.fine}>
                {t(`Humidity ${w.data.rh}%, wind ${fixed(w.data.wind, 1, lang)} m/s, cloud ${w.data.cloud}%. MET Norway.`, `Kelembapan ${w.data.rh}%, angin ${fixed(w.data.wind, 1, lang)} m/s, awan ${w.data.cloud}%. MET Norway.`)}
              </p>
            </>
          ) : w.error ? (
            <p>{t("The weather feed is not answering right now.", "Umpan cuaca sedang tidak menjawab.")}</p>
          ) : (
            <Loading lines={3} />
          )}
        </div>
        <div className={css.nowCard}>
          <h3>
            <Src kind={grid ? "live" : "reported"} /> {t("Power it draws from", "Sumber listriknya")}
          </h3>
          {!g.data && !g.error ? (
            <Loading lines={3} />
          ) : (
            <>
              <p className={css.nowBig}>
                {num(ci, lang)} g
                <small>{t("CO₂ per kWh", "CO₂ per kWh")}</small>
              </p>
              {grid ? <MixBar mix={grid.mix} compact /> : null}
              <p className={css.fine}>
                {grid
                  ? `${grid.name}, ${ago(grid.at, lang)}. ${grid.source}.`
                  : t(`${d.grid?.area ?? d.country} does not publish an open live feed, so this is the ${d.grid?.y ?? ""} average.`, `${d.grid?.area ?? d.country} tidak membuka data langsung, jadi ini rata-rata ${d.grid?.y ?? ""}.`)}
              </p>
            </>
          )}
        </div>
        <div className={css.nowCard} data-wide="">
          <h3>
            <Src kind="live" /> {t("Hazards nearby", "Bahaya di sekitar")}
          </h3>
          {!h.data && !h.error ? (
            <Loading lines={2} />
          ) : h.error ? (
            <p>{t("The alert feeds are not answering right now.", "Umpan peringatan sedang tidak menjawab.")}</p>
          ) : near.length ? (
            <ul className={css.alerts}>
              {near.map(({ e, km: dist }) => (
                <li key={e.id}>
                  <a href={e.url} target="_blank" rel="noreferrer">
                    <span>{e.title}</span>
                    <span className="muted">
                      {int(dist, lang)} km, {ago(e.time, lang)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p>{t("No quake, storm, flood or fire alert is active within 300 km.", "Tidak ada peringatan gempa, badai, banjir, atau kebakaran aktif dalam 300 km.")}</p>
          )}
        </div>
      </div>
      {pts.length > 12 && (
        <Lines
          title={{ en: "The next 48 hours, local time", id: "48 jam ke depan, waktu setempat" }}
          xName={{ en: "Time", id: "Waktu" }}
          series={[
            { id: "temp", name: { en: "Air temperature", id: "Suhu udara" }, color: "var(--series-2)", pts: pts.map(([a, x]) => [a, x.temp] as const) },
            { id: "wb", name: { en: "Wet bulb", id: "Bola basah" }, color: "var(--series-1)", pts: pts.map(([a, x]) => [a, x.wb] as const) },
          ]}
          x={(v) => `${v - now > 20 * 3600e3 ? `${dateText(new Date(v).toISOString(), lang, { weekday: "short", timeZone: tz })} ` : ""}${hour(v)}`}
          y={(v) => `${fixed(v, v % 1 ? 1 : 0, lang)} °C`}
          ticks={pts.filter((_, i) => i % 12 === 0).map(([a]) => a)}
          height={170}
        />
      )}
    </>
  );
}
