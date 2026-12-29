"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { toCsv, toGeoJson } from "@/lib/export";
import { isEmpty, runFilter, sortSites, type Filter, type SortKey } from "@/lib/filter";
import { energy, int, join, power, water } from "@/lib/format";
import { useLang, useT, type Text } from "@/lib/i18n";
import { SEG, STATUS, countryName } from "@/lib/labels";
import { riskWord } from "@/lib/model";
import { SITE_URL } from "@/lib/site";
import { loadAtlas, useApp } from "@/lib/store";
import type { Segment, Site, Status } from "@/lib/types";
import { useShowOnGlobe } from "../ask/Cards";
import { FilterBox } from "../atlas/FilterBox";
import { Close, Columns, Down, Download, Filter as FilterIcon, Globe, Search, Star, StarFull } from "../icons";
import page from "../shell/page.module.css";
import { Empty, Loading } from "../ui";
import css from "./directory.module.css";

type Col = { key: SortKey; name: Text; first: "asc" | "desc" };
const COLS: Col[] = [
  { key: "name", name: { en: "Data center", id: "Data center" }, first: "asc" },
  { key: "mw", name: { en: "Power", id: "Daya" }, first: "desc" },
  { key: "gwh", name: { en: "Electricity a year", id: "Listrik setahun" }, first: "desc" },
  { key: "m3", name: { en: "Water a year", id: "Air setahun" }, first: "desc" },
  { key: "water", name: { en: "Water stress", id: "Tekanan air" }, first: "desc" },
  { key: "ci", name: { en: "Grid CO₂, g/kWh", id: "CO₂ listrik, g/kWh" }, first: "asc" },
  { key: "risk", name: { en: "Risk", id: "Risiko" }, first: "desc" },
];
const KEYS = new Set(COLS.map((c) => c.key));
const STEP = 60;

function read(q: URLSearchParams): { f: Filter; sort: { key: SortKey; dir: "asc" | "desc" }; mine: boolean } {
  const l = (k: string) => q.get(k)?.split(",").filter(Boolean), min = Number(q.get("min")), [k, d] = (q.get("sort") ?? "mw.desc").split(".");
  return {
    f: { text: q.get("q") ?? undefined, iso2: l("c"), ops: q.get("op") ? [q.get("op")!] : undefined, seg: l("type") as Segment[] | undefined, status: l("status") as Status[] | undefined, min: min > 0 ? { mw: min } : undefined },
    sort: { key: KEYS.has(k as SortKey) ? (k as SortKey) : "mw", dir: d === "asc" ? "asc" : "desc" },
    mine: q.get("mine") === "1",
  };
}

const save = (body: string, type: string, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
const flat = (s: Site) => ({ id: s.id, name: s.name, operator: s.op || null, type: s.seg, status: s.status, latitude: s.lat, longitude: s.lon, country: s.country, region: s.admin || null, city: s.city || null, running_mw: s.mw, running_mw_basis: s.mwBasis, planned_mw: s.plan, electricity_gwh_per_year: s.gwh, water_m3_per_year: s.m3, grid_g_co2_per_kwh: s.ci, risk_total: s.risk, risk_water: s.water, evidence_grade: s.grade, url: `${SITE_URL}/site/${s.id}` });

/** Daftar semua data center: cari, saring, urutkan, pantau, lalu unduh. */
export function Directory({ total, countries, operators }: { total: number; countries: number; operators: number }) {
  const t = useT();
  const lang = useLang();
  const q = useSearchParams();
  const atlas = useApp((s) => s.atlas);
  const failed = useApp((s) => s.failed);
  const watch = useApp((s) => s.watch);
  const compare = useApp((s) => s.compare);
  const show = useShowOnGlobe();
  const [first] = useState(() => read(new URLSearchParams(q.toString())));
  const [f, setF] = useState<Filter>(first.f);
  const [sort, setSort] = useState(first.sort);
  const [mine, setMine] = useState(first.mine);
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(STEP);
  const text = useDeferredValue(f.text);

  useEffect(() => {
    loadAtlas().catch(() => {});
  }, []);

  const list = useMemo(() => {
    if (!atlas) return null;
    const x = runFilter(atlas.sites, { ...f, text, ids: mine ? watch : undefined });
    return sortSites(x, sort.key, sort.dir);
  }, [atlas, f, text, mine, watch, sort]);

  const change = (p: Filter) => {
    setF(p);
    setN(STEP);
  };
  useEffect(() => {
    const id = setTimeout(() => {
      const p = new URLSearchParams();
      if (f.text) p.set("q", f.text);
      if (f.iso2?.length) p.set("c", f.iso2.join());
      if (f.ops?.length) p.set("op", f.ops[0]);
      if (f.seg?.length) p.set("type", f.seg.join());
      if (f.status?.length) p.set("status", f.status.join());
      if (f.min?.mw) p.set("min", String(f.min.mw));
      if (sort.key !== "mw" || sort.dir !== "desc") p.set("sort", `${sort.key}.${sort.dir}`);
      if (mine) p.set("mine", "1");
      const s = p.toString().replaceAll("%2C", ",");
      window.history.replaceState(null, "", s ? `/sites?${s}` : "/sites");
    }, 250);
    return () => clearTimeout(id);
  }, [f, sort, mine]);

  const by = (c: Col) => {
    setSort((s) => (s.key === c.key ? { key: c.key, dir: s.dir === "asc" ? "desc" : "asc" } : { key: c.key, dir: c.first }));
    setN(STEP);
  };
  const { text: typed, ...rest } = f, picked = Object.values(rest).filter((v) => (Array.isArray(v) ? v.length : v && Object.keys(v).length)).length;
  const narrow = !isEmpty(f) || mine;

  return (
    <div className={page.page}>
      <header className={page.top}>
        <h1>{t("Every data center", "Semua data center")}</h1>
        <p>{t(`${int(total)} sites from ${int(operators)} operators in ${countries} countries. Sort by any column, keep the ones you follow, and take the table with you.`, `${int(total, "id")} lokasi milik ${int(operators, "id")} operator di ${countries} negara. Urutkan menurut kolom mana pun, simpan yang ingin dipantau, lalu bawa pulang tabelnya.`)}</p>
      </header>

      <div className={css.tools}>
        <label className={css.find}>
          <Search size={18} />
          <input value={typed ?? ""} onChange={(e) => change({ ...f, text: e.target.value || undefined })} placeholder={t("Name, operator, city or country", "Nama, operator, kota, atau negara")} aria-label={t("Filter by name", "Saring menurut nama")} spellCheck={false} autoComplete="off" />
          {typed && (
            <button type="button" onClick={() => change({ ...f, text: undefined })} aria-label={t("Clear", "Hapus")}>
              <Close size={16} />
            </button>
          )}
        </label>
        <button type="button" className="btn" aria-expanded={open} aria-pressed={picked > 0} onClick={() => setOpen(!open)}>
          <FilterIcon size={17} />
          {t("Filter", "Saring")}
          {picked > 0 && ` (${picked})`}
        </button>
        <button type="button" className="btn" aria-pressed={mine} onClick={() => (setMine(!mine), setN(STEP))}>
          <Star size={17} />
          {t("Watchlist", "Pantauan")}
          {watch.length > 0 && ` (${watch.length})`}
        </button>
        <span className={css.gap} />
        <button type="button" className="btn" disabled={!list?.length} onClick={() => list && save("\ufeff" + toCsv(list.map(flat)), "text/csv;charset=utf-8", "aquarius-data-centers.csv")}>
          <Download size={17} />
          CSV
        </button>
        <button type="button" className="btn" disabled={!list?.length} onClick={() => list && save(toGeoJson(list.map(flat)), "application/geo+json", "aquarius-data-centers.geojson")}>
          <Download size={17} />
          GeoJSON
        </button>
      </div>
      {open && (
        <div className={css.filters}>
          <FilterBox filter={f} onChange={change} />
        </div>
      )}

      <p className={css.count} aria-live="polite">
        {list && t(`${int(list.length)} ${list.length === 1 ? "site" : "sites"}`, `${int(list.length, "id")} lokasi`)}
        {list && list.length > 0 && (
          <button type="button" className="link" onClick={() => show(mine ? { ...f, ids: watch } : f)}>
            <Globe size={16} />
            {t("See them on the globe", "Lihat di peta")}
          </button>
        )}
        {narrow && (
          <button type="button" className="link" onClick={() => (change({}), setMine(false))}>
            {t("Clear everything", "Hapus semua saringan")}
          </button>
        )}
      </p>

      {!atlas && !failed && <Loading lines={10} />}
      {failed && !atlas && <Empty>{t("The list did not load. Check your connection and reload.", "Daftarnya gagal dimuat. Periksa koneksi lalu muat ulang.")}</Empty>}
      {list && !list.length && <Empty>{mine && !watch.length ? t("Your watchlist is empty. Press the star on any data center to follow it.", "Pantauan masih kosong. Tekan bintang di data center mana pun untuk memantaunya.") : t("Nothing matches. Try fewer filters.", "Tidak ada yang cocok. Kurangi saringannya.")}</Empty>}
      {list && list.length > 0 && (
        <>
          <label className={css.order}>
            <span>{t("Order by", "Urutkan")}</span>
            <select value={`${sort.key}.${sort.dir}`} onChange={(e) => { const [k, d] = e.target.value.split("."); setSort({ key: k as SortKey, dir: d as "asc" | "desc" }); setN(STEP); }}>
              {COLS.map((c) => (
                <option key={c.key} value={`${c.key}.${c.first}`}>
                  {t(c.name)}
                </option>
              ))}
            </select>
          </label>
          <table className={css.table}>
            <thead>
              <tr>
                {COLS.map((c) => (
                  <th key={c.key} scope="col" aria-sort={sort.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                    <button type="button" onClick={() => by(c)}>
                      {t(c.name)}
                      <Down size={15} />
                    </button>
                  </th>
                ))}
                <th>
                  <span className="sr">{t("Actions", "Tindakan")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.slice(0, n).map((s) => {
                const soon = s.status !== "operating", kept = watch.includes(s.id), inC = compare.includes(s.id);
                return (
                  <tr key={s.id}>
                    <th scope="row">
                      <Link href={`/site/${s.id}`} prefetch={false}>
                        {s.name}
                      </Link>
                      <span>
                        {[s.city || s.admin, countryName(s.iso2, s.country, lang)].filter(Boolean).join(", ")}
                        {soon ? `. ${t(STATUS[s.status])}` : `. ${t(SEG[s.seg])}`}
                      </span>
                    </th>
                    <td data-k={t("Power", "Daya")}>{soon ? (s.plan ? <span className="muted">{t(`${join(power(s.plan))} planned`, `${join(power(s.plan, "id"))} rencana`)}</span> : "–") : s.mw ? `${s.mwBasis === "model" ? "~" : ""}${join(power(s.mw, lang))}` : "–"}</td>
                    <td data-k={t("Electricity", "Listrik")}>{s.gwh ? join(energy(s.gwh, lang)) : "–"}</td>
                    <td data-k={t("Water", "Air")}>{s.m3 ? join(water(s.m3, lang)) : "–"}</td>
                    <td data-k={t("Water stress", "Tekanan air")} data-high={(s.water ?? 0) >= 60 || undefined}>{t(riskWord(s.water))}</td>
                    <td data-k={t("Grid CO₂", "CO₂ listrik")}>{s.ci === null ? "–" : int(s.ci, lang)}</td>
                    <td data-k={t("Risk", "Risiko")}>{s.risk ?? "–"}</td>
                    <td className={css.acts}>
                      <button type="button" className="icon-btn" aria-pressed={kept} onClick={() => useApp.getState().toggleWatch(s.id)} aria-label={t(`Follow ${s.name}`, `Pantau ${s.name}`)} title={t("Watchlist", "Pantauan")}>
                        {kept ? <StarFull size={18} /> : <Star size={18} />}
                      </button>
                      <button type="button" className="icon-btn" aria-pressed={inC} onClick={() => useApp.getState().toggleCompare(s.id)} aria-label={t(`Compare ${s.name}`, `Bandingkan ${s.name}`)} title={t("Compare", "Bandingkan")}>
                        <Columns size={18} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {n < list.length && (
            <button type="button" className={`btn ${css.more}`} onClick={() => setN(n + STEP * 2)}>
              {t(`Show more, ${int(list.length - n)} left`, `Tampilkan lagi, sisa ${int(list.length - n, "id")}`)}
            </button>
          )}
        </>
      )}
      <p className={css.note}>{t("A tilde marks power estimated from building size. Everything here is free to reuse under the Open Database License, with credit to OpenStreetMap contributors and Aquarius.", "Tanda ~ berarti dayanya diperkirakan dari luas bangunan. Semua isi tabel boleh dipakai ulang di bawah Open Database License dengan mencantumkan kontributor OpenStreetMap dan Aquarius.")}</p>
    </div>
  );
}
