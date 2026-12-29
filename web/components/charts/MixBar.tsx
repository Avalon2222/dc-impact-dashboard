"use client";
import { fixed } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n";
import { FUELS } from "@/lib/labels";
import css from "./charts.module.css";

/** Susunan sumber listrik: satu batang 100 persen dengan keterangan di bawahnya. */
export function MixBar({ mix, compact }: { mix: number[]; compact?: boolean }) {
  const t = useT();
  const lang = useLang();
  const sum = mix.reduce((a, b) => a + b, 0) || 1;
  const parts = FUELS.map((f, i) => ({ ...f, v: (mix[i] / sum) * 100 }));
  return (
    <div className={css.mix}>
      <div className={css.mixBar} role="img" aria-label={parts.filter((p) => p.v >= 0.5).map((p) => `${t(p.name)} ${Math.round(p.v)}%`).join(", ")}>
        {parts.map((p) => p.v >= 0.4 && <span key={p.id} title={`${t(p.name)}: ${fixed(p.v, 1, lang)}%`} style={{ flexGrow: p.v, background: `var(--mix-${p.id})` }} />)}
      </div>
      {!compact && (
        <ul className={css.mixKeys}>
          {parts.map((p) => (
            <li key={p.id} data-off={p.v < 0.05 || undefined}>
              <i style={{ background: `var(--mix-${p.id})` }} />
              <span>{t(p.name)}</span>
              <strong>{p.v < 0.05 ? "0" : fixed(p.v, p.v < 10 ? 1 : 0, lang)}%</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
