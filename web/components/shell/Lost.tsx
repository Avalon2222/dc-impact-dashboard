"use client";
import Link from "next/link";
import { useT } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import css from "./page.module.css";

/** Halaman yang tidak ada, atau yang gagal digambar. */
export function Lost({ kind, retry }: { kind: "missing" | "broken"; retry?: () => void }) {
  const t = useT();
  return (
    <div className={css.lost}>
      <h1>{kind === "missing" ? t("Nothing stands here", "Tidak ada apa-apa di sini") : t("This page stopped working", "Halaman ini berhenti bekerja")}</h1>
      <p>
        {kind === "missing"
          ? t("The page you asked for does not exist. The site may have been renamed or merged with a neighbor.", "Halaman yang kamu buka tidak ada. Mungkin lokasinya sudah berganti nama atau digabung dengan tetangganya.")
          : t("Something went wrong while drawing it. Trying again usually helps.", "Ada yang salah saat menggambarnya. Biasanya cukup dicoba lagi.")}
      </p>
      <div>
        {retry && (
          <button type="button" className="btn" data-solid="" onClick={retry}>
            {t("Try again", "Coba lagi")}
          </button>
        )}
        <Link href="/atlas" prefetch={false} className="btn" data-solid={retry ? undefined : ""}>
          {t("Open the atlas", "Buka atlas")}
        </Link>
        <button type="button" className="btn" onClick={() => useApp.setState((s) => ({ ask: { ...s.ask, open: true, mode: "find" } }))}>
          {t("Search", "Cari")}
        </button>
      </div>
    </div>
  );
}
