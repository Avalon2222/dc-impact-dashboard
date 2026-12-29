"use client";
import { useMemo, useState } from "react";
import { getEngine } from "@/lib/globe/engine";
import { isEmpty, sortSites, totals } from "@/lib/filter";
import { energy, int, join, power, water } from "@/lib/format";
import { useLang, useT, type Text } from "@/lib/i18n";
import { describe } from "@/lib/interpret";
import type { SortKey } from "@/lib/filter";
import type { LensId } from "@/lib/lenses";
import { useApp } from "@/lib/store";
import { Close, Filter as FilterIcon } from "../icons";
import { Empty, Loading, SiteRow } from "../ui";
import { FilterBox } from "./FilterBox";
import css from "./atlas.module.css";

/** Urutan daftar untuk tiap lensa, dan kalimat yang menyebutkannya. */
const ORDER: Record<LensId, { key: SortKey; name: Text }> = {
  power: { key: "mw", name: { en: "Largest first", id: "Dari yang terbesar" } },
  water: { key: "water", name: { en: "Most water stress first", id: "Dari yang airnya paling diperebutkan" } },
  carbon: { key: "ci", name: { en: "Dirtiest grid first, per kWh", id: "Dari listrik paling kotor, per kWh" } },
  heat: { key: "wbx", name: { en: "Hottest first, average of the hottest month", id: "Dari yang terpanas, rata-rata bulan terpanas" } },
  hazard: { key: "risk", name: { en: "Highest risk first", id: "Dari risiko tertinggi" } },
  network: { key: "mw", name: { en: "Largest first", id: "Dari yang terbesar" } },
};

export function InView() {
  const t = useT();
  const lang = useLang();
  const lens = useApp((s) => s.lens);
  const atlas = useApp((s) => s.atlas);
  const failed = useApp((s) => s.failed);
  const visible = useApp((s) => s.visible);
  const inView = useApp((s) => s.inView);
  const watch = useApp((s) => s.watch);
  const filter = useApp((s) => s.filter);
  const { setFilter } = useApp.getState();
  const [tab, setTab] = useState<"view" | "watch">("view");
  const [filtering, setFiltering] = useState(false);

  const list = useMemo(() => (tab === "watch" ? (atlas?.sites ?? []).filter((s) => watch.includes(s.id)) : (inView ?? visible)), [tab, atlas, watch, inView, visible]);
  const sum = useMemo(() => totals(list), [list]);
  const top = useMemo(() => sortSites(list, ORDER[lens].key, "desc").slice(0, 40), [list, lens]);
  // Batang daya dibanding yang terbesar di daftar, dengan skala lurus dari nol.
  const byPower = lens === "power" || lens === "network";
  const most = Math.max(1, ...top.map((s) => s.mw ?? 0));
  const hover = (id: string | null) => {
    const s = id ? atlas?.byId.get(id) : null;
    getEngine().focus(s ?? null);
  };
  const active = !isEmpty(filter);

  return (
    <section className={css.view} aria-label={t("Data centers in view", "Data center yang terlihat")}>
      <div className={css.viewHead}>
        <div className="seg" role="group">
          <button type="button" aria-pressed={tab === "view"} onClick={() => setTab("view")}>
            {t("In view", "Terlihat")}
          </button>
          <button type="button" aria-pressed={tab === "watch"} onClick={() => setTab("watch")}>
            {t("Watching", "Dipantau")} {watch.length > 0 && watch.length}
          </button>
        </div>
        <button type="button" className="btn" data-small="" aria-expanded={filtering} aria-pressed={active && !filtering ? true : undefined} onClick={() => setFiltering(!filtering)}>
          {filtering ? <Close size={16} /> : <FilterIcon size={16} />}
          {filtering ? t("Done", "Selesai") : t("Filter", "Saring")}
        </button>
      </div>

      {filtering ? (
        <div className={css.scroll}>
          <FilterBox filter={filter} onChange={setFilter} />
          {active && (
            <button type="button" className={`btn ${css.clear}`} onClick={() => setFilter({})}>
              {t("Clear all filters", "Hapus semua saringan")}
            </button>
          )}
        </div>
      ) : (
        <>
          <p className={css.count}>
            <strong>{int(sum.n, lang)}</strong> {tab === "watch" ? t("on your watchlist", "di daftar pantauan") : active ? t("match and are in view", "cocok dan terlihat") : t("data centers in view", "data center terlihat")}
          </p>
          <dl className={css.sums}>
            <div>
              <dt>{t("Power", "Daya")}</dt>
              <dd>{join(power(sum.mw, lang))}</dd>
            </div>
            <div>
              <dt>{t("Electricity a year", "Listrik setahun")}</dt>
              <dd>{join(energy(sum.gwh, lang))}</dd>
            </div>
            <div>
              <dt>{t("Water a year", "Air setahun")}</dt>
              <dd>{join(water(sum.m3, lang))}</dd>
            </div>
          </dl>
          {active && tab === "view" && (
            <button type="button" className={css.clearLine} onClick={() => setFilter({})}>
              <span>{describe({ ...filter, sort: undefined }, lang, atlas).join(", ") || t("Filtered", "Disaring")}</span>
              <Close size={15} />
              <span className="sr">{t("Clear filters", "Hapus saringan")}</span>
            </button>
          )}
          <div className={css.scroll} tabIndex={-1}>
            {!atlas && !failed && <Loading lines={8} />}
            {failed && <Empty>{t("The list could not be loaded. Check your connection and reload the page.", "Daftarnya gagal dimuat. Cek koneksi lalu muat ulang halaman.")}</Empty>}
            {atlas && !top.length && (
              <Empty>
                {tab === "watch"
                  ? t("Nothing here yet. Open a data center and press the star to keep an eye on it.", "Masih kosong. Buka satu data center lalu tekan bintang untuk memantaunya.")
                  : t("No data center in this part of the map. Turn the globe or loosen the filters.", "Tidak ada data center di bagian peta ini. Putar bola dunianya atau longgarkan saringan.")}
              </Empty>
            )}
            {top.length > 1 && <p className={css.order}>{t(ORDER[lens].name)}</p>}
            {top.map((s) => (
              <SiteRow key={s.id} site={s} lens={lens} onHover={hover} bar={byPower ? (s.mw ?? 0) / most : undefined} />
            ))}
            {list.length > top.length && <p className={css.more}>{t(`Showing the top ${top.length}. Zoom in to see the rest.`, `Menampilkan ${top.length} teratas. Perbesar peta untuk melihat sisanya.`)}</p>}
          </div>
        </>
      )}
    </section>
  );
}
