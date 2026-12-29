"use client";
import { useMemo } from "react";
import { ago, dateText, fixed, int, join, power, energy } from "@/lib/format";
import { useLang, useT, type Text } from "@/lib/i18n";
import { BASIS, GRADE, countryName } from "@/lib/labels";
import { useLive } from "@/lib/live";
import type { CloudReply, Feed, GridsReply, HazardsReply, HeatMeta, NewsReply } from "@/lib/liveTypes";
import { LOAD, RISK_WEIGHTS } from "@/lib/model";
import { KIND, twhOf } from "@/lib/official";
import { REPO_URL, SITE_URL } from "@/lib/site";
import { useApp } from "@/lib/store";
import type { Basis, Country, Grade, Meta } from "@/lib/types";
import page from "../shell/page.module.css";
import { Src } from "../ui";
import css from "./docs.module.css";

const SETS: { name: string; url: string; use: Text; when: Text; terms: string }[] = [
  { name: "OpenStreetMap", url: "https://www.openstreetmap.org/copyright", use: { en: "Where each building stands, its outline, name and operator", id: "Letak tiap bangunan, garis denahnya, nama, dan operatornya" }, when: { en: "Dec 2026, refreshed weekly", id: "Des 2026, diperbarui tiap minggu" }, terms: "ODbL 1.0" },
  { name: "Epoch AI, Frontier Data Centers", url: "https://epoch.ai/data/data-centers", use: { en: "Power and build-out of the largest AI campuses, from satellite images and permits", id: "Daya dan pembangunan kampus AI terbesar, dari citra satelit dan dokumen izin" }, when: { en: "Dec 2026", id: "Des 2026" }, terms: "CC BY 4.0" },
  { name: "Data Center Atlas", url: "https://github.com/kiankyars/datacenter-atlas", use: { en: "Permits, filings and construction status", id: "Izin, dokumen resmi, dan status pembangunan" }, when: { en: "Dec 2026", id: "Des 2026" }, terms: "CC BY 4.0" },
  { name: "Google, Microsoft, Meta, AWS", url: "https://sustainability.google/reports/", use: { en: "Published PUE, water use and electricity, site by site or region by region", id: "PUE, pemakaian air, dan listrik yang diumumkan per lokasi atau per wilayah" }, when: { en: "2020 to 2025", id: "2020 sampai 2025" }, terms: "Company reports" },
  { name: "WRI Aqueduct 4.0", url: "https://www.wri.org/data/aqueduct-global-maps-40-data", use: { en: "Water stress, floods and drought, today, 2030 and 2050", id: "Tekanan air, banjir, dan kekeringan, sekarang, 2030, dan 2050" }, when: { en: "2023 release", id: "Rilis 2023" }, terms: "CC BY 4.0" },
  { name: "Ember", url: "https://ember-energy.org/data/yearly-electricity-data/", use: { en: "Power mix and carbon intensity by country and US state", id: "Bauran listrik dan intensitas karbon per negara dan negara bagian AS" }, when: { en: "Up to 2025", id: "Sampai 2025" }, terms: "CC BY 4.0" },
  { name: "WorldClim 2.1", url: "https://www.worldclim.org", use: { en: "Average temperature and humidity, turned into wet-bulb temperature", id: "Suhu dan kelembapan rata-rata, diolah menjadi suhu bola basah" }, when: { en: "1970 to 2000 average", id: "Rata-rata 1970 sampai 2000" }, terms: "Non-commercial" },
  { name: "WorldPop", url: "https://www.worldpop.org", use: { en: "People living around each site", id: "Jumlah penduduk di sekitar tiap lokasi" }, when: { en: "2026", id: "2026" }, terms: "CC BY 4.0" },
  { name: "USGS earthquake catalog", url: "https://earthquake.usgs.gov/earthquakes/search/", use: { en: "Every quake of magnitude 5 and up", id: "Semua gempa magnitudo 5 ke atas" }, when: { en: "1976 to 2026", id: "1976 sampai 2026" }, terms: "Public domain" },
  { name: "NOAA IBTrACS", url: "https://www.ncei.noaa.gov/products/international-best-track-archive", use: { en: "Tracks of hurricane-strength cyclones", id: "Jejak siklon sekuat topan" }, when: { en: "1980 to 2026", id: "1980 sampai 2026" }, terms: "Public domain" },
  { name: "WRI Global Power Plant Database", url: "https://datasets.wri.org/datasets/global-power-plant-database", use: { en: "Large power plants nearby", id: "Pembangkit besar di sekitarnya" }, when: { en: "2021 release", id: "Rilis 2021" }, terms: "CC BY 4.0" },
  { name: "TeleGeography", url: "https://www.submarinecablemap.com", use: { en: "Submarine cables and landing points", id: "Kabel laut dan titik pendaratannya" }, when: { en: "2026", id: "2026" }, terms: "CC BY-NC-SA 3.0" },
  { name: "World Bank", url: "https://data.worldbank.org/indicator/SP.POP.TOTL", use: { en: "Population of each country", id: "Jumlah penduduk tiap negara" }, when: { en: "2025", id: "2025" }, terms: "CC BY 4.0" },
  { name: "GeoNames", url: "https://www.geonames.org", use: { en: "City names and populations", id: "Nama kota dan jumlah penduduknya" }, when: { en: "2026", id: "2026" }, terms: "CC BY 4.0" },
  { name: "NASA Black Marble, Esri World Imagery, OpenFreeMap", url: "https://blackmarble.gsfc.nasa.gov", use: { en: "City lights, satellite close-ups and map tiles", id: "Lampu kota, citra satelit dekat, dan petak peta" }, when: { en: "Loaded as you browse", id: "Dimuat saat dibuka" }, terms: "See map credits" },
];

const METHODS: { name: Text; rule: Text; text: Text }[] = [
  { name: { en: "Power", id: "Daya" }, rule: { en: "MW = footprint × density", id: "MW = luas bangunan × kepadatan" }, text: { en: "A published or analyst figure always wins. Without one, the footprint of the building is multiplied by a typical density for that kind of site: 2.3 MW per 1,000 m² for cloud, 2.6 for AI, 2.4 for colocation. The densities come from 138 campuses where both numbers are known. They explain about half of the variation, so the range on each page is wide on purpose.", id: "Angka resmi atau angka analis selalu didahulukan. Kalau tidak ada, luas bangunan yang terlihat dari atas dikalikan kepadatan daya yang lazim untuk jenisnya: 2,3 MW per 1.000 m² untuk cloud, 2,6 untuk AI, 2,4 untuk kolokasi. Kepadatan ini dihitung dari 138 kampus yang kedua angkanya diketahui. Hasilnya menjelaskan sekitar separuh perbedaannya, jadi rentang di tiap halaman sengaja dibuat lebar." } },
  { name: { en: "Electricity", id: "Listrik" }, rule: { en: "GWh = MW × load × 8.76 × PUE", id: "GWh = MW × beban × 8,76 × PUE" }, text: { en: `Halls rarely run full. Cloud and AI campuses are taken at ${LOAD.cloud * 100}% of their capacity, rented and company halls at ${LOAD.colo * 100}%, because those fill up slowly. The two loads were set so that the atlas matches published totals in six well-mapped countries. PUE, the overhead for cooling and losses, rises with the local wet-bulb temperature. That slope was fitted on 62 sites that publish theirs.`, id: `Ruang server jarang terisi penuh. Kampus cloud dan AI dihitung ${LOAD.cloud * 100}% dari kapasitasnya, ruang sewaan dan milik perusahaan ${LOAD.colo * 100}%, karena terisinya bertahap. Kedua beban ini ditetapkan supaya total atlas cocok dengan angka yang diumumkan di enam negara yang petanya lengkap. PUE, yaitu tambahan listrik untuk pendingin dan rugi daya, naik mengikuti suhu bola basah setempat. Kemiringannya dihitung dari 62 lokasi yang mengumumkan angkanya.` } },
  { name: { en: "Water", id: "Air" }, rule: { en: "L per kWh = exp(0.176 × wet bulb − 3.74)", id: "L per kWh = exp(0,176 × bola basah − 3,74)" }, text: { en: "Liters per kilowatt hour climb steeply in warm, humid places. The curve is fitted on 26 AWS regions with published figures (r = 0.75). It covers water used on site. Water used by power plants is not included.", id: "Liter per kilowatt jam naik tajam di tempat yang panas dan lembap. Kurvanya dihitung dari 26 wilayah AWS yang mengumumkan angkanya (r = 0,75). Yang dihitung hanya air di lokasi. Air yang dipakai pembangkit listrik tidak termasuk." } },
  { name: { en: "Carbon", id: "Karbon" }, rule: { en: "t CO₂ = GWh × g per kWh", id: "t CO₂ = GWh × g per kWh" }, text: { en: "Location based: what the local grid emitted, whatever green certificates the operator buys. Live grid figures use the median life-cycle factors of the IPCC, so they can differ slightly from the yearly average.", id: "Berbasis lokasi: yang dihitung adalah emisi jaringan setempat, apa pun sertifikat hijau yang dibeli operatornya. Angka jaringan langsung memakai faktor siklus hidup median dari IPCC, jadi bisa sedikit berbeda dari rata-rata tahunan." } },
  { name: { en: "Risk", id: "Risiko" }, rule: { en: "60% weighted mean + 40% worst", id: "60% rata-rata berbobot + 40% yang terburuk" }, text: { en: `Six risks from 0 to 100: water ${RISK_WEIGHTS.water * 100}%, flood ${RISK_WEIGHTS.flood * 100}%, heat ${RISK_WEIGHTS.heat * 100}%, earthquake ${RISK_WEIGHTS.quake * 100}%, cyclone ${RISK_WEIGHTS.storm * 100}% and drought ${RISK_WEIGHTS.drought * 100}%. The worst one counts extra, because a single disaster is enough. It describes the place. It does not know how well the building is protected.`, id: `Enam risiko dari 0 sampai 100: air ${RISK_WEIGHTS.water * 100}%, banjir ${RISK_WEIGHTS.flood * 100}%, panas ${RISK_WEIGHTS.heat * 100}%, gempa ${RISK_WEIGHTS.quake * 100}%, siklon ${RISK_WEIGHTS.storm * 100}%, dan kekeringan ${RISK_WEIGHTS.drought * 100}%. Yang terburuk dihitung lebih berat, karena satu bencana saja sudah cukup. Nilai ini menggambarkan tempatnya, bukan seberapa kuat perlindungan bangunannya.` } },
  { name: { en: "AI answers", id: "Jawaban AI" }, rule: { en: "Question, then data, then answer", id: "Pertanyaan, lalu data, baru jawaban" }, text: { en: "The assistant runs on open models served by Groq. It has to fetch figures from this atlas before it may state them, and the cards under each answer show exactly what it fetched. It can still word things badly, so check the card.", id: "Asistennya memakai model terbuka yang dijalankan Groq. Sebelum menyebut angka, ia harus mengambilnya dari atlas ini, dan kartu di bawah jawabannya menunjukkan persis data yang diambil. Kalimatnya tetap bisa keliru, jadi cocokkan dengan kartunya." } },
];

const GAPS: Text[] = [
  { en: "Small server rooms and unmarked buildings are missing. China, Japan, South Korea, India, Russia and parts of Africa are much thinner than reality because fewer people map them.", id: "Ruang server kecil dan bangunan tanpa tanda belum tercatat. Tiongkok, Jepang, Korea Selatan, India, Rusia, dan sebagian Afrika jauh lebih sepi daripada kenyataannya karena pemetanya lebih sedikit." },
  { en: "Most operators do not publish power or water for a single site. Those pages carry a diamond and a range, never a false decimal.", id: "Sebagian besar operator tidak mengumumkan daya atau air per lokasi. Halaman seperti itu diberi tanda belah ketupat dan rentang, bukan angka yang seolah pasti." },
  { en: "Aqueduct rates Singapore as having no water stress, because its basins are small and its imports are not counted. Treat that score with care.", id: "Aqueduct menilai Singapura tidak punya tekanan air, karena daerah alirannya kecil dan impor airnya tidak dihitung. Baca nilai itu dengan hati-hati." },
  { en: "Some sites under construction are known only to the district. They are marked as approximate.", id: "Sebagian lokasi yang sedang dibangun baru diketahui sampai tingkat kawasan. Lokasi itu ditandai sebagai perkiraan." },
  { en: "Indonesia, India, Japan and most of Asia have no open live grid feed yet, so those sites use the latest yearly average.", id: "Indonesia, India, Jepang, dan sebagian besar Asia belum punya data jaringan listrik langsung yang terbuka, jadi lokasi di sana memakai rata-rata tahun terakhir." },
];

type Line = { name: string; what: Text; url: string; ok: boolean | null; at: string | null };

/** Dari mana semua angka berasal, dan umpan mana yang sedang menjawab. */
export function Sources({ meta, checked }: { meta: Meta; checked: Checked[] }) {
  const t = useT();
  const lang = useLang();
  const grids = useLive<GridsReply>("/api/live/grids", 240_000), haz = useLive<HazardsReply>("/api/live/hazards", 180_000), cloud = useLive<CloudReply>("/api/live/cloud", 180_000), heat = useLive<HeatMeta>("/api/live/heat?meta=1", 900_000), news = useLive<NewsReply>("/api/live/news", 900_000);
  const lines = useMemo((): Line[] => {
    const feed = (f: Feed, what: Text): Line => ({ name: f.name, what, url: f.url, ok: f.ok, at: f.at });
    const grid: Text = { en: "Power mix this hour", id: "Bauran listrik jam ini" };
    const one = (name: string, what: Text, url: string, x: { data?: unknown; error: boolean }, at: string | null): Line => ({ name, what, url, ok: x.data ? true : x.error ? false : null, at });
    return [
      ...(haz.data?.feeds.map((f, i) => feed(f, [{ en: "Earthquakes in the past week", id: "Gempa sepekan terakhir" }, { en: "Floods, fires, cyclones, droughts", id: "Banjir, kebakaran, siklon, kekeringan" }, { en: "Storms and volcanoes", id: "Badai dan gunung api" }][i] ?? grid)) ?? []),
      one("NOAA GFS", { en: "Heat map of the planet, new every 6 hours", id: "Peta panas bumi, baru tiap 6 jam" }, "https://www.nco.ncep.noaa.gov/pmb/products/gfs/", heat, heat.data?.valid ?? null),
      { name: "MET Norway", what: { en: "Weather at each site", id: "Cuaca di tiap lokasi" }, url: "https://api.met.no", ok: true, at: null },
      ...(cloud.data?.providers.map((p): Line => ({ name: p.name, what: { en: "Service status", id: "Status layanan" }, url: p.url, ok: p.state !== "unknown", at: p.at ?? cloud.data!.at })) ?? []),
      one(t("Trade press, nine feeds", "Media industri, sembilan sumber"), { en: "News about sites and operators", id: "Berita tentang lokasi dan operator" }, "https://www.datacenterdynamics.com", news, news.data?.at ?? null),
      ...(grids.data?.feeds.map((f) => feed(f, grid)) ?? []),
    ];
  }, [grids.data, haz.data, cloud.data, heat, news, t]);
  const up = lines.filter((l) => l.ok).length, busy = !grids.data || !haz.data || !cloud.data;
  const basis = (["reported", "analyst", "mapped", "model"] as Basis[]).map((b) => ({ b, n: meta.basis[b] ?? 0 })), sized = basis.reduce((a, x) => a + x.n, 0);
  const grades = (["A", "B", "C", "D"] as Grade[]).map((g) => ({ g, n: meta.grade[g] }));
  const cite = `Mucoffa, A. (2026). Aquarius: an atlas of the world's data centers. ${SITE_URL}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cite);
      useApp.getState().say(t("Citation copied", "Kutipan disalin"));
    } catch {
      /* papan klip bisa dilarang peramban */
    }
  };

  return (
    <div className={page.page}>
      <header className={page.top}>
        <h1>{t("Where every number comes from", "Dari mana semua angkanya")}</h1>
        <p>{t("Data centers are quiet about what they use. This atlas joins what is published with what can be measured from outside, and always shows which is which.", "Data center jarang terbuka soal pemakaiannya. Atlas ini menggabungkan yang diumumkan dengan yang bisa diukur dari luar, dan selalu menunjukkan mana yang mana.")}</p>
      </header>

      <ul className={css.marks}>
        <li>
          <Src kind="live" />
          <strong>{t("Live", "Langsung")}</strong>
          <p>{t("Read from a public feed minutes ago. Anything older than six hours is dropped.", "Dibaca dari sumber publik beberapa menit lalu. Yang lebih tua dari enam jam tidak ditampilkan.")}</p>
        </li>
        <li>
          <Src kind="reported" />
          <strong>{t("Reported", "Dilaporkan")}</strong>
          <p>{t("Published by an operator, a regulator or a statistics office.", "Diumumkan operator, regulator, atau lembaga statistik.")}</p>
        </li>
        <li>
          <Src kind="estimated" />
          <strong>{t("Estimated", "Perkiraan")}</strong>
          <p>{t("Calculated by an analyst or by our own model, with a range.", "Dihitung analis atau model kami sendiri, lengkap dengan rentangnya.")}</p>
        </li>
      </ul>

      <section className={css.part}>
        <h2>
          {t("Feeds answering right now", "Sumber yang sedang menjawab")}
          <span>{busy ? t("Checking", "Memeriksa") : t(`${up} of ${lines.length}`, `${up} dari ${lines.length}`)}</span>
        </h2>
        <ul className={css.feeds} aria-busy={busy}>
          {lines.map((l) => (
            <li key={l.name + l.url} data-ok={l.ok ?? undefined}>
              <span className={css.dot} role="img" aria-label={l.ok ? t("Answering", "Menjawab") : l.ok === false ? t("Silent", "Tidak menjawab") : t("Checking", "Memeriksa")} />
              <a href={l.url} target="_blank" rel="noreferrer">
                {l.name}
              </a>
              <small>{t(l.what)}</small>
              <em>{l.ok === false ? t("silent", "tidak menjawab") : l.at ? ago(l.at, lang) : l.ok ? t("on demand", "saat dibuka") : ""}</em>
            </li>
          ))}
        </ul>
      </section>

      <section className={css.part}>
        <h2>{t("How sure we are", "Seberapa yakin")}</h2>
        <div className={css.two}>
          <div>
            <h3>{t(`Where the power figure comes from, ${int(sized)} running sites`, `Asal angka daya, ${int(sized, "id")} lokasi yang berjalan`)}</h3>
            <Rows rows={basis.map((x) => ({ key: x.b, name: t(BASIS[x.b].name), n: x.n, note: t(BASIS[x.b].note) }))} total={sized} />
          </div>
          <div>
            <h3>{t("How well each site is documented", "Seberapa lengkap bukti tiap lokasi")}</h3>
            <Rows rows={grades.map((x) => ({ key: x.g, name: `${x.g}. ${t(GRADE[x.g].name)}`, n: x.n, note: t(GRADE[x.g].note) }))} total={meta.sites} />
          </div>
        </div>
        <p className={css.para}>
          {t(
            `Few sites publish their power, but the few that do are the giants: ${Math.round((meta.mwKnown / meta.mw) * 100)}% of all megawatts in the atlas are published or analyst sized. The total comes to ${join(power(meta.mw))} of computing (range ${join(power(meta.mwLo))} to ${join(power(meta.mwHi))}) and ${join(energy(meta.gwh[1]))} a year. The International Energy Agency counts 485 TWh for the whole world in 2025. Most of the gap lies in China and Japan, where few buildings are on the map.`,
            `Sedikit lokasi yang mengumumkan dayanya, tetapi yang sedikit itu justru yang raksasa: ${Math.round((meta.mwKnown / meta.mw) * 100)}% dari semua megawatt di atlas berasal dari pengumuman atau hitungan analis. Totalnya ${join(power(meta.mw, "id"))} komputasi (rentang ${join(power(meta.mwLo, "id"))} sampai ${join(power(meta.mwHi, "id"))}) dan ${join(energy(meta.gwh[1], "id"))} setahun. International Energy Agency menghitung 485 TWh untuk seluruh dunia pada 2025. Sebagian besar selisihnya ada di Tiongkok dan Jepang, karena gedungnya masih sedikit yang terpetakan.`,
          )}
        </p>
      </section>

      <Against rows={checked} />

      <section className={css.part}>
        <h2>{t("How the estimates are made", "Cara menghitung perkiraannya")}</h2>
        <div className={css.methods}>
          {METHODS.map((m, i) => (
            <article key={i}>
              <h3>{t(m.name)}</h3>
              <code>{t(m.rule)}</code>
              <p>{t(m.text)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={css.part}>
        <h2>{t("Datasets", "Kumpulan data")}</h2>
        <ul className={css.sets}>
          {SETS.map((s) => (
            <li key={s.name}>
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.name}
              </a>
              <p>{t(s.use)}</p>
              <span>{t(s.when)}</span>
              <span>{s.terms}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={css.part}>
        <h2>{t("What is still missing", "Yang masih kurang")}</h2>
        <ul className={css.gaps}>
          {GAPS.map((g, i) => (
            <li key={i}>{t(g)}</li>
          ))}
        </ul>
      </section>

      <section className={css.part}>
        <h2>{t("Use it, cite it, fix it", "Pakai, kutip, perbaiki")}</h2>
        <blockquote className={css.cite}>{cite}</blockquote>
        <div className={css.actions}>
          <button type="button" className="btn" data-solid="" onClick={copy}>
            {t("Copy the citation", "Salin kutipannya")}
          </button>
          <a className="btn" href={`${REPO_URL}/issues/new`} target="_blank" rel="noreferrer">
            {t("Report a mistake", "Laporkan kesalahan")}
          </a>
          <a className="btn" href={`${REPO_URL}/blob/main/docs/METODE.md`} target="_blank" rel="noreferrer">
            {t("Read the full method", "Baca metode lengkapnya")}
          </a>
        </div>
        <p className={css.para}>{t(`Site list updated ${dateText(meta.asOf)}. World grid average ${int(meta.world.ci)} g CO₂ per kWh (${meta.world.y}).`, `Daftar lokasi diperbarui ${dateText(meta.asOf, "id")}. Rata-rata jaringan listrik dunia ${int(meta.world.ci, "id")} g CO₂ per kWh (${meta.world.y}).`)}</p>
      </section>
    </div>
  );
}

export type Checked = Pick<Country, "iso2" | "name" | "gwh" | "gwhLo" | "gwhHi"> & { ref: NonNullable<Country["ref"]> };

// Skala log dari 0,1 sampai 1.000 TWh.
const at = (twh: number) => `${(Math.max(0, Math.min(1, (Math.log10(Math.max(twh, 0.1)) + 1) / 4)) * 100).toFixed(2)}%`;
const TICKS = [1, 10, 100];

/** Total atlas disandingkan dengan angka yang diumumkan tiap negara. */
function Against({ rows }: { rows: Checked[] }) {
  const t = useT();
  const lang = useLang();
  const groups: [Text, Checked[]][] = [
    [{ en: "Used to set the load in our model", id: "Dipakai untuk menetapkan beban di model" }, rows.filter((r) => r.ref.fit)],
    [{ en: "Only checked", id: "Hanya untuk dicocokkan" }, rows.filter((r) => !r.ref.fit)],
  ];
  return (
    <section className={css.part} id="check">
      <h2>{t("Checked against published totals", "Dicocokkan dengan angka yang diumumkan")}</h2>
      <p className={css.para}>
        {t(
          `For ${rows.length} countries somebody else has counted the electricity data centers use: a statistics office, a grid operator or an analyst. Where the diamond sits far left of the bar, maps miss many buildings, and the published figure is the one to trust.`,
          `Untuk ${rows.length} negara, listrik data center sudah dihitung pihak lain: badan statistik, operator jaringan, atau analis. Kalau belah ketupatnya jauh di kiri garis tegak, berarti banyak gedung belum terpetakan, dan angka yang diumumkanlah yang sebaiknya dipakai.`,
        )}
      </p>
      <ul className={css.key}>
        <li>
          <i className={css.dia} />
          {t("Atlas, with its range", "Atlas, dengan rentangnya")}
        </li>
        <li>
          <i className={css.sq} />
          {t("Published", "Diumumkan")}
        </li>
      </ul>
      <div>
        <table className={css.against}>
          <thead>
            <tr>
              <th scope="col">{t("Country", "Negara")}</th>
              <th scope="col">
                <span className={css.axis} aria-hidden="true">
                  {TICKS.map((v) => (
                    <em key={v} style={{ left: at(v) }}>
                      {v}
                      {v === 100 && " TWh"}
                    </em>
                  ))}
                </span>
                <span className="sr">{t("Chart", "Grafik")}</span>
              </th>
              <th scope="col">Atlas</th>
              <th scope="col">{t("Published", "Diumumkan")}</th>
              <th scope="col">{t("By", "Oleh")}</th>
            </tr>
          </thead>
          {groups.map(([title, list], i) => (
            <tbody key={i}>
              <tr>
                <th scope="rowgroup" colSpan={5}>
                  {t(title)}
                </th>
              </tr>
              {list.map((c) => (
                <tr key={c.iso2}>
                  <th scope="row">
                    <a href={`/country/${c.iso2.toLowerCase()}`}>{countryName(c.iso2, c.name, lang)}</a>
                  </th>
                  <td>
                    <span className={css.track} aria-hidden="true">
                      {TICKS.map((v) => (
                        <u key={v} style={{ left: at(v) }} />
                      ))}
                      <b style={{ left: at(c.gwhLo / 1000), right: `calc(100% - ${at(c.gwhHi / 1000)})` }} />
                      <i className={css.sq} style={{ left: at(c.ref.twh) }} />
                      <i className={css.dia} style={{ left: at(c.gwh / 1000) }} />
                    </span>
                  </td>
                  <td>{join(energy(c.gwh, lang))}</td>
                  <td>
                    {twhOf(c.ref, lang)} <small>{c.ref.y}</small>
                  </td>
                  <td>
                    <a href={c.ref.url} target="_blank" rel="noreferrer">
                      {c.ref.by}
                    </a>
                    <small>
                      {t(KIND[c.ref.kind])}
                      {c.ref.note ? `. ${t(c.ref.note)}` : ""}
                    </small>
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}

function Rows({ rows, total }: { rows: { key: string; name: string; n: number; note: string }[]; total: number }) {
  const lang = useLang();
  return (
    <ul className={css.rows}>
      {rows.map((r) => (
        <li key={r.key}>
          <strong>{r.name}</strong>
          <span>
            {int(r.n, lang)} <small>{fixed((r.n / total) * 100, r.n / total < 0.1 ? 1 : 0, lang)}%</small>
          </span>
          <i>
            <b style={{ width: `${Math.max(0.6, (r.n / total) * 100)}%` }} />
          </i>
          <p>{r.note}</p>
        </li>
      ))}
    </ul>
  );
}
