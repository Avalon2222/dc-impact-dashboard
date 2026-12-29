"use client";
import { useCallback } from "react";
import { useApp } from "./store";

export type Lang = "en" | "id";
export type Text = string | { en: string; id: string };

export function pick(text: Text, lang: Lang): string {
  return typeof text === "string" ? text : text[lang];
}

/** `t("Power", "Daya")` atau `t({ en, id })`. */
export function useT() {
  const lang = useApp((s) => s.lang);
  return useCallback((en: Text, id?: string) => (id === undefined ? pick(en, lang) : lang === "id" ? id : (en as string)), [lang]);
}

export const useLang = () => useApp((s) => s.lang);
