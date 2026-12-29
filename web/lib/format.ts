import type { Lang } from "./i18n";

const loc = (lang: Lang) => (lang === "id" ? "id-ID" : "en-US");

/** Angka dengan tiga angka penting, supaya tidak memberi kesan ketelitian palsu. */
export function num(v: number, lang: Lang = "en", sig = 3): string {
  if (!Number.isFinite(v)) return "–";
  const a = Math.abs(v);
  if (a >= 1000) {
    const p = 10 ** Math.max(0, Math.floor(Math.log10(a)) + 1 - Math.max(sig, 3));
    return (Math.round(v / p) * p).toLocaleString(loc(lang), { maximumFractionDigits: 0 });
  }
  const d = a === 0 ? 0 : Math.max(0, Math.min(3, sig - 1 - Math.floor(Math.log10(a))));
  return v.toLocaleString(loc(lang), { maximumFractionDigits: d });
}

export const int = (v: number, lang: Lang = "en") => Math.round(v).toLocaleString(loc(lang));
export const fixed = (v: number, d: number, lang: Lang = "en") => v.toLocaleString(loc(lang), { minimumFractionDigits: d, maximumFractionDigits: d });

export type Qty = { value: string; unit: string };
const q = (value: string, unit: string): Qty => ({ value, unit });

export function power(mw: number, lang: Lang = "en"): Qty {
  return mw >= 1000 ? q(num(mw / 1000, lang), "GW") : q(num(mw, lang, mw < 10 ? 2 : 3), "MW");
}

export function energy(gwh: number, lang: Lang = "en"): Qty {
  return gwh >= 1000 ? q(num(gwh / 1000, lang), "TWh") : q(num(gwh, lang), "GWh");
}

/** Air: meter kubik ke liter dengan sebutan yang gampang dibayangkan. */
export function water(m3: number, lang: Lang = "en"): Qty {
  const l = m3 * 1000;
  const id = lang === "id";
  if (l >= 1e12) return q(num(l / 1e12, lang), id ? "triliun L" : "trillion L");
  if (l >= 1e9) return q(num(l / 1e9, lang), id ? "miliar L" : "billion L");
  if (l >= 1e6) return q(num(l / 1e6, lang), id ? "juta L" : "million L");
  return q(num(l, lang), "L");
}

/** Emisi dari kiloton CO₂e. */
export function carbon(kt: number, lang: Lang = "en"): Qty {
  const id = lang === "id";
  if (kt >= 1000) return q(num(kt / 1000, lang), id ? "juta ton" : "million t");
  if (kt >= 1) return q(num(kt * 1000, lang), id ? "ton" : "t");
  return q(num(kt * 1000, lang), id ? "ton" : "t");
}

export function people(n: number, lang: Lang = "en"): string {
  const id = lang === "id";
  if (n >= 1e9) return `${num(n / 1e9, lang)} ${id ? "miliar" : "billion"}`;
  if (n >= 1e6) return `${num(n / 1e6, lang)} ${id ? "juta" : "million"}`;
  return num(n, lang, 2);
}

export const join = (x: Qty) => `${x.value} ${x.unit}`;

export function dateText(iso: string | null | undefined, lang: Lang = "en", opts?: Intl.DateTimeFormatOptions): string {
  if (!iso) return "";
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(lang === "id" ? "id-ID" : "en-GB", opts ?? { day: "numeric", month: "short", year: "numeric", timeZone: iso.length <= 10 ? "UTC" : undefined });
}

export function ago(iso: string | number | Date, lang: Lang = "en", now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  const id = lang === "id";
  if (s < 60) return id ? "baru saja" : "just now";
  const m = Math.round(s / 60);
  if (m < 60) return id ? `${m} menit lalu` : `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return id ? `${h} jam lalu` : `${h} h ago`;
  const d = Math.round(h / 24);
  return id ? `${d} hari lalu` : `${d} days ago`;
}
