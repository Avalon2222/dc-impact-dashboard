"use client";
import { useT } from "@/lib/i18n";
import { rampCss, type Lens } from "@/lib/lenses";
import css from "./ui.module.css";

export function Legend({ lens }: { lens: Lens }) {
  const t = useT();
  if (!lens.ticks.length)
    return (
      <p className={css.legendLine}>
        <span style={{ background: lens.ramp[2] }} />
        {t(lens.scale)}
      </p>
    );
  return (
    <figure className={css.legend}>
      <figcaption>{t(lens.scale)}</figcaption>
      <div className={css.legendBar} style={{ background: rampCss(lens.ramp) }} />
      <div className={css.legendTicks}>
        {lens.ticks.map((x, i) => (
          <span key={i}>{t(x)}</span>
        ))}
      </div>
    </figure>
  );
}
