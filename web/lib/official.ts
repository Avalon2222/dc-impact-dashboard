import { fixed, num } from "./format";
import type { Lang, Text } from "./text";
import type { Country, Official } from "./types";

/** Di bawah bagian ini, peta terbuka jelas melewatkan banyak lokasi dan total atlas terlalu rendah. */
export const THIN = 0.6;
export const coverage = (c: Pick<Country, "gwh" | "ref">): number | null => (c.ref ? c.gwh / 1000 / c.ref.twh : null);
export const thin = (c: Pick<Country, "gwh" | "ref">) => (coverage(c) ?? 1) < THIN;

export const KIND: Record<Official["kind"], Text> = {
  metered: { en: "Metered", id: "Diukur meteran" },
  official: { en: "Official estimate", id: "Perkiraan resmi" },
  analyst: { en: "Analyst estimate", id: "Perkiraan analis" },
};

export const twhOf = (r: Official, lang: Lang) => (r.lo && r.hi ? `${num(r.lo, lang, 3)} ${lang === "id" ? "sampai" : "to"} ${num(r.hi, lang, 3)} TWh` : `${num(r.twh, lang, 3)} TWh`);

/** Satu kalimat berisi angka yang diumumkan, tahunnya, dan siapa yang mengumumkan. */
export function officialLine(r: Official, lang: Lang): string {
  const share = r.share ? `${fixed(r.share, r.share % 1 ? 1 : 0, lang)}%` : null;
  return lang === "id" ? `Angka yang diumumkan untuk listriknya ${twhOf(r, lang)} pada ${r.y} (${r.by})${share ? `, atau ${share} dari pemakaian listrik negara itu` : ""}.` : `The published figure for their electricity is ${twhOf(r, lang)} in ${r.y} (${r.by})${share ? `, ${share} of all the country uses` : ""}.`;
}
