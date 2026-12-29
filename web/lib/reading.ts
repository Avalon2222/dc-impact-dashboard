import { carbon, energy, fixed, int, join, people, power, water } from "./format";
import type { Lang, Text } from "./i18n";
import { RISK, SEG, WATER_BLIND, countryName, inText } from "./labels";
import { RISK_KEYS, riskWord } from "./model";
import type { RiskKey, SiteDetail } from "./types";

export const WORLD_CI = 459;
/** Kebutuhan dasar 100 liter per orang per hari, batas atas pedoman WHO. */
const PERSON_WATER = 36.5;

/** Daya rata-rata yang ditarik peranti TI, dalam MW. */
export const itAverage = (d: Pick<SiteDetail, "foot">) => (d.foot ? d.foot.gwh[1] / 8.76 / d.foot.pue[1] : 0);

export function equivalents(d: SiteDetail, lang: Lang) {
  const id = lang === "id", f = d.foot, per = d.grid?.person;
  return {
    gwh: f && per ? (id ? `Setara listrik ${people((f.gwh[1] * 1e6) / per[1], lang)} orang di ${countryName(d.iso2, d.country, lang)}` : `As much as ${people((f.gwh[1] * 1e6) / per[1], lang)} people use in ${inText(d.iso2, d.country)}`) : null,
    m3: f?.m3 ? (id ? `Cukup untuk kebutuhan dasar ${people(f.m3[1] / PERSON_WATER, lang)} orang` : `Enough for the basic needs of ${people(f.m3[1] / PERSON_WATER, lang)} people`) : null,
    kt: f?.kt ? (id ? `Setara ${people((f.kt[1] * 1000) / 4.6, lang)} mobil selama setahun` : `The same as ${people((f.kt[1] * 1000) / 4.6, lang)} cars driven for a year`) : null,
  };
}

/** Penjelasan satu baris untuk setiap risiko, memakai angka aslinya. */
export function riskDetail(k: RiskKey, d: SiteDetail, lang: Lang): string {
  const e = d.env, id = lang === "id", n = (v: number | null | undefined, dp = 0) => (v === null || v === undefined ? "–" : fixed(v, dp, lang));
  const level = (v: number | null | undefined) => (v === null || v === undefined ? (id ? "tidak ada data" : "no data") : `${n(v, 1)} / 5`);
  const blind = WATER_BLIND[d.iso2] ? ` ${WATER_BLIND[d.iso2][lang]}` : "";
  switch (k) {
    case "water":
      return id ? `Indeks tekanan air ${level(e.ws)}. Makin tinggi, makin besar bagian air terbarukan yang sudah terpakai.${blind}` : `Water stress index ${level(e.ws)}. The higher it is, the more of the renewable supply is already spoken for.${blind}`;
    case "flood":
      return id ? `Banjir sungai ${level(e.rf)}, banjir rob ${level(e.cf)}.` : `River flooding ${level(e.rf)}, coastal flooding ${level(e.cf)}.`;
    case "heat":
      return id ? `Bola basah di bulan terpanas ${n(e.wbx, 1)} °C, rata-rata setahun ${n(e.wba, 1)} °C.` : `Wet bulb of ${n(e.wbx, 1)} °C in the hottest month, ${n(e.wba, 1)} °C over the year.`;
    case "quake": {
      const q = e.qmax, m = q ? (id ? ` Terbesar M${n(q[0], 1)} pada ${q[1].slice(0, 4)}, ${q[3]} km dari sini.` : ` The largest was M${n(q[0], 1)} in ${q[1].slice(0, 4)}, ${q[3]} km away.`) : "";
      return (id ? `${int(e.q5 ?? 0, lang)} gempa magnitudo 5 ke atas dalam 100 km sejak 1976.` : `${int(e.q5 ?? 0, lang)} earthquakes of magnitude 5 or more within 100 km since 1976.`) + m;
    }
    case "storm": {
      const c = e.cmax, m = c ? (id ? ` Terkuat ${c[0]} (${c[1]}), ${int(c[2] * 1.852, lang)} km/jam.` : ` The strongest was ${c[0]} (${c[1]}), ${int(c[2] * 1.852, lang)} km/h.`) : "";
      return (id ? `${int(e.c1 ?? 0, lang)} badai sekuat topan lewat dalam 100 km sejak 1980.` : `${int(e.c1 ?? 0, lang)} hurricane-strength storms within 100 km since 1980.`) + m;
    }
    case "drought":
      return id ? `Indeks risiko kekeringan ${level(e.dr)}.` : `Drought risk index ${level(e.dr)}.`;
  }
}

export function topRisk(d: Pick<SiteDetail, "risk">): RiskKey | null {
  let best: RiskKey | null = null;
  for (const k of RISK_KEYS) if (d.risk[k] !== null && (best === null || (d.risk[k] ?? 0) > (d.risk[best] ?? 0))) best = k;
  return best;
}

const pickText = (x: Text, lang: Lang) => (typeof x === "string" ? x : x[lang]);

/** Ringkasan beberapa kalimat yang disusun langsung dari data, tanpa model bahasa. */
export function reading(d: SiteDetail, lang: Lang): string[] {
  const id = lang === "id", out: string[] = [], f = d.foot;
  const seg = pickText(SEG[d.seg], lang).toLowerCase(), kind = seg.replace("ai ", "AI ").replace(" ai", " AI");
  const run = d.mw?.kind === "facility" ? (id ? "daya fasilitas" : "of facility power") : id ? "daya komputasi" : "of computing";
  if (d.status === "operating" && d.mw) {
    const v = join(power(d.mw.v, lang));
    out.push(
      d.mw.basis === "model"
        ? id
          ? `Kapasitas resminya tidak diumumkan. Dari ukuran bangunannya, tempat ini kemungkinan menjalankan sekitar ${v} ${run}.`
          : `Its capacity has not been published. Judging by the size of the buildings, it probably runs about ${v} ${run}.`
        : id
          ? `Tempat ini menjalankan sekitar ${v} ${run}.`
          : `About ${v} ${run} runs here today.`,
    );
  } else if (d.status !== "operating") {
    const p = d.plan ? join(power(d.plan.v, lang)) : null;
    const when = d.plan?.date ? d.plan.date.slice(0, 4) : d.year ? String(d.year) : null;
    out.push(
      d.status === "construction"
        ? id
          ? `Masih dibangun${p ? ` dengan rencana ${p}` : ""}${when ? ` pada ${when}` : ""}.`
          : `It is still being built${p ? `, with ${p} planned` : ""}${when ? ` by ${when}` : ""}.`
        : id
          ? `Masih berupa rencana${p ? ` sebesar ${p}` : ""}${when ? ` untuk ${when}` : ""}.`
          : `It is still a plan${p ? ` for ${p}` : ""}${when ? ` by ${when}` : ""}.`,
    );
  } else {
    out.push(id ? `Data center ${kind === "cloud" ? "cloud" : kind} ini beroperasi, tetapi kapasitas dan luas bangunannya belum diketahui, jadi listrik dan airnya tidak kami tebak.` : `This ${kind} data center is running, but neither its capacity nor its floor area is known, so we do not guess its power and water.`);
  }
  if (f && d.grid?.person)
    out.push(
      id
        ? `Dalam setahun itu berarti sekitar ${join(energy(f.gwh[1], lang))}, setara listrik ${people((f.gwh[1] * 1e6) / d.grid.person[1], lang)} orang di ${countryName(d.iso2, d.country, lang)}.`
        : `Over a year that means around ${join(energy(f.gwh[1], lang))}, as much electricity as ${people((f.gwh[1] * 1e6) / d.grid.person[1], lang)} people use in ${inText(d.iso2, d.country)}.`,
    );
  if (d.grid) {
    const r = d.grid.ci / WORLD_CI, area = d.grid.area ?? d.country, where = area !== d.country ? area : id ? countryName(d.iso2, area, lang) : inText(d.iso2, area);
    out.push(
      id
        ? `Listrik ${where} mengeluarkan ${int(d.grid.ci, lang)} g CO₂ per kWh, ${r > 1.1 ? "lebih kotor dari" : r < 0.9 ? "lebih bersih dari" : "kurang lebih sama dengan"} rata-rata dunia.`
        : `Power in ${where} emits ${int(d.grid.ci, lang)} g of CO₂ per kWh, ${r > 1.1 ? "dirtier than" : r < 0.9 ? "cleaner than" : "about the same as"} the world average.`,
    );
  }
  const k = topRisk(d), v = k ? d.risk[k] : null;
  if (k && v !== null && v >= 40) {
    const name = pickText(RISK[k].name, lang).toLowerCase(), w = pickText(riskWord(v), lang).toLowerCase();
    out.push(id ? `Yang paling perlu diwaspadai di sini adalah ${name}, dengan tingkat ${w}.` : `The risk to watch here is ${name}, rated ${w}.`);
  } else if (k) out.push(id ? "Tidak ada bahaya alam yang menonjol di lokasi ini." : "No single natural hazard stands out at this location.");
  return out;
}

export const headline = (d: SiteDetail, lang: Lang) => ({ water: d.foot?.m3 ? join(water(d.foot.m3[1], lang)) : null, carbon: d.foot?.kt ? join(carbon(d.foot.kt[1], lang)) : null });
