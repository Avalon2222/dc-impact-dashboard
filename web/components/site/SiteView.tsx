"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { carbon, dateText, energy, fixed, int, join, num, people, power, water, type Qty } from "@/lib/format";
import { coord, km, slugify } from "@/lib/geo";
import { getEngine } from "@/lib/globe/engine";
import { useLang, useT, type Text } from "@/lib/i18n";
import { BASIS, GRADE, RISK, SEG, STATUS, countryName, foldMix, inText } from "@/lib/labels";
import { useMounted } from "@/lib/live";
import { RISK_KEYS, riskWord } from "@/lib/model";
import { WORLD_CI, equivalents, reading, riskDetail } from "@/lib/reading";
import { REPO_URL } from "@/lib/site";
import { useApp } from "@/lib/store";
import { sunAltitude } from "@/lib/sun";
import type { Basis, Range, SiteDetail } from "@/lib/types";
import { Brief } from "../brief/Brief";
import { Lines } from "../charts/Lines";
import { MixBar } from "../charts/MixBar";
import { Plan } from "../charts/Plan";
import { Back, Columns, Out, Print, Share, Star, StarFull } from "../icons";
import { Src, SiteRow } from "../ui";
import { LiveNow } from "./LiveNow";
import { News } from "./News";
import { Rich } from "./Rich";
import css from "./site.module.css";

const Cutaway = dynamic(() => import("./Cutaway").then((m) => m.Cutaway), { ssr: false });

const MONTHS = { en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], id: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"] };
const host = (u: string) => {
  try {
    const m = u.match(/web\.archive\.org\/web\/\w+\/(.+)/);
    return new URL(m ? m[1] : u).host.replace(/^www\./, "");
  } catch {
    return u;
  }
};

export function SiteView({ d, tz }: { d: SiteDetail; tz: string }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const mounted = useMounted();
  const watch = useApp((s) => s.watch.includes(d.id));
  const compare = useApp((s) => s.compare);
  const atlas = useApp((s) => s.atlas);
  const { toggleWatch, toggleCompare, say } = useApp.getState();
  const light = useApp((s) => (s.theme === "auto" ? s.sunlit : s.theme));
  const [view, setView] = useState<"satellite" | "core">("satellite");

  // Terbang ke lokasi, lalu berputar pelan mengelilinginya.
  useEffect(() => {
    const e = getEngine();
    let gone = false, timer: ReturnType<typeof setTimeout>;
    void e.whenReady().then(() => {
      if (gone) return;
      const W = window.innerWidth, wide = W >= 1020;
      const padding = wide ? { left: 0, right: Math.min(640, Math.max(520, W * 0.44)), top: 0, bottom: 0 } : { left: 0, right: 0, top: 0, bottom: Math.round(window.innerHeight * 0.48) };
      const size = Math.sqrt(Math.max(d.area, d.approx ? 90000 : 9000));
      const zoom = d.approx ? 12.6 : Math.max(14, Math.min(16.6, 16.8 - Math.log2(size / 110))) - (wide ? 0 : 0.7);
      e.focus(d);
      void e.fly({ center: [d.lon, d.lat], zoom, pitch: 52, bearing: -18, padding, speed: 1.6 });
      const settle = () => {
        if (gone) return;
        if (e.map.isMoving()) timer = setTimeout(settle, 400);
        else e.orbit(1.4);
      };
      timer = setTimeout(settle, 1200);
      e.handle({ open: (id) => router.push(`/site/${id}`) });
    });
    return () => {
      gone = true;
      clearTimeout(timer);
      e.rotate(0);
      e.focus(null);
    };
  }, [d, router]);

  // Selama halaman ini terbuka, siang dan malamnya mengikuti matahari di lokasi.
  useEffect(() => {
    const sync = () => useApp.setState({ sunlit: sunAltitude(new Date(), d.lat, d.lon) > -0.8 ? "day" : "night" });
    sync();
    const id = setInterval(sync, 60_000);
    return () => {
      clearInterval(id);
      const h = new Date().getHours();
      useApp.setState({ sunlit: h >= 6 && h < 18 ? "day" : "night" });
    };
  }, [d.lat, d.lon]);

  const share = async () => {
    const url = window.location.href.split("#")[0];
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) return void navigator.share({ title: d.name, url }).catch(() => {});
    try {
      await navigator.clipboard.writeText(url);
      say(t("Link copied", "Tautan disalin"));
    } catch {
      say(url);
    }
  };
  const inCompare = compare.includes(d.id);
  const f = d.foot;
  const eq = equivalents(d, lang);

  const country = countryName(d.iso2, d.country, lang);
  const gridArea = d.grid?.scope === "state" ? (d.grid.area ?? country) : country;

  const nav: [string, Text][] = [
    ["now", { en: "Live", id: "Langsung" }],
    ["risk", { en: "Risk", id: "Risiko" }],
    ["climate", { en: "Water and heat", id: "Air dan panas" }],
    ["power", { en: "Power", id: "Listrik" }],
    ["around", { en: "Around it", id: "Sekitarnya" }],
    ["evidence", { en: "Evidence", id: "Bukti" }],
  ];

  return (
    <div className={css.page}>
      <div className={css.stageTools}>
        <Link href="/atlas" prefetch={false} className={css.back}>
          <Back size={17} />
          Atlas
        </Link>
        <div className={`seg ${css.toggle}`} role="group" aria-label={t("View", "Tampilan")}>
          <button type="button" aria-pressed={view === "satellite"} onClick={() => setView("satellite")}>
            {t("Satellite", "Satelit")}
          </button>
          <button type="button" aria-pressed={view === "core"} onClick={() => setView("core")}>
            {t("3D model", "Model 3D")}
          </button>
        </div>
      </div>
      {view === "core" && (
        <div className={css.core}>
          <Cutaway d={d} light={light} />
        </div>
      )}

      <article className={css.panel}>
        <header className={css.top}>
          <p className={css.where}>
            <Link href={`/country/${d.iso2.toLowerCase()}`} prefetch={false}>
              {country}
            </Link>
            {[d.admin, d.city && d.city !== d.admin ? d.city : ""].filter(Boolean).map((x) => (
              <span key={x}>{x}</span>
            ))}
          </p>
          <h1>{d.name}</h1>
          <p className={css.facts}>
            <span className={css.status} data-s={d.status}>
              {t(STATUS[d.status])}
            </span>
            {d.op && (
              <Link href={`/operator/${slugify(d.op)}`} prefetch={false} className="link">
                {d.op}
              </Link>
            )}
            <span>{t(SEG[d.seg])}</span>
            <span suppressHydrationWarning>{mounted && <LocalTime tz={tz} lat={d.lat} lon={d.lon} />}</span>
          </p>
          <div className={css.actions}>
            <button type="button" className="btn" data-small="" aria-pressed={watch} onClick={() => toggleWatch(d.id)}>
              {watch ? <StarFull size={17} /> : <Star size={17} />}
              {watch ? t("Watching", "Dipantau") : t("Watch", "Pantau")}
            </button>
            <button type="button" className="btn" data-small="" aria-pressed={inCompare} onClick={() => toggleCompare(d.id)}>
              <Columns size={17} />
              {inCompare ? t("In comparison", "Dibandingkan") : t("Compare", "Bandingkan")}
            </button>
            {inCompare && compare.length > 1 && (
              <Link className="btn" data-small="" data-solid="" href={`/compare?ids=${compare.join("~")}`} prefetch={false}>
                {t(`See all ${compare.length}`, `Lihat ${compare.length} lokasi`)}
              </Link>
            )}
            <span className={css.mini}>
              <button type="button" className="icon-btn" onClick={share} aria-label={t("Share", "Bagikan")} title={t("Share", "Bagikan")}>
                <Share size={19} />
              </button>
              <button type="button" className="icon-btn" onClick={() => window.print()} aria-label={t("Print a brief", "Cetak ringkasan")} title={t("Print a brief", "Cetak ringkasan")}>
                <Print size={19} />
              </button>
            </span>
          </div>
        </header>

        <p className={css.lead}>{reading(d, lang).join(" ")}</p>
        {d.note && <p className={css.note}>{d.note}</p>}
        <button type="button" className={css.askLine} onClick={() => useApp.setState({ ask: { open: true, mode: "chat", about: d.id } })}>
          {t("Ask a question about this place", "Tanya sesuatu tentang tempat ini")}
        </button>

        <Brief q={`site=${encodeURIComponent(d.id)}`} />

        <section className={css.figures} aria-label={t("Key figures", "Angka utama")}>
          <Big label={{ en: "Computing power", id: "Daya komputasi" }} q={d.mw ? power(d.mw.v, lang) : d.plan ? power(d.plan.v, lang) : null} basis={d.mw?.basis ?? d.plan?.basis ?? null}
            range={d.mw?.lo && d.mw.hi ? `${join(power(d.mw.lo, lang))} ${t("to", "sampai")} ${join(power(d.mw.hi, lang))}` : null}
            sub={d.mw ? (d.plan && d.plan.v > d.mw.v * 1.02 ? t(`${join(power(d.plan.v, lang))} planned${d.plan.date ? ` by ${d.plan.date.slice(0, 4)}` : ""}`, `Rencananya ${join(power(d.plan.v, lang))}${d.plan.date ? ` pada ${d.plan.date.slice(0, 4)}` : ""}`) : d.mw.date ? t(`As of ${dateText(d.mw.date, lang)}`, `Per ${dateText(d.mw.date, lang)}`) : null) : d.plan ? t(`Planned${d.plan.date ? ` by ${d.plan.date.slice(0, 4)}` : ""}`, `Rencana${d.plan.date ? ` ${d.plan.date.slice(0, 4)}` : ""}`) : null} />
          <Big label={{ en: "Electricity a year", id: "Listrik setahun" }} q={f ? energy(f.gwh[1], lang) : null} basis={f ? (f.gwhBasis === "reported" ? "reported" : "model") : null} range={f ? span(f.gwh, (v) => energy(v, lang), t) : null} sub={f?.gwhYear ? t(`Metered in ${f.gwhYear}`, `Terukur pada ${f.gwhYear}`) : eq.gwh} />
          <Big label={{ en: "Water a year", id: "Air setahun" }} q={f?.m3 ? water(f.m3[1], lang) : null} basis={f?.m3 ? (f.m3Basis === "reported" ? "reported" : "model") : null} range={f?.m3 ? span(f.m3, (v) => water(v, lang), t) : null} sub={f?.m3Year ? t(`Metered in ${f.m3Year}`, `Terukur pada ${f.m3Year}`) : eq.m3} />
          <Big label={{ en: "Emissions a year", id: "Emisi setahun" }} q={f?.kt ? carbon(f.kt[1], lang) : null} basis={f?.kt ? "model" : null} range={f?.kt ? span(f.kt, (v) => carbon(v, lang), t) : null} sub={eq.kt} />
        </section>

        <nav className={css.tabs} aria-label={t("On this page", "Di halaman ini")}>
          {nav.map(([id, name]) => (
            <a key={id} href={`#${id}`}>
              {t(name)}
            </a>
          ))}
        </nav>

        <Section id="now" title={{ en: "Right now", id: "Saat ini" }}>
          {mounted && <LiveNow d={d} tz={tz} />}
        </Section>

        <Section id="risk" title={{ en: "What threatens it", id: "Yang mengancamnya" }} aside={d.risk.total !== null ? `${d.risk.total} / 100` : undefined}>
          <ul className={css.risks}>
            {RISK_KEYS.map((k) => {
              const v = d.risk[k];
              return (
                <li key={k}>
                  <span className={css.riskName}>{t(RISK[k].name)}</span>
                  <span className={css.riskBar} aria-hidden="true">
                    <span style={{ width: `${v ?? 0}%` }} />
                  </span>
                  <strong>{t(riskWord(v))}</strong>
                  <p>{riskDetail(k, d, lang)}</p>
                </li>
              );
            })}
          </ul>
          <p className={css.fine}>{t("Scores run from 0 to 100 and are comparable between sites. They describe the location, not the building's defenses.", "Skornya 0 sampai 100 dan bisa dibandingkan antar lokasi. Yang dinilai adalah tempatnya, bukan perlindungan gedungnya.")}</p>
        </Section>

        <Section id="climate" title={{ en: "Water and heat", id: "Air dan panas" }}>
          <WaterFuture d={d} />
          {d.env.wb && d.env.tb && (
            <Lines
              title={{ en: "A normal year here", id: "Tahun yang biasa di sini" }}
              xName={{ en: "Month", id: "Bulan" }}
              series={[
                { id: "tb", name: { en: "Air temperature", id: "Suhu udara" }, color: "var(--series-2)", pts: d.env.tb.flatMap((v, i) => (v === null ? [] : [[i, v] as const])) },
                { id: "wbm", name: { en: "Wet bulb, what cooling towers feel", id: "Bola basah, yang dirasakan menara pendingin" }, color: "var(--series-1)", pts: d.env.wb.flatMap((v, i) => (v === null ? [] : [[i, v] as const])) },
              ]}
              x={(v) => MONTHS[lang][v]}
              y={(v) => `${fixed(v, v % 1 ? 1 : 0, lang)} °C`}
              ticks={[0, 2, 4, 6, 8, 10]}
            />
          )}
          {f && (
            <p className={css.para}>
              {t(
                `In this climate a site like this needs about ${fixed(f.wue[1], 2, lang)} litres of water for every kWh of computing, and spends ${fixed((f.pue[1] - 1) * 100, 0, lang)}% extra electricity on cooling and overhead.`,
                `Di iklim ini, lokasi seperti ini butuh sekitar ${fixed(f.wue[1], 2, lang)} liter air untuk setiap kWh komputasi, dan menambah ${fixed((f.pue[1] - 1) * 100, 0, lang)}% listrik untuk pendinginan dan kebutuhan lain.`,
              )}{" "}
              <span className="muted">
                WUE {fixed(f.wue[0], 2, lang)}–{fixed(f.wue[2], 2, lang)}, PUE {fixed(f.pue[0], 2, lang)}–{fixed(f.pue[2], 2, lang)}.
              </span>
            </p>
          )}
        </Section>

        <Section id="power" title={{ en: "Where the electricity comes from", id: "Dari mana listriknya" }}>
          {d.grid ? (
            <>
              <p className={css.para}>{t(`Average mix in ${d.grid.scope === "state" ? gridArea : inText(d.iso2, d.country)}, ${d.grid.y}.`, `Susunan rata-rata di ${gridArea}, ${d.grid.y}.`)}</p>
              <MixBar mix={foldMix(d.grid.mix)} />
              {d.grid.hist.length > 4 && (
                <Lines
                  title={{ en: "Grams of CO₂ per kWh, year by year", id: "Gram CO₂ per kWh, tahun ke tahun" }}
                  xName={{ en: "Year", id: "Tahun" }}
                  series={[{ id: "ci", name: { en: "g CO₂ per kWh", id: "g CO₂ per kWh" }, color: "var(--series-1)", pts: d.grid.hist }]}
                  x={(v) => String(v)}
                  y={(v) => `${num(v, lang)} g`}
                  ticks={d.grid.hist.map((h) => h[0]).filter((y) => y % 5 === 0)}
                  line={{ at: WORLD_CI, label: { en: "World average", id: "Rata-rata dunia" } }}
                  height={170}
                  zero
                  area
                />
              )}
            </>
          ) : (
            <p className={css.para}>{t("No yearly electricity statistics are available for this grid.", "Statistik listrik tahunan untuk jaringan ini belum tersedia.")}</p>
          )}
          {d.plants.length > 0 && (
            <Table
              head={[t("Large power plants nearby", "Pembangkit besar terdekat"), t("Fuel", "Bahan bakar"), t("Capacity", "Kapasitas"), t("Distance", "Jarak")]}
              rows={d.plants.map((p) => [p.name, t(FUEL_ID[p.fuel] ? { en: p.fuel, id: FUEL_ID[p.fuel] } : p.fuel), join(power(p.mw, lang)), `${int(p.km, lang)} km`])}
            />
          )}
        </Section>

        {mounted && d.epoch && d.epoch.garis.length > 1 && <Growth d={d} />}

        <Section id="around" title={{ en: "Around it", id: "Sekitarnya" }}>
          <dl className={css.around}>
            {([["p10", 10], ["p25", 25], ["p50", 50]] as const).map(([k, r]) => (
              <div key={k}>
                <dt>{t(`People within ${r} km`, `Warga dalam ${r} km`)}</dt>
                <dd>{d.env[k] === null ? "–" : people(d.env[k] ?? 0, lang)}</dd>
              </div>
            ))}
            {d.landing && (
              <div>
                <dt>{t("Nearest submarine cable", "Kabel laut terdekat")}</dt>
                <dd>
                  {int(d.landing.km, lang)} km<small>{d.landing.name}</small>
                </dd>
              </div>
            )}
            {d.metro && (
              <div>
                <dt>{t("Nearest large city", "Kota besar terdekat")}</dt>
                <dd>
                  {int(d.metro.km, lang)} km<small>{d.metro.name}</small>
                </dd>
              </div>
            )}
          </dl>
          {d.buildings.length > 0 && (
            <>
              <h3 className={css.sub}>
                {t(`${d.buildings.length === 1 ? "One building" : `${d.buildings.length} buildings`}, ${int(d.area, lang)} m² of floor plan`, `${d.buildings.length} bangunan, luas tapak ${int(d.area, lang)} m²`)}
              </h3>
              <Plan buildings={d.buildings} />
            </>
          )}
          {atlas && <Neighbours d={d} />}
        </Section>

        {d.reports.length > 0 && <Reports d={d} />}

        <Section id="news" title={{ en: "In the news", id: "Kabar terbaru" }}>
          {mounted && <News q={`site=${encodeURIComponent(d.id)}`} name={d.name} />}
        </Section>

        <Evidence d={d} />
      </article>
    </div>
  );
}

const FUEL_ID: Record<string, string> = { Coal: "Batu bara", Gas: "Gas", Oil: "Minyak", Nuclear: "Nuklir", Hydro: "Air", Wind: "Angin", Solar: "Surya", Biomass: "Biomassa", Geothermal: "Panas bumi", Waste: "Sampah", Storage: "Baterai" };

function span(r: Range, f: (v: number) => Qty, t: ReturnType<typeof useT>): string | null {
  if (r[2] - r[0] < r[1] * 0.02) return null;
  const a = f(r[0]), b = f(r[2]);
  return a.unit === b.unit ? `${a.value} ${t("to", "sampai")} ${join(b)}` : `${join(a)} ${t("to", "sampai")} ${join(b)}`;
}

export function Big({ label, q, basis, range, sub }: { label: Text; q: Qty | null; basis: Basis | null; range: string | null; sub: ReactNode }) {
  const t = useT();
  const b = basis ? BASIS[basis] : null;
  return (
    <div className={css.big}>
      <span className={css.bigLabel}>{t(label)}</span>
      {q ? (
        <strong>
          {q.value}
          <small>{q.unit}</small>
        </strong>
      ) : (
        <strong data-none="">{t("Not known", "Belum diketahui")}</strong>
      )}
      {b && (
        <span className={css.bigSrc} title={t(b.note)}>
          <Src kind={b.kind} title={t(b.note)} />
          {t(b.name)}
          {range && <span>{range}</span>}
        </span>
      )}
      {sub && <span className={css.bigSub}>{sub}</span>}
    </div>
  );
}

export function Section({ id, title, aside, children }: { id: string; title: Text; aside?: string; children: ReactNode }) {
  const t = useT();
  return (
    <section id={id} className={css.section}>
      <h2>
        {t(title)}
        {aside && <span>{aside}</span>}
      </h2>
      {children}
    </section>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className={css.tableBox}>
      <table className={css.tbl}>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Jam setempat dan keadaan mataharinya. */
function LocalTime({ tz, lat, lon }: { tz: string; lat: number; lon: number }) {
  const t = useT();
  const lang = useLang();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  const up = (ms: number) => sunAltitude(new Date(ms), lat, lon) > -0.8;
  const day = up(now);
  let turn: number | null = null;
  for (let m = 5; m <= 1440 && turn === null; m += 5) if (up(now + m * 60e3) !== day) turn = m;
  const clock = new Date(now).toLocaleTimeString(lang === "id" ? "id-ID" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz });
  const left = turn === null ? null : turn >= 60 ? t(`${Math.round(turn / 60)} h`, `${Math.round(turn / 60)} jam`) : t(`${turn} min`, `${turn} menit`);
  return (
    <>
      {t(`${clock} there`, `Pukul ${clock} di sana`)}
      {left && (day ? t(`, sunset in ${left}`, `, matahari terbenam ${left} lagi`) : t(`, sunrise in ${left}`, `, matahari terbit ${left} lagi`))}
    </>
  );
}

function WaterFuture({ d }: { d: SiteDetail }) {
  const t = useT();
  const e = d.env;
  const steps = ([[{ en: "Today", id: "Sekarang" }, e.ws], ["2030", e.ws30], ["2050", e.ws50]] as [Text, number | null | undefined][]).filter((x): x is [Text, number] => typeof x[1] === "number");
  if (steps.length < 2) return null;
  const a = steps[0][1], b = steps[steps.length - 1][1];
  return (
    <div className={css.future}>
      <h3 className={css.sub}>
        {b - a > 0.3 ? t("Water gets tighter by 2050", "Air makin ketat menjelang 2050") : b - a < -0.3 ? t("Water pressure eases by 2050", "Tekanan air mereda menjelang 2050") : t("Water pressure stays about the same to 2050", "Tekanan air kurang lebih tetap sampai 2050")}
      </h3>
      <div className={css.steps}>
        {steps.map(([name, v]) => (
          <div key={t(name)}>
            <span className={css.stepBar}>
              <span style={{ height: `${Math.max(3, (v / 5) * 100)}%` }} />
            </span>
            <strong>{t(riskWord(Math.round(v * 20)))}</strong>
            <span className="muted">{t(name)}</span>
          </div>
        ))}
      </div>
      <p className={css.fine}>{t("Water stress in the surrounding river basin, WRI Aqueduct 4.0, business-as-usual scenario.", "Tekanan air di daerah aliran sungai sekitarnya, WRI Aqueduct 4.0, skenario tanpa perubahan.")}</p>
    </div>
  );
}

function Growth({ d }: { d: SiteDetail }) {
  const t = useT();
  const lang = useLang();
  const e = d.epoch!;
  const [now] = useState(() => Date.now());
  const pts = e.garis.filter((g) => g.it !== null).map((g) => [Date.parse(g.t), g.it as number] as const);
  const last = pts[pts.length - 1][0] < now ? [...pts, [now, pts[pts.length - 1][1]] as const] : pts;
  const y0 = new Date(last[0][0]).getUTCFullYear(), y1 = new Date(last[last.length - 1][0]).getUTCFullYear();
  const years = Array.from({ length: y1 - y0 }, (_, i) => Date.UTC(y0 + 1 + i, 0, 1)).filter((v) => v < last[last.length - 1][0]);
  const every = Math.ceil(years.length / 6) || 1;
  return (
    <Section id="growth" title={{ en: "How fast it is growing", id: "Seberapa cepat ia tumbuh" }}>
      <Lines
        title={{ en: "Computing power on site", id: "Daya komputasi di lokasi" }}
        xName={{ en: "Date", id: "Tanggal" }}
        series={[{ id: "grow", name: { en: "Computing power", id: "Daya komputasi" }, color: "var(--series-1)", pts: last }]}
        x={(v) => (new Date(v).getUTCMonth() === 0 && new Date(v).getUTCDate() === 1 ? String(new Date(v).getUTCFullYear()) : dateText(new Date(v).toISOString(), lang, { month: "short", year: "numeric" }))}
        y={(v) => (v === 0 ? "0" : join(power(v, lang)))}
        ticks={years.filter((_, i) => i % every === 0)}
        now={{ at: now, label: { en: "Today", id: "Hari ini" } }}
        height={210}
        zero
        step
        area
      />
      <dl className={css.around}>
        {e.pemakai.length > 0 && (
          <div>
            <dt>{t("Who computes here", "Yang memakai")}</dt>
            <dd data-text="">{e.pemakai.join(", ")}</dd>
          </div>
        )}
        {e.h100 ? (
          <div>
            <dt>{t("Compute, in H100 chips", "Komputasi, setara cip H100")}</dt>
            <dd>{people(e.h100, lang)}</dd>
          </div>
        ) : null}
        {e.usd ? (
          <div>
            <dt>{t("Money spent so far", "Biaya sampai sekarang")}</dt>
            <dd>
              {t(`US$${num(e.usd, lang)} billion`, `US$${num(e.usd, lang)} miliar`)}
            </dd>
          </div>
        ) : null}
      </dl>
      <details className={css.log}>
        <summary>{t("Construction log", "Catatan pembangunan")}</summary>
        <ol>
          {e.garis.map((g) => (
            <li key={g.t}>
              <span>
                {dateText(g.t, lang)}
                {g.it !== null && <strong>{g.it === 0 ? "" : join(power(g.it, lang))}</strong>}
              </span>
              {g.catatan && (
                <p>
                  <Rich>{g.catatan}</Rich>
                </p>
              )}
            </li>
          ))}
        </ol>
      </details>
      <p className={css.fine}>
        <Src kind="estimated" />{" "}
        {t("Tracked from satellite images and permits by ", "Dipantau dari citra satelit dan izin oleh ")}
        <a className="link" href="https://epoch.ai/data/data-centers" target="_blank" rel="noreferrer">
          Epoch AI
        </a>
        , CC BY.
      </p>
    </Section>
  );
}

function Neighbours({ d }: { d: SiteDetail }) {
  const t = useT();
  const lang = useLang();
  const atlas = useApp((s) => s.atlas)!;
  const list = useMemo(
    () =>
      atlas.sites
        .filter((s) => s.id !== d.id && Math.abs(s.lat - d.lat) < 6)
        .map((s) => ({ s, km: km(d.lat, d.lon, s.lat, s.lon) }))
        .sort((a, b) => a.km - b.km)
        .slice(0, 5),
    [atlas, d],
  );
  if (!list.length) return null;
  return (
    <>
      <h3 className={css.sub}>{t("Nearest data centers", "Data center terdekat")}</h3>
      <div>
        {list.map(({ s, km: x }) => (
          <SiteRow key={s.id} site={s} lens="power" right={<span className={css.dist}>{x < 10 ? fixed(x, 1, lang) : int(x, lang)} km</span>} />
        ))}
      </div>
    </>
  );
}

function Reports({ d }: { d: SiteDetail }) {
  const t = useT();
  const lang = useLang();
  const by = [...new Set(d.reports.map((r) => r.label))];
  const cols = ([["mwh", "Electricity", "Listrik"], ["draw", "Water taken", "Air diambil"], ["used", "Water used up", "Air habis"], ["pue", "PUE", "PUE"], ["wue", "WUE", "WUE"]] as const).filter(([k]) => d.reports.some((r) => r[k] !== null));
  const show = (k: string, v: number | null) => (v === null ? "–" : k === "mwh" ? join(energy(v / 1000, lang)) : k === "draw" || k === "used" ? join(water(v, lang)) : fixed(v, 2, lang));
  const note = d.reports.find((r) => r.note)?.note;
  return (
    <Section id="reports" title={{ en: "What the operator reports", id: "Yang dilaporkan operatornya" }}>
      {by.map((label) => {
        const rows = d.reports.filter((r) => r.label === label).sort((a, b) => b.y - a.y);
        return (
          <div key={label}>
            <p className={css.para}>
              {label}{" "}
              <a className="link" href={rows[0].url} target="_blank" rel="noreferrer">
                {host(rows[0].url)}
              </a>
            </p>
            <Table head={[t("Year", "Tahun"), ...cols.map((c) => t(c[1], c[2]))]} rows={rows.map((r) => [r.y, ...cols.map(([k]) => show(k, r[k]))])} />
          </div>
        );
      })}
      <p className={css.fine}>
        {d.reports.every((r) => r.scope === "site")
          ? t("These figures are for this campus.", "Angka ini khusus untuk kampus ini.")
          : t("Published for the operator's whole region, not for this campus alone.", "Diumumkan untuk seluruh wilayah operator, bukan khusus kampus ini.")}{" "}
        {note}
      </p>
    </Section>
  );
}

function Evidence({ d }: { d: SiteDetail }) {
  const t = useT();
  const lang = useLang();
  const links = [
    ...(d.site ? [{ url: d.site, name: t("Operator's page", "Halaman operator"), date: null as string | null }] : []),
    ...(d.mw?.url ? [{ url: d.mw.url, name: t("Capacity", "Kapasitas"), date: d.mw.date ?? null }] : []),
    ...d.evidence.map((e) => ({ url: e.url, name: t("Document", "Dokumen"), date: e.tanggal })),
    ...(d.epoch?.tautan ?? []).map((x) => ({ url: x.url, name: x.judul.trim(), date: null as string | null })),
    ...d.osm.slice(0, 3).map((o) => ({ url: `https://www.openstreetmap.org/${{ n: "node", w: "way", r: "relation" }[o[0]] ?? "way"}/${o.slice(1)}`, name: "OpenStreetMap", date: null as string | null })),
  ].filter((x, i, a) => /^https?:/.test(x.url) && a.findIndex((y) => y.url === x.url) === i);
  const [all, setAll] = useState(false);
  const issue = `${REPO_URL}/issues/new?title=${encodeURIComponent(`Correction: ${d.name}`)}&body=${encodeURIComponent(`Site: ${d.id}\nWhat is wrong:\nSource:\n`)}`;
  return (
    <Section id="evidence" title={{ en: "How we know", id: "Dari mana datanya" }}>
      <p className={css.grade}>
        <strong>{d.grade}</strong>
        <span>
          {t(GRADE[d.grade].name)}. {t(GRADE[d.grade].note)}
          {d.approx && ` ${t("The pin shows the district, not the exact plot.", "Titiknya menunjukkan kawasannya, bukan kavling persisnya.")}`}
        </span>
      </p>
      <ul className={css.links}>
        {(all ? links : links.slice(0, 6)).map((l) => (
          <li key={l.url}>
            <a href={l.url} target="_blank" rel="noreferrer">
              <span>{l.name}</span>
              <span className="muted">
                {host(l.url)}
                {l.date && `, ${dateText(l.date, lang)}`}
              </span>
              <Out size={16} />
            </a>
          </li>
        ))}
      </ul>
      {!all && links.length > 6 && (
        <button type="button" className="btn" data-small="" onClick={() => setAll(true)}>
          {t(`Show all ${links.length}`, `Tampilkan semua ${links.length}`)}
        </button>
      )}
      <p className={css.fine}>
        {coord(d.lat, d.lon, 4)}.{" "}
        <Link href="/sources" prefetch={false} className="link">
          {t("How every number is made", "Cara setiap angka dihitung")}
        </Link>
        .{" "}
        <a className="link" href={issue} target="_blank" rel="noreferrer">
          {t("Something wrong? Send a correction", "Ada yang salah? Kirim koreksi")}
        </a>
        .
      </p>
    </Section>
  );
}
