"use client";
import { useState } from "react";
import { useT, type Text } from "@/lib/i18n";
import { SITE_URL } from "@/lib/site";
import { useApp } from "@/lib/store";
import page from "../shell/page.module.css";
import css from "./docs.module.css";

type End = { path: string; what: Text; tries: { name: Text; q: string }[]; params?: [string, Text][] };
const ENDS: End[] = [
  {
    path: "/api/v1/sites",
    what: { en: "Every data center, filtered and sorted your way. Add format=csv or format=geojson to get a file.", id: "Semua data center, disaring dan diurutkan sesuai kebutuhan. Tambahkan format=csv atau format=geojson untuk mendapat berkas." },
    tries: [
      { name: { en: "Largest in Indonesia", id: "Terbesar di Indonesia" }, q: "?country=ID&limit=3" },
      { name: { en: "AI sites in dry places", id: "Kampus AI di tempat kering" }, q: "?type=ai&sort=risk_water&limit=3" },
      { name: { en: "Around Dublin", id: "Sekitar Dublin" }, q: "?near=53.35,-6.26,40&limit=3" },
    ],
    params: [
      ["q", { en: "Words in the name, operator, city or country", id: "Kata di nama, operator, kota, atau negara" }],
      ["country", { en: "Two-letter codes, separated by commas", id: "Kode dua huruf, dipisah koma" }],
      ["operator", { en: "Operator name or slug", id: "Nama atau slug operator" }],
      ["type", { en: "cloud, ai, colo, telecom, other", id: "cloud, ai, colo, telecom, other" }],
      ["status", { en: "operating, construction, planned", id: "operating, construction, planned" }],
      ["min_mw, max_mw, min_risk", { en: "Number bounds", id: "Batas angka" }],
      ["near", { en: "lat,lon,km", id: "lat,lon,km" }],
      ["sort, order", { en: "running_mw, planned_mw, electricity, water, risk, risk_water, carbon, people, name", id: "running_mw, planned_mw, electricity, water, risk, risk_water, carbon, people, name" }],
      ["limit, offset", { en: "Up to 5,000 rows a page", id: "Sampai 5.000 baris per halaman" }],
      ["format", { en: "json, csv, geojson", id: "json, csv, geojson" }],
    ],
  },
  { path: "/api/v1/sites/{id}", what: { en: "One site in full: buildings, reports, risks, grid, power plants nearby and every source.", id: "Satu lokasi lengkap: bangunan, laporan, risiko, jaringan listrik, pembangkit terdekat, dan semua sumbernya." }, tries: [{ name: { en: "Colossus 2", id: "Colossus 2" }, q: "" }] },
  { path: "/api/v1/countries", what: { en: "Totals for 120 countries, with their share of national electricity.", id: "Total untuk 120 negara, dengan pembanding listrik nasionalnya." }, tries: [{ name: { en: "All countries", id: "Semua negara" }, q: "" }] },
  { path: "/api/v1/operators", what: { en: "Operators with more than one site or a published report.", id: "Operator yang punya lebih dari satu lokasi atau laporan resmi." }, tries: [{ name: { en: "All operators", id: "Semua operator" }, q: "" }] },
  {
    path: "/api/v1/score",
    what: { en: "Risk, water, power and carbon for a data center that does not exist yet, anywhere on land.", id: "Risiko, air, listrik, dan karbon untuk data center yang belum ada, di mana pun di daratan." },
    tries: [
      { name: { en: "100 MW in Batam", id: "100 MW di Batam" }, q: "?lat=1.12&lon=104.03&mw=100" },
      { name: { en: "Dry cooling in Oslo", id: "Pendingin kering di Oslo" }, q: "?lat=59.91&lon=10.75&mw=50&cooling=dry" },
    ],
    params: [
      ["lat, lon", { en: "The point to score", id: "Titik yang dinilai" }],
      ["mw", { en: "Computing power, 1 to 5,000", id: "Daya komputasi, 1 sampai 5.000" }],
      ["cooling", { en: "evaporative, hybrid, dry", id: "evaporative, hybrid, dry" }],
      ["load", { en: "Average load, 0.1 to 1", id: "Beban rata-rata, 0.1 sampai 1" }],
    ],
  },
];

/** Dokumentasi API yang bisa langsung dicoba di halamannya. */
export function Developers() {
  const t = useT();
  return (
    <div className={page.page}>
      <header className={page.top}>
        <h1>{t("Take the data with you", "Bawa pulang datanya")}</h1>
        <p>{t("The whole atlas is open. No key, no sign-up, and any website may call it. Be kind: cache what you fetch.", "Seluruh atlas ini terbuka. Tanpa kunci, tanpa daftar, dan boleh dipanggil dari situs mana pun. Mohon simpan sementara data yang sudah diambil.")}</p>
        <div className={css.actions}>
          <a className="btn" data-solid="" href="/api/v1/sites?format=csv" download>
            {t("Download CSV", "Unduh CSV")}
          </a>
          <a className="btn" href="/api/v1/sites?format=geojson" download>
            {t("Download GeoJSON", "Unduh GeoJSON")}
          </a>
        </div>
      </header>
      {ENDS.map((e) => (
        <Endpoint key={e.path} e={e} />
      ))}
      <section className={css.part}>
        <h2>{t("Rules of use", "Aturan pakai")}</h2>
        <p className={css.para}>{t("The compiled table is offered under the Open Database License 1.0, because it builds on OpenStreetMap. Credit “© OpenStreetMap contributors, Aquarius by Adam Mucoffa”. The code is MIT. Fields that end in _mw, _gwh and _m3 carry their unit in the name, and running_mw_basis tells you whether a power figure was reported, sized by an analyst, mapped or modeled.", "Tabel gabungannya disediakan di bawah Open Database License 1.0, karena dibangun di atas OpenStreetMap. Cantumkan “© OpenStreetMap contributors, Aquarius by Adam Mucoffa”. Kodenya berlisensi MIT. Kolom yang berakhiran _mw, _gwh, dan _m3 menyebut satuannya sendiri, dan running_mw_basis menjelaskan apakah angka dayanya dilaporkan, dihitung analis, terpetakan, atau hasil model.")}</p>
      </section>
    </div>
  );
}

function Endpoint({ e }: { e: End }) {
  const t = useT();
  const [at, setAt] = useState(0);
  const [out, setOut] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const url = e.path.replace("{id}", "colossus-2") + e.tries[at].q;
  const run = async () => {
    setBusy(true);
    try {
      const r = await fetch(url), s = JSON.stringify(await r.json(), null, 2);
      setOut(s.length > 2600 ? `${s.slice(0, 2600).replace(/\n[^\n]*$/, "")}\n  …` : s);
    } catch {
      setOut(t("The request failed. Try again.", "Permintaannya gagal. Coba lagi."));
    }
    setBusy(false);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`curl "${SITE_URL}${url}"`);
      useApp.getState().say(t("Command copied", "Perintah disalin"));
    } catch {
      /* papan klip bisa dilarang peramban */
    }
  };
  return (
    <section className={css.part}>
      <h2 className={css.path}>{e.path}</h2>
      <p className={css.para}>{t(e.what)}</p>
      {e.params && (
        <dl className={css.params}>
          {e.params.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{t(v)}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className={css.console}>
        {e.tries.length > 1 && (
          <div className={css.actions}>
            {e.tries.map((x, i) => (
              <button key={x.q} type="button" className="btn" data-small="" aria-pressed={i === at} onClick={() => (setAt(i), setOut(null))}>
                {t(x.name)}
              </button>
            ))}
          </div>
        )}
        <code className={css.url}>GET {url}</code>
        <div className={css.actions}>
          <button type="button" className="btn" data-small="" data-solid="" onClick={run} disabled={busy}>
            {busy ? t("Running", "Memanggil") : t("Run it", "Jalankan")}
          </button>
          <button type="button" className="btn" data-small="" onClick={copy}>
            {t("Copy as curl", "Salin sebagai curl")}
          </button>
        </div>
        {out && (
          <pre tabIndex={0}>
            <code>{out}</code>
          </pre>
        )}
      </div>
    </section>
  );
}
