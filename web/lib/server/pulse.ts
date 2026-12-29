import type { LiveGrid, PulseReply } from "../liveTypes";
import { efficiency } from "../model";
import type { Site } from "../types";
import { atlasData } from "./data";
import { heatNow, sampleHeat } from "./gfs";
import { liveGrids } from "./grids";

/** Beban rata-rata yang dipakai untuk angka tahunan, lihat docs/METODE.md. */
export const LOAD = 0.62;

export const gridFor = (grids: LiveGrid[], s: Pick<Site, "iso2" | "admin">) =>
  grids.find((g) => g.iso2 === s.iso2 && g.states?.includes(s.admin)) ?? grids.find((g) => g.iso2 === s.iso2 && !g.states);

/** Listrik, air, dan emisi semua lokasi pada jam ini: daya terpasang x cuaca sekarang x jaringan listrik sekarang. */
export async function pulseNow(): Promise<PulseReply> {
  const [atlas, heat, { grids }] = await Promise.all([atlasData(), heatNow(), liveGrids()]);
  let mw = 0, lps = 0, tph = 0, live = 0, counted = 0, mwLive = 0;
  const rows: { id: string; lps: number; wb: number }[] = [];
  for (const s of atlas.sites) {
    if (s.status !== "operating" || !s.mw) continue;
    const wb = sampleHeat(heat, "wb", s.lat, s.lon);
    const { pue, wue } = efficiency(wb, "evaporative", s.seg);
    const it = s.mw * LOAD, draw = it * pue;
    // WUE dalam liter per kWh peranti TI, jadi MW x 1000 x L/kWh / 3600 = liter per detik.
    const water = (it * 1000 * wue) / 3600;
    const g = gridFor(grids, s);
    counted++;
    if (g) {
      live++;
      mwLive += draw;
    }
    mw += draw;
    lps += water;
    tph += (draw * (g?.ci ?? s.ci ?? 459)) / 1000;
    rows.push({ id: s.id, lps: water, wb });
  }
  const r1 = (v: number) => Math.round(v * 10) / 10;
  return {
    at: heat.valid, sites: counted, liveGrid: live, liveShare: Math.round((mwLive / mw) * 100), mw: Math.round(mw), lps: Math.round(lps), tph: Math.round(tph),
    thirsty: rows.sort((a, b) => b.lps - a.lps).slice(0, 12).map((r) => ({ id: r.id, lps: r1(r.lps), wb: r1(r.wb) })),
  };
}
