"use client";
import { create } from "zustand";
import type { Atlas } from "./atlas";
import { runFilter, type Filter } from "./filter";
import type { Lang } from "./i18n";
import type { LensId } from "./lenses";
import type { Site } from "./types";

export type ThemePref = "auto" | "day" | "night";
export type Light = "day" | "night";

export type HazardEvent = {
  id: string;
  kind: "quake" | "cyclone" | "flood" | "fire" | "volcano" | "drought" | "storm";
  title: string;
  lat: number;
  lon: number;
  time: string;
  level: 1 | 2 | 3;
  mag?: number;
  url: string;
  source: string;
};

type State = {
  lang: Lang;
  theme: ThemePref;
  /** Siang atau malam menurut matahari di tempat yang sedang dibuka. */
  sunlit: Light;
  atlas: Atlas | null;
  failed: boolean;
  lens: LensId;
  field: Partial<Record<LensId, string>>;
  filter: Filter;
  visible: Site[];
  inView: Site[] | null;
  focus: string | null;
  hover: string | null;
  watch: string[];
  compare: string[];
  events: HazardEvent[];
  ask: { open: boolean; mode?: "find" | "chat"; seed?: string; about?: string };
  /** Saringan yang dititipkan halaman lain untuk dibuka di peta. */
  pending: { filter: Filter; lens: LensId; layer?: string } | null;
  toast: string | null;
};

type Actions = {
  set: (p: Partial<State>) => void;
  setLang: (l: Lang) => void;
  setTheme: (t: ThemePref) => void;
  setLens: (l: LensId, field?: string) => void;
  setFilter: (f: Filter) => void;
  patchFilter: (f: Partial<Filter>) => void;
  toggleWatch: (id: string) => void;
  toggleCompare: (id: string) => void;
  say: (m: string) => void;
};

const keep = (k: string, v: unknown) => {
  try {
    localStorage.setItem(`aquarius.${k}`, JSON.stringify(v));
  } catch {
    /* penyimpanan bisa dimatikan pengguna */
  }
};

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useApp = create<State & Actions>((set, get) => ({
  lang: "en",
  theme: "auto",
  sunlit: "night",
  atlas: null,
  failed: false,
  lens: "power",
  field: { heat: "live" },
  filter: {},
  visible: [],
  inView: null,
  focus: null,
  hover: null,
  watch: [],
  compare: [],
  events: [],
  ask: { open: false },
  pending: null,
  toast: null,
  set: (p) => set(p),
  setLang: (lang) => {
    keep("lang", lang);
    document.documentElement.lang = lang;
    set({ lang });
  },
  setTheme: (theme) => {
    keep("theme", theme);
    set({ theme });
  },
  setLens: (lens, field) => set((s) => ({ lens, field: field ? { ...s.field, [lens]: field } : s.field })),
  setFilter: (filter) => {
    const a = get().atlas;
    set({ filter, visible: a ? runFilter(a.sites, filter) : [] });
  },
  patchFilter: (p) => get().setFilter({ ...get().filter, ...p }),
  toggleWatch: (id) => {
    const has = get().watch.includes(id);
    const watch = has ? get().watch.filter((x) => x !== id) : [...get().watch, id];
    keep("watch", watch);
    set({ watch });
    get().say(has ? (get().lang === "id" ? "Dihapus dari pantauan" : "Removed from your watchlist") : get().lang === "id" ? "Masuk ke pantauan" : "Added to your watchlist");
  },
  toggleCompare: (id) => {
    const cur = get().compare;
    const has = cur.includes(id);
    if (!has && cur.length >= 4) {
      get().say(get().lang === "id" ? "Perbandingan maksimal empat lokasi" : "You can compare up to four sites");
      return;
    }
    const compare = has ? cur.filter((x) => x !== id) : [...cur, id];
    keep("compare", compare);
    set({ compare });
  },
  say: (toast) => {
    clearTimeout(toastTimer);
    set({ toast });
    toastTimer = setTimeout(() => set({ toast: null }), 2600);
  },
}));

let loading: Promise<Atlas> | null = null;

export function loadAtlas(): Promise<Atlas> {
  if (loading) return loading;
  loading = (async () => {
    const [{ decodeAtlas }, r] = await Promise.all([import("./atlas"), fetch("/data/sites.json")]);
    if (!r.ok) throw new Error(`sites.json ${r.status}`);
    const atlas = decodeAtlas(await r.json());
    useApp.setState((s) => ({ atlas, failed: false, visible: runFilter(atlas.sites, s.filter) }));
    return atlas;
  })().catch((e) => {
    loading = null;
    useApp.setState({ failed: true });
    throw e;
  });
  return loading;
}

/** Ambil pilihan yang tersimpan di peranti ini. Dipanggil sekali setelah halaman hidup. */
export function restore() {
  const read = <T,>(k: string): T | null => {
    try {
      const v = localStorage.getItem(`aquarius.${k}`);
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return null;
    }
  };
  const lang = read<Lang>("lang");
  const theme = read<ThemePref>("theme");
  const list = (k: string) => {
    const v = read<unknown>(k);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  };
  useApp.setState({
    ...(lang === "id" || lang === "en" ? { lang } : {}),
    ...(theme ? { theme } : {}),
    watch: list("watch"),
    compare: list("compare").slice(0, 4),
  });
  if (lang) document.documentElement.lang = lang;
}
