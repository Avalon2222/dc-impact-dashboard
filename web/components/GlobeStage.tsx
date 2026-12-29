"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getEngine } from "@/lib/globe/engine";
import { useT } from "@/lib/i18n";
import { loadAtlas, useApp, type Light } from "@/lib/store";
import css from "./globe.module.css";

const GLOBE = ["/atlas", "/site", "/country", "/operator", "/siting"];
export const isGlobeRoute = (p: string) => p === "/" || GLOBE.some((g) => p === g || p.startsWith(`${g}/`));

/** Bola dunia di belakang semua halaman peta. Dibuat sekali lalu dipakai terus. */
export function GlobeStage({ light }: { light: Light }) {
  const t = useT();
  const path = usePathname();
  const show = isGlobeRoute(path);
  const el = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState(show);
  const [state, setState] = useState<"wait" | "ready" | "failed">("wait");
  const [drawn, setDrawn] = useState(false);
  const lang = useApp((s) => s.lang);
  const lens = useApp((s) => s.lens);
  const field = useApp((s) => s.field[s.lens]);
  const visible = useApp((s) => s.visible);
  const events = useApp((s) => s.events);

  if (show && !wanted) setWanted(true);

  useEffect(() => {
    if (!wanted || !el.current) return;
    const e = getEngine();
    const phone = window.innerWidth < 760;
    e.mount(el.current, {
      lang: useApp.getState().lang,
      light: document.documentElement.dataset.light as Light,
      calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      view: { center: [108, 14], zoom: phone ? 0.9 : 1.7, pitch: 0 },
    })
      .then(() => {
        setState("ready");
        return e.land();
      })
      .then(() => setDrawn(true))
      .catch(() => setState("failed"));
    loadAtlas().catch(() => {});
  }, [wanted]);

  useEffect(() => {
    if (state !== "ready") return;
    getEngine().setSites(visible);
  }, [visible, state]);
  useEffect(() => {
    if (state === "ready") getEngine().setLens(lens, field);
  }, [lens, field, state]);
  useEffect(() => {
    if (state === "ready") getEngine().setLang(lang);
  }, [lang, state]);
  useEffect(() => {
    if (state === "ready") getEngine().setLight(light);
  }, [light, state]);
  useEffect(() => {
    if (state === "ready") getEngine().setEvents(events);
  }, [events, state]);
  useEffect(() => {
    if (state !== "ready") return;
    getEngine().setLive(show);
    if (show) requestAnimationFrame(() => getEngine().map.resize());
  }, [show, state]);

  if (!wanted) return null;
  return (
    <div className={css.stage} data-at={path.split("/")[1] || "home"} data-hidden={!show || undefined} data-ready={(state === "ready" && drawn) || undefined}>
      <div ref={el} className={css.map} role="application" aria-label={t("Interactive globe of data centers", "Bola dunia interaktif berisi data center")} />
      {state === "failed" && (
        <p className={css.fail}>
          {t("This device could not start the 3D map. Every site is still listed under Data centers.", "Peranti ini tidak bisa menjalankan peta 3D. Semua lokasi tetap ada di halaman Data center.")}
        </p>
      )}
    </div>
  );
}
