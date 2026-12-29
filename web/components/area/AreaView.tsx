"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { runFilter, sortSites, type Filter, type SortKey } from "@/lib/filter";
import { energy, fixed, int, join, num, people, power, water } from "@/lib/format";
import { slugify } from "@/lib/geo";
import { getEngine } from "@/lib/globe/engine";
import { useLang, useT, type Text } from "@/lib/i18n";
import { RISK, SEG, STATUS, countryName, foldMix, inText } from "@/lib/labels";
import type { LensId } from "@/lib/lenses";
import { useLive } from "@/lib/live";
import type { GridsReply } from "@/lib/liveTypes";
import { RISK_KEYS, riskWord } from "@/lib/model";
import { KIND, coverage, officialLine, thin, twhOf } from "@/lib/official";
import { WORLD_CI } from "@/lib/reading";
import { useApp } from "@/lib/store";
import type { Country, Official, Operator, Report, Segment, Site } from "@/lib/types";
import { useShowOnGlobe } from "../ask/Cards";
import { Brief } from "../brief/Brief";
import { Lines } from "../charts/Lines";
import { MixBar } from "../charts/MixBar";
import { Back, Globe, Out } from "../icons";
import { Section, Table } from "../site/SiteView";
import site from "../site/site.module.css";
import { Empty, Loading, SiteRow, Src } from "../ui";
import css from "./area.module.css";

type Props = { kind: "country"; c: Country } | { kind: "operator"; o: Operator };

/** Halaman satu negara atau satu operator: bola dunia di kiri, isinya di kanan. */
export function AreaView(p: Props) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const atlas = useApp((s) => s.atlas);
  const show = useShowOnGlobe();
  const isC = p.kind === "country";
  const key = isC ? p.c.iso2 : p.o.name;
  const filter = useMemo((): Filter => (isC ? { iso2: [key] } : { ops: [key] }), [isC, key]);
  const list = useMemo(() => (atlas ? runFilter(atlas.sites, filter) : []), [atlas, filter]);

  useEffect(() => {
    const st = useApp.getState();
    st.setLens("power");
    st.setFilter(filter);
    return () => useApp.getState().setFilter({});
  }, [filter]);

  useEffect(() => {
    if (!list.length) return;
    const e = getEngine();
    let gone = false;
    void e.whenReady().then(() => {
      if (gone) return;
      const W = window.innerWidth;
      e.focus(null);
      e.map.setPadding(W >= 1020 ? { left: 0, right: Math.min(640, Math.max(520, W * 0.44)), top: 0, bottom: 0 } : { left: 0, right: 0, top: 0, bottom: Math.round(window.innerHeight * 0.48) });
      void e.fitSites(list, 9);
      e.handle({ open: (id) => router.push(`/site/${id}`) });
    });
    return () => {
      gone = true;
    };
  }, [list, router]);

  const x = isC ? p.c : p.o;
  const name = isC ? countryName(p.c.iso2, p.c.name, lang) : p.o.name;
  const inside = isC ? (lang === "id" ? name : inText(p.c.iso2, p.c.name)) : name;
  const operating = isC ? p.c.operating : p.o.n - p.o.construction - p.o.planned;
  const g = isC ? p.c.grid : null;
  const gwh = isC ? p.c.gwh : list.reduce((a, s) => a + (s.gwh ?? 0), 0);
  const m3 = list.reduce((a, s) => a + (s.m3 ?? 0), 0);
  const share = g?.twh ? (gwh / (g.twh * 1000)) * 100 : null;
  const coming = x.plan > 0 ? join(power(x.plan, lang)) : null;

  return (
    <div className={site.page}>
      <div className={site.stageTools}>
        <Link href="/atlas" prefetch={false} className={site.back}>
          <Back size={17} />
          Atlas
        </Link>
      </div>
      <article className={site.panel}>
        <header className={site.top}>
          <p className={site.where}>
            {isC ? (
              <span>{t("Country", "Negara")}</span>
            ) : (
              <>
                <span>{t("Operator", "Operator")}</span>
                <span>{t(SEG[p.o.seg])}</span>
              </>
            )}
          </p>
          <h1>{name}</h1>
          <div className={site.actions}>
            <button type="button" className="btn" data-solid="" onClick={() => show(filter)}>
              <Globe size={18} />
              {t("Open on the globe", "Buka di peta")}
            </button>
            <button type="button" className="btn" onClick={() => useApp.setState((s) => ({ ask: { ...s.ask, open: true, mode: "chat" } }))}>
              {t("Ask a question", "Tanya sesuatu")}
            </button>
          </div>
        </header>

        <p className={site.lead}>{isC ? countryText(p.c, name, inside, share, lang) : operatorText(p.o, m3, lang)}</p>

        <dl className={css.figures}>
          <Num label={t("Data centers", "Data center")} v={int(x.n, lang)} sub={[operating && t(`${int(operating)} operating`, `${int(operating, "id")} beroperasi`), x.construction && t(`${int(x.construction)} under construction`, `${int(x.construction, "id")} sedang dibangun`), x.planned && t(`${int(x.planned)} planned`, `${int(x.planned, "id")} direncanakan`)].filter(Boolean).join(", ")} />
          <Num label={t("Computing power today", "Daya komputasi hari ini")} v={x.mw ? join(power(x.mw, lang)) : "–"} est={x.mwKnown < x.mw} sub={x.mw ? (x.mwKnown > 0 ? t(`${join(power(x.mwKnown))} of it published or analyst sized`, `${join(power(x.mwKnown, "id"))} di antaranya diumumkan atau dihitung analis`) : t("Estimated from building size", "Diperkirakan dari luas bangunan")) : undefined} />
          <Num label={t("Electricity a year", "Listrik setahun")} v={gwh ? join(energy(gwh, lang)) : "–"} est sub={isC && thin(p.c) ? t(`Only ${Math.max(1, Math.round(coverage(p.c)! * 100))}% of the published figure, because maps miss many sites here`, `Baru ${Math.max(1, Math.round(coverage(p.c)! * 100))}% dari angka yang diumumkan, karena banyak lokasi belum terpetakan`) : share !== null && gwh ? t(`${fixed(share, share < 1 ? 2 : 1)}% of all the electricity ${inside} uses`, `${fixed(share, share < 1 ? 2 : 1, "id")}% dari seluruh pemakaian listrik ${name}`) : undefined} />
          <Num label={t("Water a year", "Air setahun")} v={m3 ? join(water(m3, lang)) : "–"} est sub={m3 ? t(`Basic needs of ${people(m3 / 36.5)} people`, `Kebutuhan dasar ${people(m3 / 36.5, "id")} orang`) : undefined} />
          <Num label={t("On the way", "Akan datang")} v={coming ?? "–"} sub={coming && x.mw ? (x.plan / x.mw < 0.5 ? t(`${num((x.plan / x.mw) * 100, "en", 2)}% of what runs today`, `${num((x.plan / x.mw) * 100, "id", 2)}% dari yang berjalan hari ini`) : t(`${num(x.plan / x.mw, "en", 2)} times what runs today`, `${num(x.plan / x.mw, "id", 2)} kali yang berjalan hari ini`)) : undefined} />
          <Num label={t("In high water stress", "Di daerah rawan air")} v={int(x.stressed, lang)} sub={isC && p.c.iso2 === "SG" ? t("The water map does not count the water Singapore imports", "Peta airnya tidak menghitung air yang diimpor Singapura") : x.n ? t(`${Math.round((x.stressed / x.n) * 100)}% of the sites`, `${Math.round((x.stressed / x.n) * 100)}% dari semua lokasi`) : undefined} />
        </dl>

        {isC && p.c.ref && <Published r={p.c.ref} low={thin(p.c)} />}

        <Brief q={isC ? `country=${p.c.iso2}` : `operator=${p.o.slug}`} />

        <Buildout list={list} />
        <SiteList list={list} ready={Boolean(atlas)} all={() => show(filter)} />
        <Risks list={list} />

        {isC && g && (
          <Section id="power" title={{ en: "The grid behind them", id: "Jaringan listrik di belakangnya" }} aside={`${int(g.ci, lang)} g/kWh`}>
            <LiveLine iso2={p.c.iso2} />
            <MixBar mix={foldMix(g.mix)} />
            <Lines title={{ en: "Carbon intensity, g CO₂e per kWh", id: "Intensitas karbon, g CO₂e per kWh" }} series={[{ id: "ci", name: { en: "Carbon intensity", id: "Intensitas karbon" }, color: "var(--series-1)", pts: g.hist }]} x={String} y={(v) => int(v, lang)} ticks={g.hist.length > 8 ? [g.hist[0][0], g.hist[Math.floor(g.hist.length / 2)][0], g.hist[g.hist.length - 1][0]] : [g.hist[0][0], g.hist[g.hist.length - 1][0]]} zero line={{ at: WORLD_CI, label: { en: "World average", id: "Rata-rata dunia" } }} xName={{ en: "Year", id: "Tahun" }} />
            <p className={site.fine}>
              <Src kind="reported" /> Ember, {g.y}
            </p>
          </Section>
        )}

        {isC ? (
          <Section id="who" title={{ en: "Who runs them", id: "Siapa yang menjalankan" }}>
            <Share rows={p.c.ops.map(([o, n]) => ({ name: o, n, href: `/operator/${slugify(o)}` }))} />
            <Segments seg={p.c.seg} />
          </Section>
        ) : (
          <Section id="where" title={{ en: "Where they are", id: "Di mana saja" }} aside={t(`${p.o.nCountries} ${p.o.nCountries === 1 ? "country" : "countries"}`, `${p.o.nCountries} negara`)}>
            <Share rows={p.o.countries.map(([iso, n]) => ({ name: countryName(iso, atlas?.countries.find((c) => c.iso2 === iso)?.name ?? iso, lang), n, href: `/country/${iso.toLowerCase()}` }))} />
          </Section>
        )}
        {!isC && p.o.reports.length > 0 && <Reports list={p.o.reports} name={p.o.name} />}
      </article>
    </div>
  );
}

/** Angka dari luar atlas, supaya pembaca bisa membandingkannya sendiri. */
function Published({ r, low }: { r: Official; low: boolean }) {
  const t = useT();
  const lang = useLang();
  return (
    <aside className={css.published}>
      <h2>
        <Src kind={r.kind === "metered" ? "reported" : "estimated"} title={t(KIND[r.kind])} />
        {t("What others have counted", "Hitungan pihak lain")}
      </h2>
      <strong>
        {twhOf(r, lang)} <small>{t(`of electricity, ${r.y}`, `listrik, ${r.y}`)}</small>
      </strong>
      <p>
        <a href={r.url} target="_blank" rel="noreferrer">
          {r.by}
        </a>
        . {t(KIND[r.kind])}
        {r.note ? `. ${t(r.note)}` : ""}.{low && ` ${t("Open maps miss many buildings here, so trust this figure over the atlas total.", "Banyak gedung di sini belum terpetakan, jadi pakailah angka ini, bukan total atlas.")}`}
      </p>
    </aside>
  );
}

function Num({ label, v, sub, est }: { label: string; v: string; sub?: string; est?: boolean }) {
  const [a, ...b] = v.split(" ");
  return (
    <div>
      <dt>
        {label}
        {est && v !== "–" && <Src kind="estimated" />}
      </dt>
      <dd>
        {a}
        {b.length > 0 && <small>{b.join(" ")}</small>}
      </dd>
      {sub && <dd className={css.numSub}>{sub}</dd>}
    </div>
  );
}

const SORTS: { key: SortKey; lens: LensId; name: Text }[] = [
  { key: "mw", lens: "power", name: { en: "Largest", id: "Terbesar" } },
  { key: "m3", lens: "power", name: { en: "Most water", id: "Paling boros air" } },
  { key: "water", lens: "water", name: { en: "Water stress", id: "Tekanan air" } },
  { key: "risk", lens: "hazard", name: { en: "Most at risk", id: "Paling berisiko" } },
];

function SiteList({ list, ready, all }: { list: Site[]; ready: boolean; all: () => void }) {
  const t = useT();
  const lang = useLang();
  const [by, setBy] = useState(0);
  const [more, setMore] = useState(false);
  const s = SORTS[by];
  const rows = useMemo(() => sortSites(list, s.key, "desc"), [list, s]);
  const today = (x: Site) => (x.status === "operating" ? (x.mw ?? 0) : 0);
  const top = Math.max(1, ...list.map(today)), wet = Math.max(1, ...list.map((x) => x.m3 ?? 0));
  // Yang sudah berjalan dulu. Rencana punya bagiannya sendiri di atas.
  const sorted = s.key === "mw" ? [...rows].sort((a, b) => today(b) - today(a) || (b.plan ?? 0) - (a.plan ?? 0)) : rows;
  return (
    <Section id="sites" title={{ en: "The sites", id: "Daftar lokasinya" }} aside={int(list.length, lang)}>
      {list.length > 3 && (
        <div className={css.sorts} role="group" aria-label={t("Order", "Urutan")}>
          {SORTS.map((x, i) => (
            <button key={x.key} type="button" className="btn" data-small="" aria-pressed={i === by} onClick={() => setBy(i)}>
              {t(x.name)}
            </button>
          ))}
        </div>
      )}
      {!ready && <Loading lines={6} />}
      <div>
        {sorted.slice(0, more ? 60 : 8).map((x) => (
          <SiteRow key={x.id} site={x} lens={s.lens} onHover={(id) => getEngine().focus(id ? x : null)} bar={s.key === "mw" ? today(x) / top : undefined} right={s.key === "m3" ? <span className={css.val}>{x.m3 ? join(water(x.m3, lang)) : "–"}<i><b style={{ width: `${((x.m3 ?? 0) / wet) * 100}%` }} /></i></span> : s.key === "mw" && x.status !== "operating" ? <span className={css.soon}>{x.plan ? join(power(x.plan, lang)) : "–"}<small>{t(STATUS[x.status])}</small></span> : undefined} />
        ))}
      </div>
      {list.length > 8 && (
        <button type="button" className="btn" onClick={() => (more && list.length > 60 ? all() : setMore(!more))}>
          {!more ? t(`Show ${list.length > 60 ? "60 of " : "all "}${int(list.length)}`, `Tampilkan ${list.length > 60 ? "60 dari " : "semua "}${int(list.length, "id")}`) : list.length > 60 ? t("See the rest on the globe", "Lihat sisanya di peta") : t("Show fewer", "Tampilkan lebih sedikit")}
        </button>
      )}
    </Section>
  );
}

/** Berapa lokasi yang terpapar tinggi untuk setiap risiko. */
function Risks({ list }: { list: Site[] }) {
  const t = useT();
  const lang = useLang();
  const rows = RISK_KEYS.map((k) => {
    const v = list.flatMap((s) => (s[k] === null ? [] : [s[k]!]));
    return { k, mean: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, high: v.filter((x) => x >= 60).length, n: v.length };
  });
  if (!rows.some((r) => r.n)) return null;
  return (
    <Section id="risk" title={{ en: "What they are exposed to", id: "Ancaman yang dihadapi" }}>
      <ul className={site.risks}>
        {rows.map((r) => (
          <li key={r.k}>
            <span className={site.riskName}>{t(RISK[r.k].name)}</span>
            <span className={site.riskBar} role="img" aria-label={r.mean === null ? "" : `${Math.round(r.mean)} / 100`}>
              <span style={{ width: `${r.mean ?? 0}%` }} />
            </span>
            <strong>{t(riskWord(r.mean))}</strong>
            <p>{r.high ? t(`${int(r.high)} of ${int(r.n)} sites score high. ${t(RISK[r.k].note)}.`, `${int(r.high, lang)} dari ${int(r.n, lang)} lokasi terpapar tinggi. ${t(RISK[r.k].note)}.`) : t("No site scores high.", "Tidak ada lokasi yang terpapar tinggi.")}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Share({ rows }: { rows: { name: string; n: number; href: string }[] }) {
  const lang = useLang();
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className={css.share}>
      {rows.map((r) => (
        <li key={r.name}>
          <Link href={r.href} prefetch={false}>
            {r.name}
          </Link>
          <i>
            <b style={{ width: `${(r.n / max) * 100}%` }} />
          </i>
          <span>{int(r.n, lang)}</span>
        </li>
      ))}
    </ul>
  );
}

function Segments({ seg }: { seg: number[] }) {
  const t = useT();
  const lang = useLang();
  const keys = Object.keys(SEG) as Segment[];
  return (
    <dl className={css.segs}>
      {keys.map((k, i) =>
        seg[i] ? (
          <div key={k}>
            <dt>{t(SEG[k])}</dt>
            <dd>{int(seg[i], lang)}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

/** Pembangunan yang sedang berjalan, terbesar dulu. */
function Buildout({ list }: { list: Site[] }) {
  const t = useT();
  const lang = useLang();
  const soon = useMemo(() => list.filter((s) => s.status !== "operating").sort((a, b) => (b.plan ?? 0) - (a.plan ?? 0)), [list]);
  if (soon.length < 2) return null;
  return (
    <Section id="next" title={{ en: "What is coming", id: "Yang akan datang" }} aside={int(soon.length, lang)}>
      <div>
        {soon.slice(0, 5).map((s) => (
          <SiteRow key={s.id} site={s} lens="power" right={<span className={css.soon}>{s.plan ? join(power(s.plan, lang)) : t("Size not public", "Ukuran belum diumumkan")}<small>{t(STATUS[s.status])}</small></span>} />
        ))}
      </div>
    </Section>
  );
}

function LiveLine({ iso2 }: { iso2: string }) {
  const t = useT();
  const lang = useLang();
  const { data } = useLive<GridsReply>("/api/live/grids", 240_000);
  const mine = data?.grids.filter((g) => g.iso2 === iso2) ?? [];
  if (!mine.length) return null;
  return (
    <ul className={css.live}>
      {mine.sort((a, b) => a.ci - b.ci).map((g) => (
        <li key={g.id}>
          <Src kind="live" />
          <span>
            {t(g.place)}
            <small>{new Date(g.at).toLocaleTimeString(lang === "id" ? "id-ID" : "en-GB", { hour: "2-digit", minute: "2-digit" })}</small>
          </span>
          <strong>{int(g.ci, lang)} g</strong>
        </li>
      ))}
    </ul>
  );
}

function Reports({ list, name }: { list: Report[]; name: string }) {
  const t = useT();
  const lang = useLang();
  const [more, setMore] = useState(false);
  const latest = [...list].sort((a, b) => b.y - a.y || (b.wue ?? 0) - (a.wue ?? 0));
  return (
    <Section id="reported" title={{ en: "What it reports itself", id: "Yang dilaporkannya sendiri" }}>
      <Table
        head={[t("Site or region", "Lokasi atau wilayah"), t("Year", "Tahun"), "PUE", t("Water, L/kWh", "Air, L/kWh"), t("Withdrawn", "Air diambil"), t("Source", "Sumber")]}
        rows={latest.slice(0, more ? 200 : 10).map((r) => [r.label.replace(new RegExp(`^${name}\\s+`), ""), r.y, r.pue === null ? "" : fixed(r.pue, 2, lang), r.wue === null ? "" : fixed(r.wue, 2, lang), r.draw === null ? "" : join(water(r.draw, lang)), <a key="u" href={r.url} target="_blank" rel="noreferrer" aria-label={t("Open the source", "Buka sumbernya")}><Out size={16} /></a>])}
      />
      {list.length > 10 && (
        <button type="button" className="btn" onClick={() => setMore(!more)}>
          {more ? t("Show fewer", "Tampilkan lebih sedikit") : t(`Show all ${int(list.length)}`, `Tampilkan semua ${int(list.length, "id")}`)}
        </button>
      )}
      {!list.length && <Empty>{t("Nothing published.", "Belum ada laporan.")}</Empty>}
    </Section>
  );
}

function countryText(c: Country, name: string, inside: string, share: number | null, lang: "en" | "id"): string {
  const id = lang === "id", mw = c.mw ? join(power(c.mw, lang)) : null, out: string[] = [];
  out.push(id ? `Atlas mencatat ${int(c.n, lang)} data center di ${name}${mw ? `, dengan sekitar ${mw} daya komputasi yang berjalan hari ini` : ""}.` : `The atlas counts ${int(c.n)} data center${c.n === 1 ? "" : "s"} in ${inside}${mw ? `, running about ${mw} of computing today` : ""}.`);
  if (c.ref) out.push(officialLine(c.ref, lang));
  else if (share !== null && share >= 0.05) out.push(id ? `Listriknya setara ${fixed(share, share < 1 ? 1 : 0, lang)}% dari seluruh pemakaian listrik negara itu.` : `That takes roughly ${fixed(share, share < 1 ? 1 : 0)}% of all the electricity the country uses.`);
  if (c.plan > c.mw * 0.3 && c.plan > 20) out.push(id ? `Rencana yang sudah diumumkan menambah ${join(power(c.plan, lang))} lagi.` : `Announced plans would add another ${join(power(c.plan))}.`);
  if (c.n > 2 && c.stressed / c.n > 0.3) out.push(id ? `${Math.round((c.stressed / c.n) * 100)}% lokasinya berada di daerah yang airnya sudah diperebutkan.` : `${Math.round((c.stressed / c.n) * 100)}% of the sites stand where water is already contested.`);
  if (c.grid) out.push(id ? `Setiap kilowatt jam di sana mengeluarkan ${int(c.grid.ci, lang)} g CO₂, sedangkan rata-rata dunia ${WORLD_CI} g.` : `Every kilowatt hour there emits ${int(c.grid.ci)} g of CO₂, against a world average of ${WORLD_CI} g.`);
  return out.join(" ");
}

function operatorText(o: Operator, m3: number, lang: "en" | "id"): string {
  const id = lang === "id", out: string[] = [];
  out.push(id ? `${o.name} punya ${int(o.n, lang)} data center di atlas, tersebar di ${int(o.nCountries, lang)} negara.` : `${o.name} has ${int(o.n)} data center${o.n === 1 ? "" : "s"} in the atlas, in ${int(o.nCountries)} ${o.nCountries === 1 ? "country" : "countries"}.`);
  if (o.mw) out.push(id ? `Yang beroperasi menjalankan sekitar ${join(power(o.mw, lang))}${m3 ? ` dan memakai kira-kira ${join(water(m3, lang))} air setahun` : ""}.` : `The ones in operation run about ${join(power(o.mw))}${m3 ? ` and use around ${join(water(m3))} of water a year` : ""}.`);
  if (o.construction + o.planned) out.push(id ? `${int(o.construction + o.planned, lang)} lokasi lagi sedang dibangun atau direncanakan.` : `${int(o.construction + o.planned)} more ${o.construction + o.planned === 1 ? "is" : "are"} under construction or planned.`);
  if (o.n > 3 && o.stressed) out.push(id ? `${Math.round((o.stressed / o.n) * 100)}% berada di daerah dengan tekanan air tinggi.` : `${Math.round((o.stressed / o.n) * 100)}% stand in areas of high water stress.`);
  return out.join(" ");
}
