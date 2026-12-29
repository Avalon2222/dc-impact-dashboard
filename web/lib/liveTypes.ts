import type { HazardEvent } from "./store";

export type LiveGrid = {
  id: string;
  name: string;
  place: { en: string; id: string };
  iso2: string;
  /** Kode negara bagian atau provinsi yang dilayani, kosong berarti seluruh negara. */
  states?: string[];
  lat: number;
  lon: number;
  ci: number;
  /** Lima kelompok sumber listrik dalam persen, urutannya sama dengan FUELS. */
  mix: number[];
  mw: number;
  at: string;
  source: string;
  url: string;
};
export type Feed = { name: string; ok: boolean; at: string | null; url: string };
export type GridsReply = { at: string; grids: LiveGrid[]; feeds: Feed[] };
export type HazardsReply = { at: string; events: HazardEvent[]; feeds: Feed[] };
export type CloudIncident = { title: string; region: string; since: string; url: string; lat?: number; lon?: number };
export type CloudProvider = { id: string; name: string; state: "ok" | "issue" | "unknown"; incidents: CloudIncident[]; url: string; at: string | null };
export type CloudReply = { at: string; providers: CloudProvider[] };
export type WeatherReply = {
  at: string;
  temp: number;
  rh: number;
  wb: number;
  wind: number;
  windDir: number;
  cloud: number;
  rain: number;
  hours: { t: string; temp: number; wb: number }[];
  source: string;
};
export type HeatMeta = { run: string; valid: string; source: string };
export type NewsReply = { at: string; items: { title: string; source: string; url: string; time: string; about: "place" | "operator" | "country" | "industry" }[] };
/** Perkiraan pemakaian semua lokasi pada jam ini. */
export type PulseReply = { at: string; sites: number; liveGrid: number; liveShare: number; mw: number; lps: number; tph: number; thirsty: { id: string; lps: number; wb: number }[] };
