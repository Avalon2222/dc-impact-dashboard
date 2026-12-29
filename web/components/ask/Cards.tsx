"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Card, Metric } from "@/lib/ask";
import type { Filter } from "@/lib/filter";
import { ago, carbon, energy, int, join, num, power, water } from "@/lib/format";
import { useLang, useT, type Lang } from "@/lib/i18n";
import { describe } from "@/lib/interpret";
import { RISK, STATUS, countryName } from "@/lib/labels";
import type { LensId } from "@/lib/lenses";
import { RISK_KEYS, riskWord } from "@/lib/model";
import { useApp } from "@/lib/store";
import type { Site } from "@/lib/types";
import { place } from "@/lib/value";
import { Arrow, Globe } from "../icons";
import { SiteRow } from "../ui";
import css from "./ask.module.css";

const LENS_OF: Partial<Record<string, LensId>> = { water: "water", drought: "water", m3: "water", ci: "carbon", heat: "heat", flood: "hazard", quake: "hazard", storm: "hazard", risk: "hazard" };
const LAYER: Partial<Record<string, string>> = { flood: "flood", quake: "quake", storm: "storm", heat: "year" };
export const lensOf = (f: Filter): LensId => (f.sort && LENS_OF[f.sort.key]) || "power";

/** Buka peta dengan saringan ini dan arahkan bola dunia ke sana. */
export function useShowOnGlobe() {
  const router = useRouter();
  return (f: Filter) => {
    const st = useApp.getState(), lens = lensOf(f);
    const layer = f.sort && LAYER[f.sort.key];
    if (window.location.pathname === "/atlas") {
      st.setLens(lens, layer);
      st.setFilter(f);
    } else {
      useApp.setState({ pending: { filter: f, lens, layer } });
      router.push("/atlas");
    }
  };
}

export function rankValue(v: number, unit: Metric, lang: Lang): string {
  switch (unit) {
    case "mw":
    case "plan":
      return join(power(v, lang));
    case "gwh":
      return join(energy(v, lang));
    case "m3":
      return join(water(v, lang));
    case "risk":
      return `${Math.round(v)} / 100`;
    case "ci":
      return `${int(v, lang)} g`;
    default:
      return int(v, lang);
  }
}

function Bars({ rows }: { rows: { key: string; label: string; v: number; text: string; href?: string }[] }) {
  const max = Math.max(...rows.map((r) => r.v), 1e-9);
  return (
    <ul className={css.bars}>
      {rows.map((r) => (
        <li key={r.key}>
          {r.href ? (
            <Link href={r.href} prefetch={false}>
              {r.label}
            </Link>
          ) : (
            <span>{r.label}</span>
          )}
          <strong>{r.text}</strong>
          <i>
            <b style={{ width: `${Math.max(1.5, (r.v / max) * 100)}%` }} />
          </i>
        </li>
      ))}
    </ul>
  );
}

export function CardView({ card, onGo }: { card: Card; onGo: () => void }) {
  const t = useT();
  const lang = useLang();
  const atlas = useApp((s) => s.atlas);
  const show = useShowOnGlobe();
  if (!atlas) return null;
  switch (card.kind) {
    case "sites": {
      const list = card.ids.map((i) => atlas.byId.get(i)).filter((s): s is Site => Boolean(s));
      return (
        <section className={css.card}>
          <h3>{describe(card.filter, lang, atlas).join(", ") || t("Data centers", "Data center")}</h3>
          <div onClick={onGo}>
            {list.slice(0, 5).map((s) => (
              <SiteRow key={s.id} site={s} lens={lensOf(card.filter)} right={right(s, card.filter, lang)} />
            ))}
          </div>
          <button type="button" className={css.more} onClick={() => (show(card.filter), onGo())}>
            <Globe size={17} />
            {t(`Show ${int(card.n)} on the globe`, `Tampilkan ${int(card.n, "id")} di peta`)}
          </button>
        </section>
      );
    }
    case "site": {
      const s = atlas.byId.get(card.id);
      if (!s) return null;
      const mw = s.status === "operating" ? s.mw : (s.plan ?? s.mw);
      return (
        <Link href={`/site/${s.id}`} prefetch={false} className={`${css.card} ${css.one}`} onClick={onGo}>
          <span>
            <strong>{s.name}</strong>
            <small>
              {place(s, lang)}, {t(STATUS[s.status]).toLowerCase()}
            </small>
          </span>
          <dl>
            <div>
              <dt>{s.status === "operating" ? t("Power", "Daya") : t("Planned", "Rencana")}</dt>
              <dd>{mw ? join(power(mw, lang)) : "–"}</dd>
            </div>
            <div>
              <dt>{t("Water a year", "Air setahun")}</dt>
              <dd>{s.m3 ? join(water(s.m3, lang)) : "–"}</dd>
            </div>
            <div>
              <dt>{t("Risk", "Risiko")}</dt>
              <dd>{s.risk === null ? "–" : `${s.risk} / 100`}</dd>
            </div>
          </dl>
          <Arrow size={18} />
        </Link>
      );
    }
    case "rank":
      return (
        <section className={css.card}>
          <h3>{t(card.title)}</h3>
          <Bars rows={card.rows.map((r) => ({ key: r.label, label: r.sub?.length === 2 ? countryName(r.sub, r.label, lang) : r.label, v: r.v, text: rankValue(r.v, card.unit, lang), href: r.href }))} />
          {card.note && <p className={css.note}>{t(card.note)}</p>}
        </section>
      );
    case "compare": {
      const list = card.ids.map((i) => atlas.byId.get(i)).filter((s): s is Site => Boolean(s));
      const rows: [string, (s: Site) => string][] = [
        [t("Power", "Daya"), (s) => (s.mw ? join(power(s.mw, lang)) : s.plan ? `${join(power(s.plan, lang))}*` : "–")],
        [t("Water a year", "Air setahun"), (s) => (s.m3 ? join(water(s.m3, lang)) : "–")],
        [t("Grid carbon", "Karbon listrik"), (s) => (s.ci ? `${int(s.ci, lang)} g` : "–")],
        [t("Risk", "Risiko"), (s) => (s.risk === null ? "–" : String(s.risk))],
      ];
      return (
        <section className={css.card}>
          <div className={css.scroll}>
            <table className={css.tbl}>
              <thead>
                <tr>
                  <td />
                  {list.map((s) => (
                    <th key={s.id} scope="col">
                      <Link href={`/site/${s.id}`} prefetch={false} onClick={onGo}>
                        {s.name}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([n, f]) => (
                  <tr key={n}>
                    <th scope="row">{n}</th>
                    {list.map((s) => (
                      <td key={s.id}>{f(s)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Link href={`/compare?ids=${card.ids.join("~")}`} prefetch={false} className={css.more} onClick={onGo}>
            {t("Open the full comparison", "Buka perbandingan lengkap")}
            <Arrow size={17} />
          </Link>
        </section>
      );
    }
    case "score": {
      const s = card.score;
      const worst = RISK_KEYS.filter((k) => s.risk[k] !== null).sort((a, b) => s.risk[b]! - s.risk[a]!)[0];
      return (
        <section className={css.card}>
          <h3>
            {s.place ? `${s.place.name}, ${countryName(s.place.iso2, s.place.country, lang)}` : `${s.lat.toFixed(2)}, ${s.lon.toFixed(2)}`}
            <span>{t(`${num(s.mw)} MW data center`, `Data center ${num(s.mw, "id")} MW`)}</span>
          </h3>
          <dl className={css.facts}>
            <div>
              <dt>{t("Combined risk", "Risiko gabungan")}</dt>
              <dd>{s.risk.total} / 100</dd>
            </div>
            <div>
              <dt>{t("Weakest point", "Titik terlemah")}</dt>
              <dd>
                {t(RISK[worst].name)}, {t(riskWord(s.risk[worst])).toLowerCase()}
              </dd>
            </div>
            <div>
              <dt>{t("Water a year", "Air setahun")}</dt>
              <dd>{join(water(s.foot.m3, lang))}</dd>
            </div>
            <div>
              <dt>{t("CO₂ a year", "CO₂ setahun")}</dt>
              <dd>{s.foot.kt === null ? "–" : join(carbon(s.foot.kt, lang))}</dd>
            </div>
          </dl>
          <Link href={`/siting?at=${s.lat.toFixed(3)},${s.lon.toFixed(3)}&mw=${s.mw}&cooling=${s.cooling}`} prefetch={false} className={css.more} onClick={onGo}>
            {t("Work on it in the siting studio", "Lanjutkan di studio lokasi")}
            <Arrow size={17} />
          </Link>
        </section>
      );
    }
    case "grids":
      return (
        <section className={css.card}>
          <h3>
            {t("Live grids, cleanest first", "Jaringan listrik, terbersih dulu")}
            <span>gCO₂e / kWh</span>
          </h3>
          <Bars rows={card.rows.map((r) => ({ key: t(r.place), label: t(r.place), v: r.ci, text: int(r.ci, lang) }))} />
        </section>
      );
    case "events":
      return (
        <section className={css.card}>
          <h3>{t("Active events near data centers", "Kejadian aktif di dekat data center")}</h3>
          <ul className={css.events}>
            {card.rows.map((e) => (
              <li key={e.id}>
                <a href={e.url} target="_blank" rel="noreferrer">
                  {e.title}
                </a>
                <span>
                  {e.sites ? t(`${int(e.sites)} sites within ${e.within} km, ${join(power(e.mw))}`, `${int(e.sites, "id")} lokasi dalam ${e.within} km, ${join(power(e.mw, "id"))}`) : t("No data center close by", "Tidak ada data center di dekatnya")}, {ago(e.time, lang)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      );
  }
}

/** Angka di ujung kanan mengikuti hal yang ditanyakan. */
function right(s: Site, f: Filter, lang: Lang) {
  const k = f.sort?.key;
  if (k === "gwh" && s.gwh) return <span className={css.val}>{join(energy(s.gwh, lang))}</span>;
  if (k === "m3" && s.m3) return <span className={css.val}>{join(water(s.m3, lang))}</span>;
  if (k && ["flood", "quake", "storm", "heat", "drought"].includes(k)) return <span className={css.val}>{riskWord(s[k as "flood"])[lang]}</span>;
  return undefined;
}
