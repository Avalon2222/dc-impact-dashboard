import type { LiveGrid } from "./liveTypes";

/** Jaringan listrik langsung yang melayani sebuah lokasi, kalau ada. */
export const gridFor = (grids: LiveGrid[], s: { iso2: string; admin: string }) =>
  grids.find((g) => g.iso2 === s.iso2 && g.states?.includes(s.admin)) ?? grids.find((g) => g.iso2 === s.iso2 && !g.states);
