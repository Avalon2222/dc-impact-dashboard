"use client";
import { useCallback } from "react";
import { useApp } from "./store";
import { pick, type Lang, type Text } from "./text";

export { pick, type Lang, type Text };

/** `t("Power", "Daya")` atau `t({ en, id })`. */
export function useT() {
  const lang = useApp((s) => s.lang);
  return useCallback((en: Text, id?: string) => (id === undefined ? pick(en, lang) : lang === "id" ? id : (en as string)), [lang]);
}

export const useLang = () => useApp((s) => s.lang);
