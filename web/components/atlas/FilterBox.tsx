"use client";
import { useMemo } from "react";
import type { Filter } from "@/lib/filter";
import { useT } from "@/lib/i18n";
import { SEG, STATUS } from "@/lib/labels";
import { useApp } from "@/lib/store";
import type { Segment, Status } from "@/lib/types";
import css from "./atlas.module.css";

const flip = <T,>(list: T[] | undefined, v: T): T[] | undefined => {
  const next = list?.includes(v) ? list.filter((x) => x !== v) : [...(list ?? []), v];
  return next.length ? next : undefined;
};

const SIZES = [0, 10, 50, 100, 500];

/** Saringan yang sama dipakai peta dan daftar data center. */
export function FilterBox({ filter, onChange }: { filter: Filter; onChange: (f: Filter) => void }) {
  const t = useT();
  const atlas = useApp((s) => s.atlas);
  const { countries, ops } = useMemo(() => {
    const c = new Map<string, number>();
    const o = new Map<string, number>();
    for (const s of atlas?.sites ?? []) {
      c.set(s.iso2, (c.get(s.iso2) ?? 0) + 1);
      if (s.op) o.set(s.op, (o.get(s.op) ?? 0) + 1);
    }
    return {
      countries: (atlas?.countries ?? []).map((x) => ({ ...x, n: c.get(x.iso2) ?? 0 })).sort((a, b) => a.name.localeCompare(b.name)),
      ops: [...o].filter(([, n]) => n > 1).sort((a, b) => a[0].localeCompare(b[0])),
    };
  }, [atlas]);
  const patch = (p: Partial<Filter>) => onChange({ ...filter, ...p });
  const min = filter.min?.mw ?? 0;

  return (
    <div className={css.filter}>
      <label>
        <span>{t("Country", "Negara")}</span>
        <select value={filter.iso2?.[0] ?? ""} onChange={(e) => patch({ iso2: e.target.value ? [e.target.value] : undefined, near: undefined })}>
          <option value="">{t("Everywhere", "Semua negara")}</option>
          {countries.map((c) => (
            <option key={c.iso2} value={c.iso2}>
              {c.name} ({c.n})
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>{t("Operator", "Operator")}</span>
        <select value={filter.ops?.[0] ?? ""} onChange={(e) => patch({ ops: e.target.value ? [e.target.value] : undefined })}>
          <option value="">{t("Every operator", "Semua operator")}</option>
          {ops.map(([o, n]) => (
            <option key={o} value={o}>
              {o} ({n})
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>{t("Status", "Status")}</legend>
        <div className={css.chips}>
          {(Object.keys(STATUS) as Status[]).map((s) => (
            <button key={s} type="button" className="btn" data-small="" aria-pressed={Boolean(filter.status?.includes(s))} onClick={() => patch({ status: flip(filter.status, s) })}>
              {t(STATUS[s])}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t("Type", "Jenis")}</legend>
        <div className={css.chips}>
          {(Object.keys(SEG) as Segment[]).map((s) => (
            <button key={s} type="button" className="btn" data-small="" aria-pressed={Boolean(filter.seg?.includes(s))} onClick={() => patch({ seg: flip(filter.seg, s) })}>
              {t(SEG[s])}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t("Smallest size", "Ukuran terkecil")}</legend>
        <div className={css.chips}>
          {SIZES.map((v) => (
            <button key={v} type="button" className="btn" data-small="" aria-pressed={min === v} onClick={() => patch({ min: { ...filter.min, mw: v || undefined } })}>
              {v ? `${v} MW` : t("Any", "Bebas")}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
