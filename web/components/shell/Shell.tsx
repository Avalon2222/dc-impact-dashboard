"use client";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp } from "@/lib/store";
import { restore } from "@/lib/store";
import { GlobeStage, isGlobeRoute } from "../GlobeStage";
import { Header } from "./Header";
import css from "./shell.module.css";

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const toast = useApp((s) => s.toast);
  const theme = useApp((s) => s.theme);
  const sunlit = useApp((s) => s.sunlit);
  const light = theme === "auto" ? sunlit : theme;

  useEffect(() => {
    const h = new Date().getHours();
    useApp.setState({ sunlit: h >= 6 && h < 18 ? "day" : "night" });
    restore();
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
        {children}
      </main>
      <div className={css.toast} role="status" aria-live="polite" data-on={toast ? "" : undefined}>
        {toast}
      </div>
    </>
  );
}
