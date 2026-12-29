import { fixed, join, num, power } from "./format";
import type { Lang } from "./i18n";
import { pick } from "./i18n";
import { countryName } from "./labels";
import { LENS, powerT, rampAt, type LensId } from "./lenses";
import { riskWord } from "./model";
import type { Site } from "./types";

/** Nilai satu kampus menurut lensa yang aktif: teks singkat, posisi 0..1, dan warnanya. */
export function lensValue(s: Site, lens: LensId, lang: Lang): { text: string; t: number | null; color: string | null } {
  const ramp = LENS[lens].ramp;
  const paint = (t: number | null) => (t === null ? null : `rgb(${rampAt(ramp, t).join(",")})`);
  const none = lang === "id" ? "belum diketahui" : "not known";
  switch (lens) {
    case "water": {
      const t = s.water === null ? null : s.water / 100;
      return { text: s.water === null ? none : pick(riskWord(s.water), lang), t, color: paint(t) };
    }
    case "carbon": {
      const t = s.ci === null ? null : Math.min(1, s.ci / 800);
      return { text: s.ci === null ? none : `${num(s.ci, lang)} g`, t, color: paint(t) };
    }
    case "heat": {
      const t = s.wbx === null ? null : Math.max(0, Math.min(1, s.wbx / 28));
      return { text: s.wbx === null ? none : `${fixed(s.wbx, 1, lang)} °C`, t, color: paint(t) };
    }
    case "hazard": {
      const t = s.risk === null ? null : s.risk / 100;
      return { text: s.risk === null ? none : `${s.risk} / 100`, t, color: paint(t) };
    }
    default: {
      const v = s.status === "operating" ? s.mw : (s.plan ?? s.mw);
      const t = v === null ? null : powerT(v);
      const mark = s.mwBasis === "model" && s.status === "operating" ? "~" : "";
      return { text: v === null ? none : mark + join(power(v, lang)), t, color: paint(t === null ? null : 0.12 + t * 0.88) };
    }
  }
}

export const place = (s: { city: string; admin: string; country: string; iso2: string }, lang: Lang) => [s.city || s.admin, countryName(s.iso2, s.country, lang)].filter(Boolean).join(", ");
