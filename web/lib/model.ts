import type { Risk, RiskKey, Segment } from "./types";

/**
 * Rumus yang sama dengan scripts/atlas/perkaya.py, supaya lokasi buatan pengguna
 * bisa dibandingkan langsung dengan 3.700 lokasi yang ada.
 */
export const RISK_WEIGHTS: Record<RiskKey, number> = { water: 0.3, flood: 0.2, heat: 0.15, quake: 0.15, storm: 0.1, drought: 0.1 };
export const RISK_KEYS = Object.keys(RISK_WEIGHTS) as RiskKey[];

export type Env = {
  ws: number | null;
  ws30?: number | null;
  ws50?: number | null;
  sv?: number | null;
  rf: number | null;
  cf: number | null;
  dr: number | null;
  q5: number;
  q7: number;
  c1: number;
  wba: number | null;
  wbx: number | null;
  tba?: number | null;
};

const c01 = (v: number) => Math.max(0, Math.min(1, v));

export function riskOf(e: Env): Risk {
  const five = (v: number | null) => (v === null ? null : c01(v / 5));
  const flood = [e.rf, e.cf].filter((v): v is number => v !== null);
  const n: Record<RiskKey, number | null> = {
    water: five(e.ws),
    flood: flood.length ? five(Math.max(...flood)) : null,
    heat: e.wbx === null ? null : c01((e.wbx - 8) / 19),
    quake: Math.min(1, Math.log10(1 + e.q5) / 2.3 + 0.12 * Math.min(e.q7, 3)),
    storm: Math.min(1, Math.log10(1 + e.c1) / 1.5),
    drought: five(e.dr),
  };
  let sum = 0, w = 0, max = 0;
  for (const k of RISK_KEYS) {
    const v = n[k];
    if (v === null) continue;
    sum += v * RISK_WEIGHTS[k];
    w += RISK_WEIGHTS[k];
    max = Math.max(max, v);
  }
  const pct = (v: number | null) => (v === null ? null : Math.round(v * 100));
  return { water: pct(n.water), flood: pct(n.flood), heat: pct(n.heat), quake: pct(n.quake), storm: pct(n.storm), drought: pct(n.drought), total: Math.round((0.6 * (sum / w) + 0.4 * max) * 100) };
}

export type Cooling = "evaporative" | "hybrid" | "dry";

/** Bagian kapasitas yang rata-rata terpakai, sama dengan BEBAN di scripts/atlas/perkaya.py. */
export const LOAD: Record<Segment, number> = { cloud: 0.62, ai: 0.62, colo: 0.3, telecom: 0.3, other: 0.3 };
const SEGMENT_PUE: Record<Segment, number> = { cloud: 0.05, ai: 0.08, colo: 0.28, telecom: 0.45, other: 0.45 };

/** PUE dan WUE yang wajar untuk iklim setempat dan jenis pendinginnya. */
export function efficiency(wba: number | null, cooling: Cooling, seg: Segment = "cloud"): { pue: number; wue: number } {
  const wb = wba ?? 10;
  const base = 1.05 + 0.0098 * Math.max(wb, 0) + SEGMENT_PUE[seg];
  const wue = Math.min(Math.exp(0.176 * wb - 3.74), 4.5);
  // Pendingin kering menukar air dengan listrik: airnya hampir nol, listriknya naik mengikuti suhu.
  if (cooling === "dry") return { pue: base + 0.05 + 0.004 * Math.max(wb, 0), wue: 0.01 };
  if (cooling === "hybrid") return { pue: base + 0.02 + 0.0015 * Math.max(wb, 0), wue: wue * 0.35 };
  return { pue: base, wue };
}

/** Bola basah dari suhu (°C) dan kelembapan (%), rumus Stull 2011. */
export function wetBulb(t: number, rh: number): number {
  const h = Math.max(1, Math.min(100, rh));
  return t * Math.atan(0.151977 * Math.sqrt(h + 8.313659)) + Math.atan(t + h) - Math.atan(h - 1.676331) + 0.00391838 * h ** 1.5 * Math.atan(0.023101 * h) - 4.686035;
}

export type Footprint = { itMw: number; pue: number; wue: number; gwh: number; m3: number; kt: number | null };

export function footprint(itMw: number, load: number, pue: number, wue: number, ci: number | null): Footprint {
  const it = itMw * load * 8.76; // GWh per tahun di peranti TI
  const gwh = it * pue;
  return { itMw, pue, wue, gwh, m3: it * 1000 * wue, kt: ci === null ? null : (gwh * ci) / 1000 };
}

export const riskWord = (v: number | null) =>
  v === null
    ? { en: "No data", id: "Tanpa data" }
    : v >= 80
      ? { en: "Extreme", id: "Ekstrem" }
      : v >= 60
        ? { en: "High", id: "Tinggi" }
        : v >= 40
          ? { en: "Elevated", id: "Sedang tinggi" }
          : v >= 20
            ? { en: "Moderate", id: "Sedang" }
            : { en: "Low", id: "Rendah" };
