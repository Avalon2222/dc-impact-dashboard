import type { Lang } from "./text";

const SPACE = "[\\s\\u202f\\u00a0]";

/** Merapikan teks dari model bahasa: tanda kutip sumber, spasi aneh di angka, dan garis panjang. */
export function tidy(s: string, lang: Lang = "en") {
  return s
    .replace(/【[^】]*】/g, "")
    .replace(/ ?— ?/g, ", ")
    .replace(new RegExp(`(\\d)${SPACE}+%`, "g"), "$1%")
    .replace(/(\d)[\u202f\u00a0](?=\d{3}(?!\d))/g, `$1${lang === "id" ? "." : ","}`)
    .replace(/\bU[\u202f\u00a0]S\b/g, "US")
    .replace(/[\u202f\u00a0]/g, " ")
    .replace(/\u2011/g, "-");
}

// Kata terakhir beserta kata sebelumnya. Spasi sempit dianggap bagian dari kata, karena ia ada di tengah angka.
const LAST = /(?:【[^】]*|[^ \n]+[ \n]+(?:[—%][^ \n]*[ \n]*)?[^ \n]*|[^ \n]+)$/;

/** Versi mengalir: ujung teks ditahan dulu, supaya angka dan tanda yang terpotong di tengah tetap terbaca utuh. */
export function tidyStream(lang: Lang) {
  let held = "";
  return {
    push(s: string) {
      held += s;
      const at = held.search(LAST);
      if (at <= 0) return "";
      const ready = tidy(held.slice(0, at), lang);
      held = held.slice(at);
      return ready;
    },
    end() {
      const rest = tidy(held, lang);
      held = "";
      return rest;
    },
  };
}
