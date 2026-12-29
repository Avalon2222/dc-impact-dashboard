"use client";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n";
import { LENSES } from "@/lib/lenses";
import { useApp } from "@/lib/store";
import { LENS_ICON } from "../icons";
import { Legend } from "../Legend";
import css from "./atlas.module.css";

export function LensPanel() {
  const t = useT();
  const lens = useApp((s) => s.lens);
  const field = useApp((s) => s.field);
  const { setLens } = useApp.getState();
  const L = LENSES.find((l) => l.id === lens)!;
  const cur = L.fields.find((f) => f.id === field[lens]) ?? L.fields[0];

  // Di ponsel deretan lensanya bisa digeser. Yang aktif selalu dibawa ke tengah.
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = tabs.current, on = box?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (box && on && box.scrollWidth > box.clientWidth) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [lens]);

  return (
    <section className={css.lens} aria-label={t("Map lenses", "Lensa peta")}>
      <div className={css.lensTabs} role="group" ref={tabs}>
        {LENSES.map((l) => {
          const Icon = LENS_ICON[l.id];
          return (
            <button key={l.id} type="button" aria-pressed={l.id === lens} onClick={() => setLens(l.id)}>
              <Icon size={19} />
              <span>{t(l.name)}</span>
            </button>
          );
        })}
      </div>
      <div className={css.lensBody} key={lens} data-layers={L.fields.length > 1 || undefined}>
        <h2>{t(L.question)}</h2>
        <p>{t(L.about)}</p>
        <Legend lens={L} />
        {L.fields.length > 1 && (
          <div className="seg" role="group" aria-label={t("Layer", "Lapisan")}>
            {L.fields.map((f) => (
              <button key={f.id} type="button" aria-pressed={f.id === cur?.id} onClick={() => setLens(lens, f.id)}>
                {t(f.label)}
              </button>
            ))}
          </div>
        )}
        {cur && <p className={css.credit}>{t(cur.note)}</p>}
      </div>
    </section>
  );
}
