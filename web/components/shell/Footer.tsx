"use client";
import Link from "next/link";
import { dateText } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { AUTHOR, REPO_URL } from "@/lib/site";
import type { Text } from "@/lib/text";
import { Mark } from "../icons";
import css from "./footer.module.css";

export const CAUTION: Text = {
  en: "Map data © OpenStreetMap contributors. Figures marked with a diamond are estimates and should not be used on their own for investment or safety decisions.",
  id: "Data peta © kontributor OpenStreetMap. Angka bertanda belah ketupat adalah perkiraan, jadi jangan dipakai sendirian untuk keputusan investasi atau keselamatan.",
};

export function Footer({ asOf }: { asOf?: string }) {
  const t = useT();
  const lang = useLang();
  return (
    <footer className={css.foot}>
      <div className={css.in}>
        <p className={css.brand}>
          <Mark size={26} />
          Aquarius
        </p>
        <nav aria-label={t("More", "Lainnya")}>
          <Link href="/sources" prefetch={false}>{t("Sources and method", "Sumber dan metode")}</Link>
          <Link href="/developers" prefetch={false}>{t("Open data and API", "Data terbuka dan API")}</Link>
          <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
          <a href="https://dc-impact-dashboard.streamlit.app" target="_blank" rel="noreferrer">{t("Model lab", "Lab model")}</a>
        </nav>
        <p className={css.by}>
          {t("Made by", "Dibuat oleh")}{" "}
          <a className="link" href={AUTHOR.url} target="_blank" rel="noreferrer">
            {AUTHOR.name}
          </a>
          {asOf ? t(`. Site list updated ${dateText(asOf, lang)}.`, `. Daftar lokasi diperbarui ${dateText(asOf, lang)}.`) : "."}{" "}
          {t(CAUTION)}
        </p>
      </div>
    </footer>
  );
}
