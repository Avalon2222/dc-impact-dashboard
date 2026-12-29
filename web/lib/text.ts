export type Lang = "en" | "id";
export type Text = string | { en: string; id: string };

/** Terpisah dari `i18n.ts` supaya server juga bisa memakainya. */
export const pick = (text: Text, lang: Lang): string => (typeof text === "string" ? text : text[lang]);
