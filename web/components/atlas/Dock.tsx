"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { getEngine } from "@/lib/globe/engine";
import { ago, dateText, int, join, num, power } from "@/lib/format";
import { km } from "@/lib/geo";
import { useLang, useT } from "@/lib/i18n";
import { LENS, rampAt } from "@/lib/lenses";
import { useLive } from "@/lib/live";
import type { CloudReply, GridsReply, HazardsReply, HeatMeta } from "@/lib/liveTypes";
import { useApp } from "@/lib/store";
import type { Frontier } from "@/lib/types";
import { Pause, Play } from "../icons";
import { Src } from "../ui";
import css from "./dock.module.css";

/** Satu strip di bawah peta. Isinya mengikuti lensa: garis waktu, jaringan listrik langsung, kejadian terkini. */
export function Dock() {
  const lens = useApp((s) => s.lens);
  return (
    <section className={css.dock} key={lens}>
      {lens === "power" && <Buildout />}
      {lens === "water" && <WaterYears />}
      {lens === "carbon" && <Grids />}
      {lens === "heat" && <HeatNow />}
      {lens === "hazard" && <Hazards />}
      {lens === "network" && <Cloud />}
    </section>
  );
}

const DAY = 86400000;
const T0 = Date.UTC(2023, 0, 1);
const T1 = Date.UTC(2030, 5, 30);
const month = (i: number) => Date.UTC(2023, i, 1);
const MONTHS = 90;

function Buildout() {
  const t = useT();
  const lang = useLang();
  const atlas = useApp((s) => s.atlas);
  const [data, setData] = useState<Frontier[] | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);

  useEffect(() => {
    let on = true;
    fetch("/data/frontier.json")
      .then((r) => r.json())
      .then((d: Frontier[]) => on && setData(d))
      .catch(() => {});
    return () => {
      on = false;
      getEngine().whenReady().then(() => getEngine().setFrontier(null));
    };
  }, []);

  const lines = useMemo(() => (data ?? []).map((f) => ({ id: f.id, pts: f.line.map(([d, mw]) => [Date.parse(d), mw ?? 0] as const) })), [data]);
  const valueAt = (pts: (readonly [number, number])[], time: number) => {
    let v = 0;
    for (const [d, mw] of pts) if (d <= time) v = mw;
    return v;
  };
  const curve = useMemo(() => Array.from({ length: MONTHS + 1 }, (_, i) => lines.reduce((a, l) => a + valueAt(l.pts, month(i)), 0)), [lines]);
  const [now] = useState(() => Date.now());
  const time = at ?? now;
  const total = lines.reduce((a, l) => a + valueAt(l.pts, time), 0);
  const live = lines.filter((l) => valueAt(l.pts, time) > 0).length;

  useEffect(() => {
    if (!atlas || !lines.length) return;
    if (at === null) return void getEngine().setFrontier(null);
    const m = new Map<number, number>();
    for (const l of lines) {
      const s = atlas.byId.get(l.id);
      const v = valueAt(l.pts, at);
      if (s && v > 0) m.set(s.i, v);
    }
    getEngine().setFrontier(m);
  }, [at, atlas, lines]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let cur = at ?? T0;
    if (cur >= T1 - 40 * DAY) cur = T0;
    let shown = 0;
    const step = (n: number) => {
      cur += ((n - last) / 1000) * 215 * DAY;
      last = n;
      if (cur >= T1) {
        setAt(T1);
        setPlaying(false);
        return;
      }
      // Dua belas gambar per detik cukup halus dan ringan untuk ribuan tiang.
      if (n - shown > 84) {
        shown = n;
        setAt(cur);
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // `at` sengaja tidak ikut: animasi memegang waktunya sendiri.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const W = 600, H = 54;
  const max = curve[MONTHS] || 1;
  const x = (ms: number) => ((ms - T0) / (T1 - T0)) * W;
  const path = curve.map((v, i) => `${i ? "L" : "M"}${x(month(i)).toFixed(1)},${(H - (v / max) * (H - 4)).toFixed(1)}`).join("");

  return (
    <div className={css.buildout}>
      <button type="button" className={css.play} onClick={() => setPlaying(!playing)} disabled={!data} aria-label={playing ? t("Pause", "Jeda") : t("Play the build-out", "Putar pembangunan")}>
        {playing ? <Pause /> : <Play />}
      </button>
      <div className={css.boText}>
        <strong>
          {data ? join(power(total, lang)) : "–"}
        </strong>
        <span>
          {t(`in ${live} AI campuses, `, `di ${live} kampus AI, `)}
          {at === null ? t("today", "hari ini") : dateText(new Date(time).toISOString(), lang, { month: "short", year: "numeric" })}
          {time > now && t(" (planned)", " (rencana)")}
        </span>
      </div>
      <div className={css.track}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <clipPath id="past">
              <rect x="0" y="0" width={x(time)} height={H} />
            </clipPath>
          </defs>
          <path d={`${path}L${W},${H}L0,${H}Z`} className={css.areaSoft} />
          <path d={`${path}L${W},${H}L0,${H}Z`} className={css.area} clipPath="url(#past)" />
          <line x1={x(now)} x2={x(now)} y1="0" y2={H} className={css.today} vectorEffect="non-scaling-stroke" />
        </svg>
        <input
          type="range"
          min={T0}
          max={T1}
          step={DAY * 7}
          value={time}
          aria-label={t("Date", "Tanggal")}
          aria-valuetext={`${dateText(new Date(time).toISOString(), lang, { month: "long", year: "numeric" })}, ${join(power(total, lang))}`}
          onChange={(e) => {
            setPlaying(false);
            setAt(Number(e.target.value));
          }}
        />
        <div className={css.years} aria-hidden="true">
          {[2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030].map((y) => (
            <span key={y} style={{ left: `${(x(Date.UTC(y, 0, 1)) / W) * 100}%` }}>
              {y}
            </span>
          ))}
        </div>
      </div>
      {at !== null && (
        <button
          type="button"
          className={css.back}
          onClick={() => {
            setPlaying(false);
            setAt(null);
          }}
        >
          {t("Back to today", "Kembali ke hari ini")}
        </button>
      )}
    </div>
  );
}

function WaterYears() {
  const t = useT();
  const lang = useLang();
  const visible = useApp((s) => s.visible);
  const n = visible.length || 1;
  const today = visible.filter((s) => (s.water ?? 0) >= 60).length;
  const later = visible.filter((s) => (s.ws50 ?? 0) >= 60).length;
  const people = visible.filter((s) => (s.water ?? 0) >= 80).length;
  return (
    <div className={css.facts}>
      <Fact v={`${Math.round((today / n) * 100)}%`} s={t(`stand where water stress is already high (${int(today, lang)} sites)`, `berdiri di daerah yang tekanan airnya sudah tinggi (${int(today, lang)} lokasi)`)} />
      <Fact v={`${Math.round((people / n) * 100)}%`} s={t("stand where it is extreme", "berdiri di daerah yang tekanannya ekstrem")} />
      <Fact v={`${Math.round((later / n) * 100)}%`} s={t("will be in high stress by 2050", "akan berada di tekanan tinggi pada 2050")} />
    </div>
  );
}

const Fact = ({ v, s }: { v: string; s: string }) => (
  <p className={css.fact}>
    <strong>{v}</strong>
    <span>{s}</span>
  </p>
);

function Grids() {
  const t = useT();
  const lang = useLang();
  const { data, error } = useLive<GridsReply>("/api/live/grids", 300_000);
  const list = [...(data?.grids ?? [])].sort((a, b) => a.ci - b.ci);
  return (
    <div className={css.strip}>
      <p className={css.stripHead}>
        <Src kind="live" /> {t("Grids reporting right now", "Jaringan yang melapor sekarang")}
      </p>
      <div className={css.cards}>
        {error && <span className="muted">{t("The live grid feeds are not answering.", "Umpan jaringan listrik sedang tidak menjawab.")}</span>}
        {!data && !error && Array.from({ length: 6 }, (_, i) => <span key={i} className={css.ghost} />)}
        {list.map((g) => (
          <button key={g.id} type="button" className={css.card} onClick={() => getEngine().fly({ center: [g.lon, g.lat], zoom: 4.2 })} title={`${g.name}, ${ago(g.at, lang)}`}>
            <span className={css.swatch} style={{ background: `rgb(${rampAt(LENS.carbon.ramp, g.ci / 800).join(",")})` }} />
            <span>
              <strong>{num(g.ci, lang)}</strong> g
            </span>
            <span className={css.cardSub}>{t(g.place)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function HeatNow() {
  const t = useT();
  const lang = useLang();
  const field = useApp((s) => s.field.heat);
  const visible = useApp((s) => s.visible);
  const { data } = useLive<HeatMeta>(field === "live" || !field ? "/api/live/heat?meta=1" : null, 900_000);
  const free = visible.filter((s) => (s.wbx ?? 99) < 16).length;
  const hot = visible.filter((s) => (s.wbx ?? 0) >= 24).length;
  const n = visible.length || 1;
  return (
    <div className={css.facts}>
      <Fact v={`${Math.round((free / n) * 100)}%`} s={t("can lean on outside air even in the hottest month", "bisa mengandalkan udara luar bahkan di bulan terpanas")} />
      <Fact v={`${Math.round((hot / n) * 100)}%`} s={t("face tropical wet-bulb peaks of 24 °C or more", "menghadapi puncak bola basah tropis 24 °C atau lebih")} />
      {data && (
        <p className={css.fact}>
          <strong className={css.liveTag}>
            <Src kind="live" /> {new Date(data.valid).toLocaleTimeString(lang === "id" ? "id-ID" : "en-GB", { hour: "2-digit", minute: "2-digit" })}
          </strong>
          <span>{t("wet-bulb field from the NOAA forecast model", "peta bola basah dari model prakiraan NOAA")}</span>
        </p>
      )}
    </div>
  );
}

function Hazards() {
  const t = useT();
  const lang = useLang();
  const sites = useApp((s) => s.atlas?.sites);
  const { data, error } = useLive<HazardsReply>("/api/live/hazards", 180_000);
  const list = useMemo(() => {
    const near = (e: { lat: number; lon: number }) => (sites ?? []).filter((s) => Math.abs(s.lat - e.lat) < 3 && km(s.lat, s.lon, e.lat, e.lon) <= 200).length;
    return (data?.events ?? []).map((e) => ({ e, n: near(e) })).sort((a, b) => b.e.level - a.e.level || b.n - a.n || Date.parse(b.e.time) - Date.parse(a.e.time)).slice(0, 24);
  }, [data, sites]);
  return (
    <div className={css.strip}>
      <p className={css.stripHead}>
        <Src kind="live" /> {data ? t(`${data.events.length} events being tracked`, `${data.events.length} kejadian sedang dipantau`) : t("Events being tracked", "Kejadian yang dipantau")}
      </p>
      <div className={css.cards}>
        {error && <span className="muted">{t("The hazard feeds are not answering.", "Umpan bencana sedang tidak menjawab.")}</span>}
        {!data && !error && Array.from({ length: 5 }, (_, i) => <span key={i} className={css.ghost} />)}
        {list.map(({ e, n }) => (
          <button key={e.id} type="button" className={css.event} onClick={() => getEngine().fly({ center: [e.lon, e.lat], zoom: 5 })}>
            <strong>{e.title}</strong>
            <span className={css.cardSub}>
              {ago(e.time, lang)}
              {n > 0 && `, ${t(`${n} data centers within 200 km`, `${n} data center dalam 200 km`)}`}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Cloud() {
  const t = useT();
  const lang = useLang();
  const { data, error } = useLive<CloudReply>("/api/live/cloud", 180_000);
  return (
    <div className={css.strip}>
      <p className={css.stripHead}>
        <Src kind="live" /> {t("Cloud status, from each provider", "Status cloud, langsung dari tiap penyedia")}
      </p>
      <div className={css.cards}>
        {error && <span className="muted">{t("The status pages are not answering.", "Halaman statusnya sedang tidak menjawab.")}</span>}
        {!data && !error && Array.from({ length: 5 }, (_, i) => <span key={i} className={css.ghost} />)}
        {(data?.providers ?? []).map((p) => (
          <a key={p.id} className={css.event} href={p.url} target="_blank" rel="noreferrer">
            <strong>{p.name}</strong>
            <span className={css.state} data-state={p.state}>
              {p.state === "ok" ? t("No open incident", "Tidak ada gangguan") : p.state === "unknown" ? t("No answer", "Tidak menjawab") : `${p.incidents.length} ${t(p.incidents.length === 1 ? "open incident" : "open incidents", "gangguan terbuka")}`}
            </span>
            {p.incidents[0] && <span className={css.cardSub}>{`${p.incidents[0].region || p.incidents[0].title}, ${ago(p.incidents[0].since, lang)}`}</span>}
          </a>
        ))}
      </div>
    </div>
  );
}

