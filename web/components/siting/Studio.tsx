"use client";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { carbon, energy, fixed, int, join, people, power, water } from "@/lib/format";
import { km } from "@/lib/geo";
import { getEngine } from "@/lib/globe/engine";
import { useLang, useT, type Lang } from "@/lib/i18n";
import { REGIONS } from "@/lib/interpret";
import { RISK, WATER_BLIND, countryName } from "@/lib/labels";
import { rampCss } from "@/lib/lenses";
import { RISK_KEYS, efficiency, footprint, riskWord, type Cooling } from "@/lib/model";
import type { Place, Score } from "@/lib/score";
import { CRITERIA, PRESETS, SIZES, SUIT_RAMP, best, fitOf, loadCities, roomFor, sample, type Cities, type Six } from "@/lib/siting";
import { useApp } from "@/lib/store";
import { Brief } from "../brief/Brief";
import { Close, Locate, Search, Share } from "../icons";
import { Empty, Loading, SiteRow, Src } from "../ui";
import css from "./studio.module.css";

const COOL: { id: Cooling; en: string; idn: string }[] = [
  { id: "evaporative", en: "Evaporative", idn: "Penguapan" },
  { id: "hybrid", en: "Hybrid", idn: "Campuran" },
  { id: "dry", en: "Dry", idn: "Kering" },
];
type Point = { lat: number; lon: number };
type Found = { at: string; score: Score | null; bad: Six | null; state: "busy" | "ok" | "sea" | "failed" };

const nearestSize = (mw: number) => SIZES.reduce((b, x, i) => (Math.abs(Math.log(x / mw)) < Math.abs(Math.log(SIZES[b] / mw)) ? i : b), 0);

/** Studio lokasi: geser prioritas, seluruh bumi langsung berubah warna. */
export function Studio() {
  const t = useT();
  const lang = useLang();
  const q = useSearchParams();
  const atlas = useApp((s) => s.atlas);
  const [first] = useState(() => {
    const at = q.get("at")?.split(",").map(Number), w = q.get("w")?.split(",").map(Number), mw = Number(q.get("mw")), c = q.get("cooling") as Cooling;
    return {
      at: at?.length === 2 && Math.abs(at[0]) <= 90 && Math.abs(at[1]) <= 180 ? { lat: at[0], lon: at[1] } : null,
      w: (w?.length === 6 && w.every((x) => x >= 0 && x <= 100) ? w : PRESETS[0].w) as Six,
      size: mw > 0 ? nearestSize(mw) : SIZES.indexOf(50),
      cooling: COOL.some((x) => x.id === c) ? c : ("evaporative" as Cooling),
      where: q.get("in") ?? "",
    };
  });
  const [w, setW] = useState<Six>(first.w);
  const [size, setSize] = useState(first.size);
  const [cooling, setCooling] = useState<Cooling>(first.cooling);
  const [where, setWhere] = useState(first.where);
  const [at, setAt] = useState<Point | null>(first.at);
  const [cities, setCities] = useState<Cities | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [olds, setOlds] = useState(false);
  const out = useRef<HTMLElement>(null);
  const mw = SIZES[size];

  const region = useMemo(() => REGIONS.find((r) => r.id === where)?.iso ?? (where ? [where] : null), [where]);
  const { spots, small } = useMemo(() => {
    if (!cities) return { spots: null, small: false };
    const room = roomFor(cities.twh, mw), all = best(cities.list.filter((c) => room(c.iso2)), w, region);
    // Kalau pengguna memilih negara yang jaringannya kecil, tetap tampilkan, tetapi beri tahu.
    return all.length || !region ? { spots: all, small: false } : { spots: best(cities.list, w, region), small: true };
  }, [cities, w, region, mw]);
  const preset = PRESETS.find((p) => p.w.every((x, i) => x === w[i]));

  const choose = useCallback((p: Point, fly = true) => {
    const x = { lat: Math.round(p.lat * 1000) / 1000, lon: Math.round((((p.lon + 540) % 360) - 180) * 1000) / 1000 };
    setAt(x);
    if (fly) {
      const e = getEngine();
      void e.whenReady().then(() => e.fly({ center: [x.lon, x.lat], zoom: Math.max(e.map.getZoom(), 4.4), speed: 1.4 }));
    }
    if (window.innerWidth < 1020) requestAnimationFrame(() => out.current && window.scrollTo({ top: Math.max(0, out.current.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.5), behavior: "smooth" }));
  }, []);

  // Pinjam bola dunianya, lalu kembalikan seperti semula.
  useEffect(() => {
    const st = useApp.getState(), e = getEngine();
    st.setLens("power");
    st.setFilter({ ids: [] });
    let gone = false;
    loadCities().then((c) => !gone && setCities(c)).catch(() => !gone && setCities({ list: [], twh: {} }));
    void e.whenReady().then(() => {
      if (gone) return;
      e.map.setPadding(window.innerWidth >= 1020 ? { left: 372, right: 412, top: 0, bottom: 0 } : { left: 0, right: 0, top: 0, bottom: Math.round(window.innerHeight * 0.48) });
      e.handle({
        background: (lat, lon) => choose({ lat, lon }, false),
        open: (id) => {
          const s = useApp.getState().atlas?.byId.get(id);
          if (s) choose(s, false);
        },
      });
    });
    return () => {
      gone = true;
      void e.setSuitability(null, SUIT_RAMP);
      e.setPicks([]);
      e.focus(null);
      e.handle({ background: undefined, open: undefined });
      useApp.getState().setFilter({});
    };
  }, [choose, first]);

  useEffect(() => {
    if (first.at) choose(first.at);
  }, [choose, first]);

  useEffect(() => {
    useApp.getState().setFilter(olds ? {} : { ids: [] });
  }, [olds]);

  useEffect(() => {
    void getEngine().setSuitability(w.some(Boolean) ? w.map((x) => x / 100) : [1, 1, 1, 1, 1, 1], SUIT_RAMP);
  }, [w]);

  useEffect(() => {
    getEngine().setPicks((spots ?? []).map((s, i) => ({ lat: s.lat, lon: s.lon, n: String(i + 1) })));
  }, [spots]);

  useEffect(() => {
    getEngine().focus(at);
  }, [at]);

  // Ganti wilayah: dekatkan kamera ke calon-calonnya.
  const moved = useRef(!first.at);
  useEffect(() => {
    if (!moved.current || !spots?.length) return;
    moved.current = false;
    void (region ? getEngine().fitSites(spots, 6) : getEngine().fly({ center: [spots[0].lon, spots[0].lat * 0.55], zoom: window.innerWidth < 760 ? 0.9 : 1.75 }));
  }, [spots, region]);

  useEffect(() => {
    if (!at) return;
    const key = `${at.lat},${at.lon}`, stop = new AbortController();
    void (async () => {
      try {
        const [r, bad] = await Promise.all([fetch(`/api/score?lat=${at.lat}&lon=${at.lon}&mw=${mw}&cooling=${cooling}`, { signal: stop.signal }), sample(at.lat, at.lon).catch(() => null)]);
        if (r.status === 404) return setFound({ at: key, score: null, bad: null, state: "sea" });
        if (!r.ok) throw new Error(String(r.status));
        setFound({ at: key, score: (await r.json()) as Score, bad, state: "ok" });
      } catch (e) {
        if (!(e instanceof DOMException && e.name === "AbortError")) setFound({ at: key, score: null, bad: null, state: "failed" });
      }
    })();
    return () => stop.abort();
  }, [at, mw, cooling]);

  // Alamat halaman mengikuti pilihan, jadi hasilnya bisa dibagikan.
  useEffect(() => {
    const id = setTimeout(() => {
      const p = new URLSearchParams();
      if (at) p.set("at", `${at.lat},${at.lon}`);
      if (mw !== 50) p.set("mw", String(mw));
      if (cooling !== "evaporative") p.set("cooling", cooling);
      if (!preset || preset.id !== "balanced") p.set("w", w.join(","));
      if (where) p.set("in", where);
      const s = p.toString().replaceAll("%2C", ",");
      window.history.replaceState(null, "", s ? `/siting?${s}` : "/siting");
    }, 350);
    return () => clearTimeout(id);
  }, [at, mw, cooling, w, where, preset]);

  const countries = useMemo(() => {
    const seen = new Set(cities?.list.map((c) => c.iso2));
    return (atlas?.countries ?? []).filter((c) => seen.has(c.iso2)).map((c) => ({ iso2: c.iso2, name: countryName(c.iso2, c.name, lang) })).sort((a, b) => a.name.localeCompare(b.name));
  }, [cities, atlas, lang]);

  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (g) => choose({ lat: g.coords.latitude, lon: g.coords.longitude }),
      () => useApp.getState().say(t("Your browser did not share a location", "Peramban tidak membagikan lokasi")),
      { timeout: 9000, maximumAge: 600_000 },
    );

  return (
    <div className={css.studio}>
      <div className={css.side}>
        <section className={css.intro}>
          <h1>{t("Where should the next one go?", "Di mana sebaiknya yang berikutnya?")}</h1>
          <p>{t("Set what matters. The planet repaints itself, and the brightest land suits you best.", "Atur yang penting buat Anda. Warna bumi langsung menyesuaikan, dan yang paling terang paling cocok.")}</p>
          <div className={css.presets} role="group" aria-label={t("Starting points", "Pilihan awal")}>
            {PRESETS.map((p) => (
              <button key={p.id} type="button" className="btn" data-small="" aria-pressed={preset?.id === p.id} onClick={() => setW(p.w)}>
                {t(p.name)}
              </button>
            ))}
          </div>
        </section>
        <section className={css.tune} aria-label={t("Priorities", "Prioritas")}>
          <ul className={css.sliders}>
            {CRITERIA.map((c, i) => (
              <li key={c.key}>
                <label htmlFor={`w-${c.key}`}>
                  <span>{t(c.name)}</span>
                  <small>{w[i] === 0 ? t("Ignored", "Diabaikan") : w[i] < 34 ? t("A little", "Sedikit") : w[i] < 67 ? t("Matters", "Penting") : t("Matters a lot", "Sangat penting")}</small>
                </label>
                <input id={`w-${c.key}`} type="range" min={0} max={100} step={5} value={w[i]} title={t(c.note)} style={{ "--at": `${w[i]}%` } as React.CSSProperties} onChange={(e) => setW(w.map((x, k) => (k === i ? Number(e.target.value) : x)) as Six)} />
              </li>
            ))}
          </ul>
          <div className={css.design}>
            <h2>{t("Your data center", "Data center Anda")}</h2>
            <label htmlFor="mw">
              <span>{t("Computing power", "Daya komputasi")}</span>
              <strong>{join(power(mw, lang))}</strong>
            </label>
            <input id="mw" type="range" min={0} max={SIZES.length - 1} step={1} value={size} aria-valuetext={join(power(mw, lang))} style={{ "--at": `${(size / (SIZES.length - 1)) * 100}%` } as React.CSSProperties} onChange={(e) => setSize(Number(e.target.value))} />
            <div className={css.cool}>
              <span id="cool">{t("Cooling", "Pendinginan")}</span>
              <div className="seg" role="group" aria-labelledby="cool">
                {COOL.map((c) => (
                  <button key={c.id} type="button" aria-pressed={cooling === c.id} onClick={() => setCooling(c.id)}>
                    {t(c.en, c.idn)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className={css.out} ref={out} aria-live="polite">
        <Finder onPick={choose} onLocate={locate} />
        {at ? (
          <Result twh={cities?.twh} found={found} at={at} w={w} mw={mw} cooling={cooling} lang={lang} close={() => setAt(null)} />
        ) : (
          <>
            <div className={css.outHead}>
              <h2>{t("Best places", "Tempat terbaik")}</h2>
              <select
                aria-label={t("Where to look", "Cari di mana")}
                value={where}
                onChange={(e) => {
                  moved.current = true;
                  setWhere(e.target.value);
                }}
              >
                <option value="">{t("Anywhere on Earth", "Seluruh dunia")}</option>
                <optgroup label={t("Regions", "Kawasan")}>
                  {REGIONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {t(r.name).replace(/^the /, "").replace(/^kawasan /, "")}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t("Countries", "Negara")}>
                  {countries.map((c) => (
                    <option key={c.iso2} value={c.iso2}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            {!spots && <Loading lines={7} />}
            {spots && !spots.length && <Empty>{t("No city of this size in the list. Tap the map instead.", "Belum ada kota yang cukup besar di daftar ini. Tekan saja petanya.")}</Empty>}
            {small && spots!.length > 0 && <p className={css.warn}>{t(`${join(power(mw))} would take more than 1% of this country's electricity.`, `${join(power(mw, "id"))} akan memakan lebih dari 1% listrik negara ini.`)}</p>}
            <ol className={css.spots}>
              {spots?.map((s, i) => (
                <li key={`${s.name}${s.lat}`}>
                  <button type="button" onClick={() => choose(s)} onMouseEnter={() => getEngine().focus(s)} onMouseLeave={() => getEngine().focus(null)}>
                    <b>{i + 1}</b>
                    <span>
                      <strong>{s.name}</strong>
                      <small>
                        {countryName(s.iso2, atlas?.countries.find((c) => c.iso2 === s.iso2)?.name ?? s.iso2, lang)}, {people(s.pop, lang)} {t("people", "jiwa")}
                      </small>
                    </span>
                    <em>{Math.round(s.fit)}</em>
                  </button>
                </li>
              ))}
            </ol>
            <figure className={css.legend}>
              <div style={{ background: rampCss(SUIT_RAMP) }} />
              <figcaption>
                <span>{t("Poor fit", "Kurang cocok")}</span>
                <span>{t("Strong fit", "Sangat cocok")}</span>
              </figcaption>
            </figure>
            <label className={css.olds}>
              <input type="checkbox" checked={olds} onChange={(e) => setOlds(e.target.checked)} />
              {t("Show the data centers that exist today", "Tampilkan data center yang sudah ada")}
            </label>
            <p className={css.fine}>{t("Scored on nature and infrastructure only, in countries where this load stays under 1% of national electricity. Land prices, permits, taxes and politics are not in here.", "Dinilai dari alam dan infrastrukturnya saja, di negara yang beban ini tidak sampai 1% dari listrik nasionalnya. Harga tanah, izin, pajak, dan politik tidak ikut dihitung.")}</p>
          </>
        )}
      </section>
    </div>
  );
}

/** Kotak cari kota di atas hasil. */
function Finder({ onPick, onLocate }: { onPick: (p: Point) => void; onLocate: () => void }) {
  const t = useT();
  const lang = useLang();
  const [text, setText] = useState("");
  const [list, setList] = useState<Place[]>([]);
  useEffect(() => {
    const q = text.trim(), stop = new AbortController();
    const id = setTimeout(() => {
      if (q.length < 2) return setList([]);
      fetch(`/api/places?q=${encodeURIComponent(q)}`, { signal: stop.signal })
        .then((r) => r.json() as Promise<{ places: Place[] }>)
        .then((r) => setList(r.places))
        .catch(() => {});
    }, 160);
    return () => {
      clearTimeout(id);
      stop.abort();
    };
  }, [text]);
  const go = (p: Place) => {
    setText("");
    setList([]);
    onPick(p);
  };
  return (
    <form
      className={css.finder}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (list[0]) go(list[0]);
      }}
    >
      <Search size={18} />
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Type a city or tap the map", "Ketik kota atau tekan petanya")} aria-label={t("Find a city", "Cari kota")} autoComplete="off" spellCheck={false} />
      <button type="button" className="icon-btn" onClick={onLocate} aria-label={t("Use my location", "Pakai lokasi saya")} title={t("Use my location", "Pakai lokasi saya")}>
        <Locate size={18} />
      </button>
      {list.length > 0 && (
        <ul>
          {list.map((p) => (
            <li key={`${p.lat}${p.lon}`}>
              <button type="button" onClick={() => go(p)}>
                <strong>{p.name}</strong>
                <span>{[p.admin, countryName(p.iso2, p.country, lang)].filter(Boolean).join(", ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

function Result({ twh, found, at, w, mw, cooling, lang, close }: { twh?: Record<string, number>; found: Found | null; at: Point; w: Six; mw: number; cooling: Cooling; lang: Lang; close: () => void }) {
  const t = useT();
  const atlas = useApp((s) => s.atlas);
  const mine = found && found.at === `${at.lat},${at.lon}` ? found : null;
  const s = mine?.score;
  const spot = `${fixed(Math.abs(at.lat), 2, lang)}° ${at.lat >= 0 ? t("N", "LU") : t("S", "LS")}, ${fixed(Math.abs(at.lon), 2, lang)}° ${at.lon >= 0 ? t("E", "BT") : t("W", "BB")}`;
  const name = s?.place ? s.place.name : spot;
  const link = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      useApp.getState().say(t("Link copied", "Tautan disalin"));
    } catch {
      /* papan klip bisa dilarang peramban */
    }
  };
  const head = (
    <div className={css.placeHead}>
      <div>
        <h2>{mine?.state === "sea" ? t("Open water", "Laut lepas") : name}</h2>
        <p>
          {s?.place ? `${s.place.km > 4 ? t(`${int(s.place.km)} km from the center, `, `${int(s.place.km, "id")} km dari pusat kota, `) : ""}${countryName(s.place.iso2, s.place.country, lang)}` : spot}
        </p>
      </div>
      <button type="button" className="icon-btn" onClick={link} aria-label={t("Copy a link to this place", "Salin tautan tempat ini")} title={t("Copy link", "Salin tautan")}>
        <Share size={18} />
      </button>
      <button type="button" className="icon-btn" onClick={close} aria-label={t("Back to the best places", "Kembali ke tempat terbaik")} title={t("Close", "Tutup")}>
        <Close size={18} />
      </button>
    </div>
  );
  if (!mine || (mine.state === "ok" && !s)) return (<>{head}<Loading lines={8} /></>);
  if (mine.state === "sea") return (<>{head}<p className={css.verdict}>{t("Tap on land to score a place.", "Tekan daratan untuk menilai suatu tempat.")}</p></>);
  if (mine.state === "failed" || !s) return (<>{head}<Empty>{t("The score did not load. Tap the map again.", "Penilaiannya gagal dimuat. Tekan petanya sekali lagi.")}</Empty></>);

  const fit = mine.bad ? Math.round(fitOf(mine.bad, w)) : null;
  const ways = COOL.map((c) => ({ ...c, foot: footprint(mw, s.load, ...(Object.values(efficiency(s.env.wba, c.id, "ai")) as [number, number]), s.ci) }));
  const use = s.place ? twh?.[s.place.iso2] : undefined, nation = use ? (s.foot.gwh / 10 / use) : null;
  const near = s.near.ids.map((i) => atlas?.byId.get(i)).filter((x) => x !== undefined);
  return (
    <>
      {head}
      <div className={css.fit}>
        {fit !== null && (
          <p>
            <strong>{fit}</strong>
            <span>
              {fit >= 78 ? t("Strong fit for your priorities", "Sangat cocok dengan prioritas Anda") : fit >= 62 ? t("Good fit with trade-offs", "Cukup cocok, dengan kompromi") : fit >= 48 ? t("Mixed", "Campur aduk") : t("Poor fit for your priorities", "Kurang cocok dengan prioritas Anda")}
              <small>{t(`Safer than ${s.saferThan}% of existing data centers`, `Lebih aman daripada ${s.saferThan}% data center yang sudah ada`)}</small>
            </span>
          </p>
        )}
        {mine.bad && (
          <ul>
            {CRITERIA.map((c, i) => (
              <li key={c.key} data-off={w[i] === 0 || undefined}>
                <span>{t(c.name)}</span>
                <i role="img" aria-label={`${Math.round(100 - mine.bad![i])} / 100`}>
                  <b style={{ width: `${Math.max(2, 100 - mine.bad![i])}%` }} />
                </i>
              </li>
            ))}
          </ul>
        )}
      </div>

      <h3>{t(`Running ${join(power(mw))} here`, `Kalau menjalankan ${join(power(mw, "id"))} di sini`)}<Src kind="estimated" /></h3>
      <table className={css.ways}>
        <thead>
          <tr>
            <th scope="col">{t("Cooling", "Pendinginan")}</th>
            <th scope="col">{t("Electricity", "Listrik")}</th>
            <th scope="col">{t("Water", "Air")}</th>
            <th scope="col">CO₂</th>
          </tr>
        </thead>
        <tbody>
          {ways.map((x) => (
            <tr key={x.id} aria-current={x.id === cooling || undefined}>
              <th scope="row">{t(x.en, x.idn)}</th>
              <td>{join(energy(x.foot.gwh, lang))}</td>
              <td>{join(water(x.foot.m3, lang))}</td>
              <td>{x.foot.kt === null ? "–" : join(carbon(x.foot.kt, lang))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={css.fine}>
        {t(`Per year, at ${Math.round(s.load * 100)}% load. The water alone would cover the basic needs of ${people(s.foot.m3 / 36.5)} people.`, `Per tahun, dengan beban ${Math.round(s.load * 100)}%. Airnya saja setara kebutuhan dasar ${people(s.foot.m3 / 36.5, "id")} orang.`)}
        {nation !== null && nation >= 0.05 && t(` The electricity equals ${fixed(nation, nation < 1 ? 2 : 1)}% of what the whole country uses.`, ` Listriknya setara ${fixed(nation, nation < 1 ? 2 : 1, "id")}% pemakaian seluruh negara.`)}
        {s.ci !== null && t(` The local grid emits ${int(s.ci)} g of CO₂ per kWh.`, ` Listrik setempat mengeluarkan ${int(s.ci, "id")} g CO₂ per kWh.`)}
      </p>

      <h3>{t("What the ground is like", "Kondisi alamnya")}</h3>
      <dl className={css.risks}>
        {RISK_KEYS.map((k) => (
          <div key={k}>
            <dt>{t(RISK[k].name)}</dt>
            <dd data-high={(s.risk[k] ?? 0) >= 60 || undefined}>{t(riskWord(s.risk[k]))}</dd>
          </div>
        ))}
        <div>
          <dt>{t("Water stress in 2050", "Tekanan air 2050")}</dt>
          <dd data-high={(s.env.ws50 ?? 0) >= 3 || undefined}>{t(riskWord(s.env.ws50 === null ? null : s.env.ws50 * 20))}</dd>
        </div>
        <div>
          <dt>{t("Cable landing", "Kabel laut")}</dt>
          <dd>{s.cable === null ? "–" : s.cable < 15 ? t("Next door", "Sangat dekat") : `${int(s.cable, lang)} km`}</dd>
        </div>
      </dl>
      {s.place && WATER_BLIND[s.place.iso2] && <p className={css.fine}>{t(WATER_BLIND[s.place.iso2])}</p>}

      <Brief key={`${at.lat},${at.lon},${mw},${cooling}`} q={`at=${at.lat},${at.lon}&mw=${mw}&cooling=${cooling}&load=${s.load}`} title={{ en: "Get a second opinion", id: "Minta pendapat kedua" }} what={{ en: "An AI weighs this place for you.", id: "AI menimbang tempat ini untuk Anda." }} />

      {near.length > 0 && (
        <>
          <h3>{t(`${int(s.near.n)} data center${s.near.n === 1 ? "" : "s"} within 100 km`, `${int(s.near.n, "id")} data center dalam 100 km`)}</h3>
          <div>
            {near.map((x) => (
              <SiteRow key={x.id} site={x} lens="power" right={<span className={css.away}>{int(km(at.lat, at.lon, x.lat, x.lon), lang)} km</span>} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
