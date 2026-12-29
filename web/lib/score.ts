import type { Cooling, Env, Footprint } from "./model";
import type { Risk } from "./types";

export type Place = { name: string; iso2: string; admin: string; country: string; lat: number; lon: number; pop: number };

/** Penilaian satu titik untuk data center baru. */
export type Score = {
  lat: number;
  lon: number;
  mw: number;
  load: number;
  cooling: Cooling;
  place: (Place & { km: number }) | null;
  risk: Risk;
  env: Pick<Env, "ws" | "rf" | "cf" | "dr" | "q5" | "q7" | "c1" | "wba" | "wbx"> & { ws30: number | null; ws50: number | null };
  ci: number | null;
  /** Jarak ke titik pendaratan kabel laut terdekat, km. */
  cable: number | null;
  foot: Footprint;
  near: { n: number; mw: number; ids: string[] };
  saferThan: number;
  parts: { water: number; carbon: number; heat: number; hazard: number; cable: number };
};
