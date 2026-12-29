"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { carbon, energy, fixed, int, join, num, people, power, water } from "@/lib/format";
import { useLang, useT, type Lang, type Text } from "@/lib/i18n";
import { GRADE, RISK, SEG, STATUS } from "@/lib/labels";
import { RISK_KEYS, riskWord } from "@/lib/model";
import { loadAtlas, useApp } from "@/lib/store";
import type { Building, SiteDetail } from "@/lib/types";
import { place } from "@/lib/value";
import { Brief } from "../brief/Brief";
import { Close, Plus, Search, Share } from "../icons";
import page from "../shell/page.module.css";
import { Src } from "../ui";
import css from "./compare.module.css";


type Row = { label: Text; note?: Text; v: (d: SiteDetail) => number | null; text: (v: number, lang: Lang) => string; low?: boolean; plain?: boolean; of?: number };
const en = (x: Text) => (typeof x === "string" ? x : x.en);
const mid = (r: readonly number[] | null | undefined) => (r ? r[1] : null);
const GROUPS: { name: Text; est?: boolean; rows: Row[] }[] = [
  {
    name: { en: "What it takes", id: "Yang dipakainya" },
    rows: [
      { label: { en: "Computing power today", id: "Daya komputasi hari ini" }, v: (d) => d.mw?.v ?? null, text: (v, l) => join(power(v, l)) },
      { label: { en: "Planned", id: "Rencana" }, v: (d) => d.plan?.v ?? null, text: (v, l) => join(power(v, l)) },
      { label: { en: "Electricity a year", id: "Listrik setahun" }, v: (d) => mid(d.foot?.gwh), text: (v, l) => join(energy(v, l)) },
      { label: { en: "Water a year", id: "Air setahun" }, v: (d) => mid(d.foot?.m3), text: (v, l) => join(water(v, l)) },
      { label: { en: "Carbon a year", id: "Karbon setahun" }, v: (d) => mid(d.foot?.kt), text: (v, l) => join(carbon(v, l)) },
    ],
  },
  {
    name: { en: "How well it runs", id: "Seberapa hemat" },
    rows: [
      { label: { en: "Energy overhead (PUE)", id: "Boros energi (PUE)" }, note: { en: "1.0 means every watt reaches the computers", id: "1,0 berarti semua listrik sampai ke komputernya" }, v: (d) => mid(d.foot?.pue), text: (v, l) => fixed(v, 2, l), low: true },
      { label: { en: "Water per kWh", id: "Air per kWh" }, v: (d) => mid(d.foot?.wue), text: (v, l) => `${fixed(v, 2, l)} L`, low: true },
      { label: { en: "Grid carbon per kWh", id: "Karbon listrik per kWh" }, v: (d) => d.grid?.ci ?? null, text: (v, l) => `${int(v, l)} g`, low: true },
    ],
  },
  {
    name: { en: "What threatens it", id: "Yang mengancamnya" },
    rows: [
      ...RISK_KEYS.map((k): Row => ({ label: RISK[k].name, v: (d) => d.risk[k], text: (v, l) => riskWord(v)[l], low: true, of: 100 })),
      { label: { en: "Water stress in 2050", id: "Tekanan air 2050" }, v: (d) => (d.env.ws50 == null ? null : (d.env.ws50 as number) * 20), text: (v, l) => riskWord(v)[l], low: true, of: 100 },
      { label: { en: "All risks together", id: "Semua risiko digabung" }, v: (d) => d.risk.total, text: (v) => `${Math.round(v)} / 100`, low: true, of: 100 },
    ],
  },
  {
    name: { en: "Around it", id: "Di sekitarnya" },
    rows: [
      { label: { en: "People within 25 km", id: "Penduduk dalam 25 km" }, v: (d) => (d.env.p25 as number | null | undefined) ?? null, text: (v, l) => people(v, l), plain: true },
      { label: { en: "Nearest cable landing", id: "Kabel laut terdekat" }, v: (d) => d.landing?.km ?? null, text: (v, l) => `${int(v, l)} km`, plain: true },
      { label: { en: "Building footprint", id: "Luas bangunan" }, v: (d) => d.area || null, text: (v, l) => `${num(v, l)} m²`, plain: true },
      { label: { en: "Opened", id: "Mulai beroperasi" }, v: (d) => d.year, text: (v) => String(v), plain: true },
    ],
  },
];

/** Sampai empat lokasi berdampingan, dengan denah bangunan pada skala yang sama. */
export function Compare() {
  const t = useT();
  const lang = useLang();
  const q = useSearchParams();
  const atlas = useApp((s) => s.atlas);
  const kept = useApp((s) => s.compare);
  const watch = useApp((s) => s.watch);
  const given = q.get("ids");
  const [ids, setIds] = useState<string[] | null>(() => given?.split("~").filter(Boolean).slice(0, 4) ?? null);
  const [got, setGot] = useState<Record<string, SiteDetail | "gone">>({});
  const mine = useMemo(() => ids ?? kept, [ids, kept]);

  useEffect(() => {
    loadAtlas().catch(() => {});
  }, []);
  // Tautan yang dibagikan mengisi pilihan di peranti ini juga.
  useEffect(() => {
    if (!ids) return;
    useApp.setState({ compare: ids });
    try {
      localStorage.setItem("aquarius.compare", JSON.stringify(ids));
    } catch {
      /* penyimpanan bisa dimatikan pengguna */
    }
  }, [ids]);
  useEffect(() => {
    window.history.replaceState(null, "", mine.length ? `/compare?ids=${mine.map(encodeURIComponent).join("~")}` : "/compare");
  }, [mine]);

  const asked = useRef(new Set<string>());
  useEffect(() => {
    for (const id of mine) {
      if (asked.current.has(id)) continue;
      asked.current.add(id);
      fetch(`/api/v1/sites/${encodeURIComponent(id)}`)
        .then(async (r) => {
          if (r.status === 404) return setGot((g) => ({ ...g, [id]: "gone" }));
          if (!r.ok) throw new Error(String(r.status));
          const d = (await r.json()) as SiteDetail;
          setGot((g) => ({ ...g, [id]: d }));
        })
        .catch(() => asked.current.delete(id));
    }
  }, [mine]);

  const list = mine.map((id) => got[id]).filter((d): d is SiteDetail => Boolean(d) && d !== "gone");
  const waiting = mine.filter((id) => !got[id]).length;
  const change = (next: string[]) => setIds(next);
  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      useApp.getState().say(t("Link copied", "Tautan disalin"));
    } catch {
      /* papan klip bisa dilarang peramban */
    }
  };

  const big = useMemo(() => {
    const live = atlas?.sites.filter((s) => s.status === "operating" && s.mw) ?? [];
    const top = (iso: string) => live.filter((s) => s.iso2 === iso).sort((a, b) => b.mw! - a.mw!)[0]?.id;
    const name = (r: RegExp) => live.filter((s) => r.test(s.name)).sort((a, b) => b.mw! - a.mw!)[0]?.id;
    return [
      { name: { en: "The four largest today", id: "Empat terbesar hari ini" }, ids: [...live].sort((a, b) => b.mw! - a.mw!).slice(0, 4).map((s) => s.id) },
      { name: { en: "Largest in Indonesia, Malaysia and Singapore", id: "Terbesar di Indonesia, Malaysia, dan Singapura" }, ids: [top("ID"), top("MY"), top("SG")] },
      { name: { en: "Desert, tundra and river: Phoenix, Luleå, The Dalles", id: "Gurun, kutub, dan sungai: Phoenix, Luleå, The Dalles" }, ids: [live.filter((s) => /phoenix|mesa|goodyear|chandler/i.test(s.city)).sort((a, b) => b.mw! - a.mw!)[0]?.id, name(/lule/i), name(/dalles/i)] },
    ].map((s) => ({ ...s, ids: s.ids.filter((x): x is string => Boolean(x)) })).filter((s) => s.ids.length > 1);
  }, [atlas]);

  const N = list.length;
  return (
    <div className={page.page}>
      <header className={page.top}>
        <h1>{t("Side by side", "Berdampingan")}</h1>
        <p>{t("Pick up to four data centers. The longest bar in a row is the highest of the group, and the campus plans share one scale.", "Pilih sampai empat data center. Batang terpanjang di tiap baris adalah yang tertinggi di antara mereka, dan semua denah digambar pada skala yang sama.")}</p>
      </header>
      <div className={css.bar}>
        {mine.length < 4 && <Adder taken={mine} onAdd={(id) => change([...mine, id])} />}
        {N > 1 && (
          <button type="button" className="btn" onClick={share}>
            <Share size={17} />
            {t("Copy link", "Salin tautan")}
          </button>
        )}
        {mine.length > 0 && (
          <button type="button" className="btn" onClick={() => change([])}>
            {t("Start over", "Mulai ulang")}
          </button>
        )}
      </div>

      {!mine.length && (
        <div className={css.start}>
          <h2>{t("Or start from one of these", "Atau mulai dari salah satu ini")}</h2>
          <ul>
            {watch.length > 1 && (
              <li>
                <button type="button" onClick={() => change(watch.slice(0, 4))}>
                  {t("Your watchlist", "Daftar pantauan Anda")}
                  <Plus size={18} />
                </button>
              </li>
            )}
            {big.map((s) => (
              <li key={s.ids.join()}>
                <button type="button" onClick={() => change(s.ids)}>
                  {t(s.name)}
                  <Plus size={18} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {mine.length > 0 && (
        <div className={css.scroll}>
          <div className={css.grid} style={{ "--n": Math.max(N + waiting, 1) } as React.CSSProperties} role="table" aria-label={t("Comparison", "Perbandingan")}>
            <div className={css.row} data-head="" role="row">
              <span role="columnheader" className={css.label}>
                <span className="sr">{t("Measure", "Ukuran")}</span>
              </span>
              {mine.map((id) => {
                const d = got[id];
                if (d === "gone") return null;
                return (
                  <div key={id} role="columnheader" className={css.who}>
                    {d ? (
                      <>
                        <Link href={`/site/${d.id}`} prefetch={false}>
                          {d.name}
                        </Link>
                        <span>{place(d, lang)}</span>
                        <span>{t(SEG[d.seg])}, {t(STATUS[d.status]).toLowerCase()}</span>
                      </>
                    ) : (
                      <span className={css.ghost} />
                    )}
                    <button type="button" onClick={() => change(mine.filter((x) => x !== id))} aria-label={t(`Remove ${d ? d.name : id}`, `Keluarkan ${d ? d.name : id}`)}>
                      <Close size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
            {N > 0 && (
              <div className={css.row} role="row">
                <span className={css.label} role="rowheader">
                  {t("From above", "Dari atas")}
                  <small>{t("Same scale for all", "Skalanya sama")}</small>
                </span>
                <Outlines list={list} />
              </div>
            )}
            {GROUPS.map((g) => (
              <div key={en(g.name)} className={css.group} role="rowgroup" aria-label={t(g.name)}>
                <div role="row">
                  <div role="rowheader">
                    <h2>{t(g.name)}</h2>
                  </div>
                </div>
                {g.rows.map((r) => {
                  const vals = list.map(r.v), known = vals.filter((v): v is number => v !== null);
                  if (!known.length) return null;
                  const max = Math.max(...known, 1e-9), min = Math.min(...known);
                  const top = r.low && known.length > 1 && known.filter((v) => r.text(v, "en") === r.text(min, "en") && v - min < 1.5).length === 1 ? min : null;
                  return (
                    <div key={en(r.label)} className={css.row} role="row">
                      <span className={css.label} role="rowheader">
                        {t(r.label)}
                        {r.note && <small>{t(r.note)}</small>}
                      </span>
                      {vals.map((v, i) => (
                        <span key={list[i].id} role="cell" className={css.val} data-best={(v !== null && v === top) || undefined}>
                          {v === null ? <span className="muted">{t("Not known", "Belum diketahui")}</span> : r.text(v, lang)}
                          {!r.plain && v !== null && (
                            <i>
                              <b style={{ width: `${Math.max(1.5, (v / (r.of ?? max)) * 100)}%` }} />
                            </i>
                          )}
                        </span>
                      ))}
                    </div>
                  );
                })}
              </div>
            ))}
            {N > 0 && (
              <div className={css.row} role="row">
                <span className={css.label} role="rowheader">
                  {t("How well documented", "Seberapa lengkap buktinya")}
                </span>
                {list.map((d) => (
                  <span key={d.id} role="cell" className={css.val}>
                    {d.grade}
                    <small>{t(GRADE[d.grade].name)}</small>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {N > 1 && (
        <>
          <Brief q={`ids=${list.map((d) => encodeURIComponent(d.id)).join("~")}`} title={{ en: "Which one is best placed?", id: "Mana yang paling siap ke depan?" }} what={{ en: "An AI weighs these sites against each other.", id: "AI menimbang lokasi-lokasi ini satu sama lain." }} />
          <p className={css.foot}>
            <Src kind="estimated" /> {t("Electricity, water, carbon, PUE and water per kWh are central estimates unless the operator publishes them. Each site page shows the full range. A check marks the lowest value where lower is better.", "Listrik, air, karbon, PUE, dan air per kWh adalah nilai tengah perkiraan, kecuali kalau operatornya mengumumkan. Rentang lengkapnya ada di halaman tiap lokasi. Tanda centang menunjukkan nilai terendah pada baris yang makin rendah makin baik.")}
          </p>
        </>
      )}
    </div>
  );
}

function Adder({ taken, onAdd }: { taken: string[]; onAdd: (id: string) => void }) {
  const t = useT();
  const lang = useLang();
  const atlas = useApp((s) => s.atlas);
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  const found = useMemo(() => {
    const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), words = fold(text).split(/\s+/).filter(Boolean);
    if (!words.length || !atlas) return [];
    return atlas.sites.filter((s) => !taken.includes(s.id) && words.every((w) => fold(`${s.name} ${s.op} ${s.city} ${s.admin} ${s.country}`).includes(w))).sort((a, b) => (b.mw ?? b.plan ?? 0) - (a.mw ?? a.plan ?? 0)).slice(0, 7);
  }, [text, atlas, taken]);
  const add = (id: string) => {
    onAdd(id);
    setText("");
    setAt(0);
  };
  return (
    <form
      className={css.add}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (found[at]) add(found[at].id);
      }}
    >
      <Search size={18} />
      <input
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setAt(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setAt((a) => Math.max(0, Math.min(found.length - 1, a + (e.key === "ArrowDown" ? 1 : -1))));
          } else if (e.key === "Escape") setText("");
        }}
        placeholder={t("Add a data center by name, operator or city", "Tambah lewat nama, operator, atau kota")}
        aria-label={t("Add a data center", "Tambah data center")}
        autoComplete="off"
        spellCheck={false}
      />
      {text && (
        <ul>
          {found.map((s, i) => (
            <li key={s.id}>
              <button type="button" data-at={i === at || undefined} onClick={() => add(s.id)} onMouseEnter={() => setAt(i)}>
                <strong>{s.name}</strong>
                <span>
                  {place(s, lang)}
                  {(s.mw ?? s.plan) ? `, ${join(power((s.mw ?? s.plan)!, lang))}` : ""}
                </span>
              </button>
            </li>
          ))}
          {!found.length && <li className={css.none}>{atlas ? t("Nothing by that name", "Tidak ada yang bernama itu") : t("Loading the atlas", "Memuat atlas")}</li>}
        </ul>
      )}
    </form>
  );
}

type Box = { w: number; h: number; at: (p: readonly [number, number]) => readonly [number, number] };
function boxOf(b: Building[]): Box | null {
  const pts = b.flatMap((x) => x.r[0] ?? []);
  if (!pts.length) return null;
  const lon = pts.map((p) => p[0]), lat = pts.map((p) => p[1]);
  const x0 = Math.min(...lon), x1 = Math.max(...lon), y0 = Math.min(...lat), y1 = Math.max(...lat), k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180) * 111320;
  return { w: (x1 - x0) * k, h: (y1 - y0) * 110574, at: (p) => [(p[0] - (x0 + x1) / 2) * k, ((y0 + y1) / 2 - p[1]) * 110574] };
}

function Outlines({ list }: { list: SiteDetail[] }) {
  const t = useT();
  const boxes = list.map((d) => boxOf(d.buildings)), span = Math.max(...boxes.map((b) => (b ? Math.max(b.w, b.h) : 0)), 60);
  const step = [2000, 1000, 500, 200, 100, 50, 20].find((m) => m < span * 0.42) ?? 20;
  return (
    <>
      {list.map((d, i) => {
        const b = boxes[i];
        return (
          <div key={d.id} role="cell" className={css.plan}>
            {b ? (
              <svg viewBox={`${-span * 0.56} ${-span * 0.54} ${span * 1.12} ${span * 1.12}`} role="img" aria-label={t(`Outline of ${d.name}`, `Denah ${d.name}`)}>
                {d.buildings.map((x) => (
                  <path key={x.osm} d={x.r.map((r) => `M${r.map((p) => b.at(p).map((v) => v.toFixed(1)).join(",")).join("L")}Z`).join("")} fillRule="evenodd" data-soon={x.st !== "operating" || undefined} style={{ strokeWidth: span / 220 }} />
                ))}
              </svg>
            ) : (
              <span className="muted">{t("No outline mapped yet", "Denahnya belum terpetakan")}</span>
            )}
            {b && (
              <span className={css.ruler}>
                <i style={{ width: `${(step / (span * 1.12)) * 100}%` }} />
                {step >= 1000 ? `${step / 1000} km` : `${step} m`}
              </span>
            )}
          </div>
        );
      })}
    </>
  );
}
