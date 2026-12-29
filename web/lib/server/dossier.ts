import "server-only";
import { carbon, energy, fixed, int, join, people, power, water } from "../format";
import { RISK, SEG, STATUS, WATER_BLIND, countryName } from "../labels";
import { RISK_KEYS, riskWord } from "../model";
import { WORLD_CI, equivalents, reading, riskDetail } from "../reading";
import { KIND, thin, twhOf } from "../official";
import type { Score } from "../score";
import type { Atlas } from "../atlas";
import { pick as tr, type Lang, type Text } from "../text";
import type { Country, Operator, Site, SiteDetail } from "../types";

/**
 * Bahan tulisan untuk model bahasa: kalimat yang angkanya sudah dibulatkan dan sudah diberi arti.
 * Model yang disodori angka mentah sering salah membaca skalanya.
 */
const low = (x: Text, lang: Lang) => tr(x, lang).toLowerCase();
const span = (v: number[], f: (n: number, lang: Lang) => { value: string; unit: string }, lang: Lang) => `${join(f(v[1], lang))} (${lang === "id" ? "rentang" : "range"} ${join(f(v[0], lang))} – ${join(f(v[2], lang))})`;
const versus = (ci: number, id: boolean) => {
  const r = ci / WORLD_CI;
  return r > 1.1 ? (id ? `${int((r - 1) * 100, "id")}% lebih kotor dari rata-rata dunia` : `${int((r - 1) * 100)}% dirtier than the world average`) : r < 0.9 ? (id ? `${int((1 - r) * 100, "id")}% lebih bersih dari rata-rata dunia` : `${int((1 - r) * 100)}% cleaner than the world average`) : id ? "kurang lebih sama dengan rata-rata dunia" : "about the same as the world average";
};
const stress = (ws: number, lang: Lang) => `${low(riskWord(Math.min(100, ws * 20)), lang)} (${fixed(ws, 1, lang)} / 5)`;

function risks(risk: SiteDetail["risk"], lang: Lang, detail?: (k: (typeof RISK_KEYS)[number]) => string): string[] {
  const id = lang === "id";
  const rows = RISK_KEYS.filter((k) => risk[k] !== null).sort((a, b) => risk[b]! - risk[a]!);
  const big = rows.filter((k) => risk[k]! >= 40), rest = rows.filter((k) => risk[k]! < 40);
  return [
    ...big.map((k) => `${id ? "Risiko" : "Risk"}, ${low(RISK[k].name, lang)}: ${low(riskWord(risk[k]), lang)}. ${detail?.(k) ?? ""}`),
    rest.length ? `${id ? "Risiko yang rendah, bukan masalah di sini" : "Low risks, not a concern here"}: ${rest.map((k) => low(RISK[k].name, lang)).join(", ")}.` : "",
  ];
}

export function siteLines(d: SiteDetail, lang: Lang): string {
  const id = lang === "id", f = d.foot, e = d.env, eq = equivalents(d, lang), place = [d.city, d.admin].filter(Boolean).join(", ");
  return [
    `${id ? "Nama" : "Name"}: ${d.name}. ${d.op ? `Operator: ${d.op}. ` : ""}${id ? "Jenis" : "Type"}: ${tr(SEG[d.seg], lang)}. Status: ${tr(STATUS[d.status], lang)}. ${id ? "Lokasi" : "Location"}: ${place}, ${id ? countryName(d.iso2, d.country, lang) : d.country}.`,
    ...reading(d, lang).slice(0, 1),
    d.mw ? `${id ? "Asal angka daya" : "Where the power figure comes from"}: ${{ reported: id ? "diumumkan" : "published", analyst: id ? "perkiraan analis Epoch AI dari citra satelit dan izin" : "an analyst estimate by Epoch AI from satellite images and permits", mapped: id ? "ditandai pemeta di OpenStreetMap" : "tagged by mappers on OpenStreetMap", model: id ? "perkiraan kami dari ukuran bangunan, bisa meleset jauh" : "our own estimate from building size, which can be far off" }[d.mw.basis]}.` : "",
    d.plan ? `${id ? "Rencana saat selesai" : "Planned at full build"}: ${join(power(d.plan.v, lang))}${d.plan.date ? ` (${d.plan.date.slice(0, 4)})` : ""}.` : "",
    f ? `${id ? "Listrik setahun" : "Electricity a year"}: ${span(f.gwh, energy, lang)}, ${id ? "perkiraan" : "estimated"}. ${eq.gwh ?? ""}.` : "",
    f?.m3 ? `${id ? "Air untuk pendinginan setahun" : "Cooling water a year"}: ${span(f.m3, water, lang)}, ${id ? "perkiraan" : "estimated"}. ${eq.m3 ?? ""}.` : "",
    f?.kt ? `CO₂ ${id ? "setahun" : "a year"}: ${span(f.kt, carbon, lang)}, ${id ? "perkiraan" : "estimated"}.` : "",
    f ? `${id ? "Efisiensi" : "Efficiency"}: PUE ${fixed(f.pue[1], 2, lang)} (${id ? "listrik total dibagi listrik komputer" : "total power divided by computing power"}, ${f.pueBasis === "reported" ? (id ? "dilaporkan" : "published") : id ? "perkiraan" : "estimated"})${f.wue ? `, ${fixed(f.wue[1], 2, lang)} L ${id ? "air per kWh" : "of water per kWh"} (${f.wueBasis === "reported" ? (id ? "dilaporkan" : "published") : id ? "perkiraan" : "estimated"})` : ""}.` : "",
    d.grid ? `${id ? "Jaringan listrik" : "Grid"} (${d.grid.area ?? d.country}): ${int(d.grid.ci, lang)} g CO₂/kWh, ${versus(d.grid.ci, id)}.` : "",
    ...risks(d.risk, lang, (k) => riskDetail(k, d, lang)),
    typeof e.ws === "number" && typeof e.ws50 === "number" ? `${id ? "Tekanan air di sini sekarang" : "Water stress here today"} ${stress(e.ws, lang)}, ${id ? "proyeksi 2050" : "projected for 2050"} ${stress(e.ws50, lang)}.` : "",
    e.p25 ? `${id ? "Penduduk dalam radius 25 km" : "People living within 25 km"}: ${people(e.p25, lang)}.` : "",
    d.epoch?.pemakai?.length ? `${id ? "Pemakai yang diketahui" : "Known users"}: ${d.epoch.pemakai.join(", ")}.` : "",
  ].filter(Boolean).join("\n");
}

const siteRow = (s: Site, lang: Lang) => `${s.name} (${[s.city || s.admin, s.country].filter(Boolean).join(", ")}): ${s.mw ? `${s.mwBasis === "model" ? (lang === "id" ? "sekitar " : "about ") : ""}${join(power(s.mw, lang))}` : s.plan ? `${join(power(s.plan, lang))} ${lang === "id" ? "direncanakan" : "planned"}` : "–"}, ${lang === "id" ? "tekanan air" : "water stress"} ${low(riskWord(s.water), lang)}`;
const biggest = (l: Site[], lang: Lang) => [...l].filter((s) => s.mw || s.plan).sort((a, b) => (b.mw ?? 0) - (a.mw ?? 0) || (b.plan ?? 0) - (a.plan ?? 0)).slice(0, 5).map((s) => siteRow(s, lang)).join("; ");

export function countryLines(c: Country, atlas: Atlas, lang: Lang): string {
  const id = lang === "id", mine = atlas.sites.filter((s) => s.iso2 === c.iso2), share = c.grid?.twh ? (c.gwh / 1000 / c.grid.twh) * 100 : null;
  const top = c.ops[0], build = mine.filter((s) => s.status !== "operating").sort((a, b) => (b.plan ?? 0) - (a.plan ?? 0)).slice(0, 4);
  return [
    `${id ? "Negara" : "Country"}: ${id ? countryName(c.iso2, c.name, lang) : c.name}.`,
    `${id ? "Lokasi" : "Sites"}: ${int(c.n, lang)} (${int(c.operating, lang)} ${id ? "beroperasi" : "operating"}, ${int(c.construction, lang)} ${id ? "dibangun" : "under construction"}, ${int(c.planned, lang)} ${id ? "direncanakan" : "planned"}).`,
    c.mw ? `${id ? "Daya komputasi yang berjalan" : "Computing power running"}: ${id ? "sekitar" : "about"} ${join(power(c.mw, lang))} (${id ? "rentang" : "range"} ${join(power(c.mwLo, lang))} – ${join(power(c.mwHi, lang))}), ${c.mwKnown < c.mw / 2 ? (id ? "sebagian besar perkiraan" : "mostly estimated") : id ? "sebagian perkiraan" : "partly estimated"}.` : "",
    c.plan ? `${id ? "Tambahan yang direncanakan atau dibangun" : "More that is planned or being built"}: ${join(power(c.plan, lang))}${c.mw ? `, ${fixed(c.plan / c.mw, 1, lang)} ${id ? "kali yang berjalan sekarang" : "times what runs today"}` : ""}.` : "",
    c.ref ? `${id ? "Listrik semua data center di negara ini dalam setahun" : "Electricity all data centers in this country use in a year"}: ${twhOf(c.ref, lang)} ${id ? "pada" : "in"} ${c.ref.y}, ${low(KIND[c.ref.kind], lang)} ${id ? "oleh" : "by"} ${c.ref.by}${c.ref.share ? `, ${fixed(c.ref.share, 1, lang)}% ${id ? "dari pemakaian listrik nasional" : "of all electricity used in the country"}` : ""}.${thin(c) ? (id ? " Atlas ini baru memetakan sebagian kecil lokasinya, jadi angka daya dan jumlah lokasi di atas jauh lebih kecil dari kenyataan. Katakan itu dengan jelas." : " This atlas has mapped only a small part of the sites, so the power and site counts above are far smaller than reality. Say so plainly.") : ` ${id ? "Hitungan atlas sendiri" : "The atlas's own estimate"}: ${span([c.gwhLo, c.gwh, c.gwhHi], energy, lang)}.`}` : "",
    !c.ref && c.gwh ? `${id ? "Listrik data center setahun" : "Data center electricity a year"}: ${id ? "sekitar" : "about"} ${join(energy(c.gwh, lang))}${share ? `, ${fixed(share, share < 10 ? 1 : 0, lang)}% ${id ? "dari pemakaian listrik nasional" : "of all electricity used in the country"}` : ""}.` : "",
    c.grid ? `${id ? "Jaringan listrik" : "Grid"}: ${int(c.grid.ci, lang)} g CO₂/kWh, ${versus(c.grid.ci, id)}.` : "",
    `${id ? "Lokasi di daerah dengan tekanan air tinggi atau ekstrem" : "Sites where water stress is high or extreme"}: ${int(c.stressed, lang)} ${id ? "dari" : "of"} ${int(c.n, lang)}.${WATER_BLIND[c.iso2] ? ` ${WATER_BLIND[c.iso2][lang]}` : ""}`,
    c.risk !== null ? `${id ? "Risiko gabungan rata-rata" : "Average combined risk"}: ${low(riskWord(c.risk), lang)}.` : "",
    top ? `${id ? "Operator dengan lokasi terbanyak" : "Operators with the most sites"}: ${c.ops.slice(0, 4).map(([n, k]) => `${n} (${k})`).join(", ")}.` : "",
    `${id ? "Yang terbesar" : "The largest"}: ${biggest(mine, lang)}.`,
    build.length ? `${id ? "Yang sedang datang" : "On the way"}: ${build.map((s) => `${s.name}${s.plan ? ` (${join(power(s.plan, lang))})` : ""}`).join("; ")}.` : "",
  ].filter(Boolean).join("\n");
}

export function operatorLines(o: Operator, atlas: Atlas, lang: Lang): string {
  const id = lang === "id", mine = atlas.sites.filter((s) => s.op === o.name), first = o.countries[0];
  const nm = (n: string) => atlas.countries.find((c) => c.iso2 === n)?.name ?? n;
  const last = o.reports.length ? Math.max(...o.reports.map((r) => r.y)) : null, rep = o.reports.filter((r) => r.y === last);
  const mean = (k: "pue" | "wue") => {
    const v = rep.flatMap((r) => (typeof r[k] === "number" ? [{ v: r[k]!, w: r.label }] : [])).sort((a, b) => a.v - b.v);
    return v.length ? { lo: v[0], hi: v[v.length - 1], n: v.length } : null;
  };
  const p = mean("pue"), w = mean("wue");
  return [
    `Operator: ${o.name}. ${id ? "Jenis" : "Type"}: ${tr(SEG[o.seg], lang)}.`,
    `${id ? "Lokasi" : "Sites"}: ${int(o.n, lang)} ${id ? "di" : "in"} ${int(o.nCountries, lang)} ${id ? "negara" : o.nCountries === 1 ? "country" : "countries"}. ${first ? `${id ? "Terbanyak di" : "Most are in"} ${o.countries.slice(0, 4).map(([c, n]) => `${nm(c)} (${n})`).join(", ")}.` : ""}`,
    o.mw ? `${id ? "Daya komputasi yang berjalan" : "Computing power running"}: ${id ? "sekitar" : "about"} ${join(power(o.mw, lang))}${o.mwKnown < o.mw * 0.6 ? (id ? ", sebagian besar perkiraan dari ukuran bangunan" : ", mostly estimated from building size") : ""}.` : "",
    o.plan ? `${id ? "Direncanakan atau sedang dibangun" : "Planned or being built"}: ${join(power(o.plan, lang))}.` : "",
    `${id ? "Lokasi di daerah dengan tekanan air tinggi atau ekstrem" : "Sites where water stress is high or extreme"}: ${int(o.stressed, lang)} ${id ? "dari" : "of"} ${int(o.n, lang)}.`,
    o.risk !== null ? `${id ? "Risiko gabungan rata-rata" : "Average combined risk"}: ${low(riskWord(o.risk), lang)}.` : "",
    p ? `${id ? "PUE yang dilaporkan sendiri" : "Its own published PUE"} (${id ? "listrik total dibagi listrik komputer, 1 berarti sempurna" : "total power divided by computing power, 1 is perfect"}), ${last}: ${id ? "terbaik" : "best"} ${fixed(p.lo.v, 2, lang)} (${p.lo.w}), ${id ? "terburuk" : "worst"} ${fixed(p.hi.v, 2, lang)} (${p.hi.w}).` : id ? "Operator ini tidak menerbitkan angka efisiensi per lokasi yang kami punya." : "We hold no published efficiency figures per site for this operator.",
    w ? `${id ? "Air per kWh yang dilaporkan sendiri" : "Its own published water per kWh"}, ${last}: ${id ? "terhemat" : "lowest"} ${fixed(w.lo.v, 2, lang)} L (${w.lo.w}), ${id ? "terboros" : "highest"} ${fixed(w.hi.v, 2, lang)} L (${w.hi.w}).` : "",
    `${id ? "Yang terbesar" : "The largest"}: ${biggest(mine, lang)}.`,
  ].filter(Boolean).join("\n");
}

/** `others` berisi penilaian yang sama dengan pendingin lain, supaya saran desainnya punya angka. */
export function placeLines(s: Score, mw: number, cooling: string, lang: Lang, others: Score[] = []): string {
  const id = lang === "id", COOL = { evaporative: { en: "evaporative (uses water)", id: "evaporatif (memakai air)" }, hybrid: { en: "hybrid (water only on hot days)", id: "hibrida (air hanya di hari panas)" }, dry: { en: "dry (almost no water, more power)", id: "kering (hampir tanpa air, listrik lebih banyak)" } } as Record<string, { en: string; id: string }>, c = COOL[cooling] ?? cooling;
  const total = s.risk.total ?? 50, r = (s.ci ?? WORLD_CI) / WORLD_CI, worst = RISK_KEYS.filter((k) => s.risk[k] !== null).sort((a, b) => s.risk[b]! - s.risk[a]!);
  const fit = total >= 60 ? (id ? "kurang cocok" : "a poor fit") : total >= 40 ? (id ? "bisa, dengan kompromi" : "workable, with compromises") : id ? "cocok" : "a good fit";
  const blind = s.place ? WATER_BLIND[s.place.iso2] : undefined;
  const calm = worst.filter((k) => s.risk[k]! < 25 && !(k === "water" && blind)).map((k) => low(RISK[k].name, lang));
  const good = [r < 0.7 ? (id ? "listriknya jauh lebih bersih dari rata-rata dunia" : "its power is much cleaner than the world average") : "", calm.length >= 3 ? (id ? `hampir bebas dari ${calm.join(", ")}` : `almost no exposure to ${calm.join(", ")}`) : "", (s.cable ?? 1e9) < 60 ? (id ? "dekat dengan kabel laut" : "it is close to submarine cables") : "", s.near.n > 15 ? (id ? `sudah ada ${s.near.n} data center lain di sekitarnya, jadi ekosistemnya terbentuk` : `${s.near.n} other data centers nearby, so the ecosystem exists`) : ""].filter(Boolean)[0];
  return [
    `${id ? "Lokasi" : "Place"}: ${s.place ? `${s.place.km > 5 ? `${int(s.place.km, lang)} km ${id ? "dari" : "from"} ` : ""}${s.place.name}, ${id ? countryName(s.place.iso2, s.place.country, lang) : s.place.country}` : `${fixed(s.lat, 2, lang)}, ${fixed(s.lon, 2, lang)}`}.`,
    `${id ? "Rencana" : "Plan"}: ${join(power(mw, lang))} ${id ? "daya komputasi, pendinginan" : "of computing, cooling"} ${tr(c, lang)}.`,
    `${id ? "Risiko gabungan" : "Combined risk"}: ${low(riskWord(s.risk.total), lang)}. ${s.saferThan < 50 ? (id ? `${100 - s.saferThan}% data center yang sudah ada berdiri di tempat yang lebih aman.` : `${100 - s.saferThan}% of existing data centers stand in safer places.`) : id ? `Lebih aman dari ${s.saferThan}% data center yang sudah ada.` : `Safer than ${s.saferThan}% of existing data centers.`}`,
    `${id ? "Kesimpulan penilaian kami" : "Our verdict"}: ${fit}.`,
    `${id ? "Alasan terkuat yang mendukung" : "Strongest point in favor"}: ${good ?? (id ? "tidak ada yang menonjol" : "nothing stands out")}.`,
    worst[0] ? `${id ? "Alasan terkuat yang memberatkan" : "Strongest point against"}: ${low(RISK[worst[0]].name, lang)}, ${low(riskWord(s.risk[worst[0]]), lang)}.` : "",
    ...risks(s.risk, lang),
    blind ? blind[lang] : "",
    typeof s.env.ws === "number" && typeof s.env.ws50 === "number" ? `${id ? "Tekanan air sekarang" : "Water stress today"} ${stress(s.env.ws, lang)}, ${id ? "proyeksi 2050" : "projected for 2050"} ${stress(s.env.ws50, lang)}.` : "",
    typeof s.env.wbx === "number" ? `${id ? "Suhu bola basah bulan terpanas" : "Wet-bulb temperature of the hottest month"}: ${fixed(s.env.wbx, 1, lang)} °C. ${s.env.wbx > 24 ? (id ? "Iklimnya lembap dan panas, pendinginan pasif sulit." : "The climate is hot and humid, so free cooling is rare.") : s.env.wbx < 17 ? (id ? "Udaranya sejuk, cocok untuk pendinginan tanpa mesin." : "The air is cool enough for free cooling most of the year.") : ""}` : "",
    s.env.q5 ? `${id ? "Gempa magnitudo 5 ke atas dalam 100 km sejak 1976" : "Earthquakes of magnitude 5 and up within 100 km since 1976"}: ${int(s.env.q5, lang)}.` : "",
    s.ci ? `${id ? "Jaringan listrik" : "Grid"}: ${int(s.ci, lang)} g CO₂/kWh, ${versus(s.ci, id)}.` : "",
    `${id ? "Dalam setahun" : "Over a year"}: ${join(energy(s.foot.gwh, lang))}, ${join(water(s.foot.m3 ?? 0, lang))} ${id ? "air" : "of water"}, ${join(carbon(s.foot.kt ?? 0, lang))} CO₂.`,
    ...others.map((o) => `${id ? "Kalau pendinginnya" : "With cooling"} ${tr(COOL[o.cooling], lang)}: ${join(energy(o.foot.gwh, lang))}, ${join(water(o.foot.m3 ?? 0, lang))} ${id ? "air" : "of water"} ${id ? "setahun" : "a year"}.`),
    s.cable ? `${id ? "Titik pendaratan kabel laut terdekat" : "Nearest submarine cable landing"}: ${int(s.cable, lang)} km.` : "",
    `${id ? "Data center lain dalam 100 km" : "Other data centers within 100 km"}: ${int(s.near.n, lang)}.`,
  ].filter(Boolean).join("\n");
}
