"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { restore } from "@/lib/store";
import { Ask } from "../ask/Ask";
import { GlobeStage, isGlobeRoute } from "../GlobeStage";
import { CAUTION, Footer } from "./Footer";
import { Header } from "./Header";
import css from "./shell.module.css";

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const t = useT();
  const toast = useApp((s) => s.toast);
  const theme = useApp((s) => s.theme);
  const sunlit = useApp((s) => s.sunlit);
  const light = theme === "auto" ? sunlit : theme;

  useEffect(() => {
    const h = new Date().getHours();
    useApp.setState({ sunlit: h >= 6 && h < 18 ? "day" : "night" });
    restore();
  }, []);

  // Alamat lengkap ditulis di kepala lembar cetak.
  const address = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const write = () => {
      if (address.current) address.current.textContent = `aquarius.adammucoffa.com${window.location.pathname}${window.location.search}`;
    };
    window.addEventListener("beforeprint", write);
    return () => window.removeEventListener("beforeprint", write);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.light = light;
  }, [light]);

  return (
    <>
      <a href="#main" className={css.skip}>
        Skip to content
      </a>
      <Header />
      <GlobeStage light={light} />
      <main id="main" className={css.main} data-globe={isGlobeRoute(path) || undefined}>
        <p className="print-only">
          <strong>Aquarius</strong>
          <span ref={address}>aquarius.adammucoffa.com</span>
        </p>
        {children}
        {isGlobeRoute(path) && <p className="print-only" data-end="">{t(CAUTION)}</p>}
      </main>
      {!isGlobeRoute(path) && <Footer />}
      <Ask />
      <div className={css.toast} role="status" aria-live="polite" data-on={toast ? "" : undefined}>
        {toast}
      </div>
    </>
  );
}
