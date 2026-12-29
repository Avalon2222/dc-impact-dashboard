"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { dateText, fixed, int, join, num, power } from "@/lib/format";
import { km } from "@/lib/geo";
import { getEngine, type View } from "@/lib/globe/engine";
import { TO_TOP } from "@/lib/top";
import { useLang, useT, type Text } from "@/lib/i18n";
import type { LensId } from "@/lib/lenses";
import { useLive } from "@/lib/live";
import type { PulseReply } from "@/lib/liveTypes";
import type { StoryFacts } from "@/lib/server/story";
import { useApp } from "@/lib/store";
import { place } from "@/lib/value";
import { Arrow, Down, Locate } from "../icons";
import { Footer } from "../shell/Footer";
import { Src } from "../ui";
import { between, ease } from "./path";
import css from "./home.module.css";

type Pose = Required<View>;
type Spot = { lat: number; lon: number; city: string | null };

const LENS_AT: [LensId, string?][] = [["power"], ["power"], ["power"], ["water", "now"], ["water", "now"], ["network"], ["heat", "live"], ["power"]];

/** Nilai pada satu tanggal di garis bertingkat [tanggal, nilai]. */
const at = (line: [string, number][], ms: number) => {
  let v = 0;
  for (const [t, x] of line) if (Date.parse(t) <= ms) v = x;
  return v;
};

/** Perbesaran supaya bola dunia berjari-jari `r` piksel pada tinggi peta `h`. Sudut pandang kameranya 36,87 derajat. */
const zoomFor = (r: number, h: number, lat: number) => {
  const d = 1.5 * h, big = (r * r) / d + Math.sqrt((r * r * r * r) / (d * d) + r * r);
  return Math.log2((big * 2 * Math.PI * Math.cos((lat * Math.PI) / 180)) / 512);
};
const mixPad = (a: Pad, b: Pad, u: number): Pad => ({ left: a.left + (b.left - a.left) * u, right: a.right + (b.right - a.right) * u, top: 0, bottom: a.bottom + (b.bottom - a.bottom) * u });
type Pad = { left: number; right: number; top: number; bottom: number };

export function Home({ f }: { f: StoryFacts }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const atlas = useApp((s) => s.atlas);
  const story = useRef<HTMLDivElement>(null);
  const seen = useRef<(HTMLElement | null)[]>([]);
  const growth = useRef<HTMLDivElement>(null);
  const [beat, setBeat] = useState(0);
  const [spot, setSpot] = useState<Spot | null>(null);

  const nearest = useMemo(() => {
    if (!atlas || !spot) return null;
    let best = null as null | { s: (typeof atlas.sites)[number]; km: number };
    for (const s of atlas.sites) {
      if (s.status !== "operating") continue;
      const d = km(spot.lat, spot.lon, s.lat, s.lon);
      if (!best || d < best.km) best = { s, km: d };
    }
    return best;
  }, [atlas, spot]);

  const target = useRef<[number, number] | null>(null);
  useEffect(() => {
    target.current = nearest ? [nearest.s.lon, nearest.s.lat] : null;
  }, [nearest]);

  // Perkiraan kota dari jaringan pengunjung; lokasi persis hanya kalau diminta.
  useEffect(() => {
    let gone = false;
    fetch("/api/near")
      .then((r) => (r.ok ? r.json() : null))
      .then((s: Spot | null) => !gone && s && setSpot((old) => old ?? s))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, []);
  const locate = useCallback(() => {
    document.getElementById("near")?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    navigator.geolocation?.getCurrentPosition(
      (p) => setSpot({ lat: p.coords.latitude, lon: p.coords.longitude, city: null }),
      () => {},
      { maximumAge: 600_000, timeout: 9000 },
    );
  }, []);

  useEffect(() => {
    const [lens, field] = LENS_AT[beat];
    useApp.getState().setLens(lens, field);
  }, [beat]);

  useEffect(() => {
    const e = getEngine(), hero = f.hero;
    let raf = 0, dead = false, p = -1, spin = 0, last = performance.now(), key = "", lens = -1, shown = true, scrim = -1, faded = "", warm = 0;
    useApp.getState().setFilter({});
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const poses = (big: boolean, first: number): Pose[] => {
      const k = big ? 0 : -0.75;
      const v = (lon: number, lat: number, zoom: number, pitch = 0, bearing = 0): Pose => ({ center: [lon, lat], zoom: zoom + k, pitch, bearing });
      const n = target.current;
      return [
        { ...v(-72 + spin, 22, 0), zoom: first },
        v(-77.49, 38.9, 9.9, 62, 24),
        v(hero.lon, hero.lat, 14.9, 56, -24),
        v(107.3, -6.7, 7.6, 46, -12),
        v(62, 24, 2.9),
        v(-34, 40, 2.6, 0, 0),
        v(104, 12, 2.1),
        n ? v(n[0], n[1], 9.4, 50, 12) : v(108, -2, 3.2),
      ];
    };

    const frame = (now: number) => {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      // Saat pindah halaman, bagian-bagiannya lepas lebih dulu daripada gambar terakhir ini.
      if (!story.current || seen.current.some((el) => !el)) return;
      const dt = Math.min(80, now - last) / 1000;
      last = now;
      const H = window.innerHeight, W = window.innerWidth, wide = W >= 900 || (W > H && H < 560);
      const mid = seen.current.map((el) => {
        const r = el!.getBoundingClientRect();
        return r.top + r.height / 2 - H / 2;
      });
      let goal = 0;
      for (let i = 0; i < mid.length - 1; i++) {
        if (mid[i + 1] <= 0) goal = i + 1;
        else if (mid[i] <= 0) goal = i + ease((-mid[i] / (mid[i + 1] - mid[i]) - 0.16) / 0.68);
      }
      const near = Math.round(goal);
      if (near !== lens) {
        lens = near;
        setBeat(near);
      }

      // Daya kampus AI bertambah mengikuti gulungan halaman.
      const g = growth.current;
      if (g) {
        const u = Math.max(0, Math.min(1, (0.55 - mid[2] / H) / 0.62));
        const start = Date.parse(hero.line[0][0]), day = start + (Date.now() - start) * u;
        g.style.setProperty("--u", u.toFixed(4));
        const mw = at(hero.line, day);
        const label = `${Math.round(mw)}|${Math.floor(day / 864e6)}`;
        if (g.dataset.v !== label) {
          g.dataset.v = label;
          g.querySelector("strong")!.firstChild!.textContent = Math.round(mw).toLocaleString(useApp.getState().lang === "id" ? "id-ID" : "en-US");
          g.querySelector("time")!.textContent = dateText(new Date(day).toISOString(), useApp.getState().lang, { month: "long", year: "numeric" });
        }
      }

      const map = e.map;
      if (!map || !e.isUp) return;
      const on = story.current.getBoundingClientRect().bottom > 40;
      if (on !== shown) {
        shown = on;
        e.setLive(on);
      }
      if (!on || document.hidden) return;
      p = p < 0 || calm ? (calm ? near : goal) : p + (goal - p) * (1 - Math.exp(-dt * 5.5));
      if (Math.abs(goal - p) < 0.0004) p = goal;
      if (p < 1 && !calm) spin += dt * 1.6 * (1 - Math.min(1, p * 3));
      // Judul tidak boleh tertimpa bola dunia: bolanya diberi ruang yang tersisa di samping atau di atas teks.
      const top = seen.current[0]!, room = map.getContainer().clientHeight, text = top.firstElementChild as HTMLElement;
      let r: number, pad0: Pad;
      if (wide) {
        const edge = top.offsetLeft + top.offsetWidth;
        r = Math.min(room * 0.45, (W - edge - (W >= 900 ? 110 : 36)) / 2);
        pad0 = { left: edge, right: W >= 900 ? 40 : 0, top: 0, bottom: 0 };
      } else {
        const free = text.offsetTop;
        r = Math.max(70, Math.min((free + 26) / 2, W / 2 - 24));
        pad0 = { left: 0, right: 0, top: 0, bottom: room - 2 * (r + Math.max(10, (free - 2 * r) / 2)) };
        if (scrim !== free) {
          scrim = free;
          top.style.setProperty("--free", `${free}px`);
        }
      }
      const gone = Math.min(1, Math.max(0, p * 2.4)).toFixed(2);
      if (gone !== faded) {
        faded = gone;
        top.style.opacity = wide ? "" : String(1 - Number(gone));
      }
      const all = poses(W >= 900, zoomFor(r, room, 22)), i = Math.min(all.length - 2, Math.floor(p)), v = between(all[i], all[i + 1], p - i);
      const next = Math.min(all.length - 1, Math.floor(p + 0.04) + 1);
      if (p > 0.04 && next > warm) {
        warm = next;
        e.warm(all[next]);
      }
      const pad = mixPad(pad0, wide ? { left: Math.min(560, W * (W >= 900 ? 0.4 : 0.5)), right: 0, top: 0, bottom: 0 } : { left: 0, right: 0, top: 0, bottom: H * 0.42 }, Math.min(1, p));
      const k = `${v.center[0].toFixed(5)},${v.center[1].toFixed(5)},${v.zoom.toFixed(4)},${v.pitch.toFixed(2)},${Math.round(pad.left)},${Math.round(pad.bottom)},${W},${H}`;
      if (k !== key) {
        key = k;
        e.pose(v, pad);
      }
    };
    void e.whenReady().then(() => {
      if (dead) return;
      e.rotate(0);
      e.focus(null);
      e.handle({ hover: () => {}, open: (id) => router.push(`/site/${id}`), moved: () => {}, background: () => {}, event: () => {} });
    });
    raf = requestAnimationFrame(frame);
    // Lompat ke atas lewat logo: kamera ikut langsung, tidak memutar ulang semua adegan.
    const snap = () => (p = -1);
    window.addEventListener(TO_TOP, snap);
    return () => {
      window.removeEventListener(TO_TOP, snap);
      dead = true;
      cancelAnimationFrame(raf);
      e.setLive(true);
      useApp.getState().setLens("power");
    };
  }, [f, router]);

  const sec = (i: number) => (el: HTMLElement | null) => {
    seen.current[i] = el;
  };
  const lineKm = Math.round(f.cables.km / 1e5) / 10;
  const now = useNow();
  const aiNow = now ? f.ai.lines.reduce((a, l) => a + at(l, now), 0) : null;
  const aiOn = now ? f.ai.lines.filter((l) => at(l, now) > 0).length : 0;
  const aiNext = f.ai.lines.reduce((a, l) => a + at(l, Date.UTC(2030, 11, 31)), 0);
  const times = Math.round(f.wue.high / f.wue.low);

  return (
    <>
      <div className={css.story} ref={story}>
        <section className={css.hero} ref={sec(0)}>
          <h1>{t("Where the cloud touches the ground", "Tempat awan menyentuh tanah")}</h1>
          <p>
            {t(
              `Every message, film and AI answer comes out of a building somewhere. This is a living atlas of ${int(f.sites, lang)} of them: the power they draw, the water they drink, and what could stop them.`,
              `Setiap pesan, film, dan jawaban AI keluar dari sebuah bangunan. Ini atlas hidup berisi ${int(f.sites, lang)} di antaranya: listrik yang ditarik, air yang diminum, dan apa yang bisa menghentikannya.`,
            )}
          </p>
          <div className={css.cta}>
            <Link href="/atlas" prefetch={false} className="btn" data-solid="">
              {t("Open the atlas", "Buka atlas")}
              <Arrow size={18} />
            </Link>
            <button type="button" className="btn" onClick={locate}>
              <Locate size={18} />
              {t("Find the nearest one", "Cari yang terdekat")}
            </button>
          </div>
          <p className={css.cue} aria-hidden="true">
            <Down size={18} />
            {t("Scroll to travel", "Gulir untuk menjelajah")}
          </p>
        </section>

        <Beat r={sec(1)} title={{ en: `${int(f.ashburn.n)} data centers in one corner of Virginia`, id: `${int(f.ashburn.n, "id")} data center di satu sudut Virginia` }}>
          <p>
            {t(
              `Around Ashburn they pull about ${join(power(f.ashburn.mw, lang))}, close to ${Math.round(f.ashburn.share * 100)}% of all the data center power we can count. Each spire is one campus, and its height is its power.`,
              `Di sekitar Ashburn, semuanya menarik sekitar ${join(power(f.ashburn.mw, lang))}, hampir ${Math.round(f.ashburn.share * 100)}% dari seluruh daya data center yang bisa kami hitung. Setiap tiang adalah satu kampus, dan tingginya adalah dayanya.`,
            )}
          </p>
          <Go href="/atlas?at=38.95,-77.45,9">{t("Look around Ashburn", "Lihat sekitar Ashburn")}</Go>
        </Beat>

        <Beat r={sec(2)} title={{ en: "Two years ago nothing ran here", id: "Dua tahun lalu di sini belum ada apa-apa" }}>
          <div className={css.growth} ref={growth}>
            <strong>
              0<small>MW</small>
            </strong>
            <time>{dateText(f.hero.line[0][0], lang, { month: "long", year: "numeric" })}</time>
            <Rise line={f.hero.line} />
          </div>
          <p>
            {t(`This is Stargate in Abilene, Texas, computing for ${f.hero.users.join(" and ")}.`, `Ini Stargate di Abilene, Texas, yang menghitung untuk ${f.hero.users.join(" dan ")}.`)}{" "}
            {aiNow
              ? t(
                  `${aiOn} AI campuses like it now run ${join(power(aiNow, lang))}. What is already announced takes the total to ${join(power(aiNext, lang))} by 2030.`,
                  `${aiOn} kampus AI seperti ini sekarang menjalankan ${join(power(aiNow, lang))}. Yang sudah diumumkan akan membawa jumlahnya ke ${join(power(aiNext, lang))} pada 2030.`,
                )
              : null}
          </p>
          <p className={css.src}>
            <Src kind="estimated" />
            {t("Epoch AI, from satellite images and permits", "Epoch AI, dari citra satelit dan izin")}
          </p>
          <Go href={`/site/${f.hero.id}`}>{t("Open this campus", "Buka kampus ini")}</Go>
        </Beat>

        <Beat r={sec(3)} title={{ en: `In Jakarta the same work drinks ${times} times more water`, id: `Di Jakarta, pekerjaan yang sama minum air ${times} kali lebih banyak` }}>
          <dl className={css.pair}>
            {([["Jakarta", f.wue.high], [t("Northern Virginia", "Virginia Utara"), f.wue.low]] as const).map(([name, v]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  <span className={css.bar}>
                    <span style={{ width: `${Math.max(1.2, (v / f.wue.high) * 100)}%` }} />
                  </span>
                  {fixed(v, 2, lang)} L
                </dd>
              </div>
            ))}
          </dl>
          <p>{t("Litres of water for each kilowatt hour of computing, as Amazon reports them for its own sites. In the tropics there is no winter to help with the cooling.", "Liter air untuk setiap kilowatt jam komputasi, menurut laporan Amazon untuk lokasinya sendiri. Di daerah tropis tidak ada musim dingin yang membantu mendinginkan.")}</p>
          <p className={css.src}>
            <Src kind="reported" />
            <a className="link" href={f.wue.url} target="_blank" rel="noreferrer">
              {t(`AWS fact sheet, ${f.wue.year}`, `Lembar fakta AWS, ${f.wue.year}`)}
            </a>
          </p>
        </Beat>

        <Beat r={sec(4)} title={{ en: `${int(f.stressed)} of them stand where water is already short`, id: `${int(f.stressed, "id")} di antaranya berdiri di tempat yang airnya sudah seret` }}>
          <p>
            {t(
              `That is ${Math.round((f.stressed / f.sites) * 100)} in every 100. Where the map turns rust, farms, towns and factories already take more than 40% of the water that nature puts back each year.`,
              `Itu ${Math.round((f.stressed / f.sites) * 100)} dari setiap 100. Di bagian peta yang berwarna karat, sawah, kota, dan pabrik sudah mengambil lebih dari 40% air yang dikembalikan alam setiap tahun.`,
            )}
          </p>
          <Go href="/atlas?lens=water">{t("See the water map", "Lihat peta air")}</Go>
        </Beat>

        <Beat r={sec(5)} title={{ en: `${int(f.cables.n)} cables on the sea floor hold it together`, id: `${int(f.cables.n, "id")} kabel di dasar laut menyambungkan semuanya` }}>
          <p>
            {t(
              `Close to ${num(lineKm, lang, 2)} million km of route, in service or on the way, coming ashore at ${int(f.cables.landings, lang)} landing points. The lights show the direction of travel, not real traffic.`,
              `Hampir ${num(lineKm, lang, 2)} juta km jalur, yang sudah jalan maupun yang sedang disiapkan, dan naik ke darat di ${int(f.cables.landings, lang)} titik. Cahaya yang bergerak hanya menunjukkan arah, bukan lalu lintas sebenarnya.`,
            )}
          </p>
          <Go href="/atlas?lens=network">{t("Follow the cables", "Ikuti kabelnya")}</Go>
        </Beat>

        <Beat r={sec(6)} title={{ en: "What they are using right now", id: "Yang sedang mereka pakai sekarang" }}>
          <Pulse />
        </Beat>

        <Beat id="near" r={sec(7)} title={nearest ? { en: `The nearest one is ${far(nearest.km, "en")} from ${spot?.city ?? "you"}`, id: `Yang terdekat berjarak ${far(nearest.km, "id")} dari ${spot?.city ?? "tempatmu"}` } : { en: "One of them is probably closer than you think", id: "Salah satunya mungkin lebih dekat dari dugaanmu" }}>
          {nearest ? (
            <>
              <p>
                {t(
                  `${nearest.s.name} in ${place(nearest.s, lang)}${nearest.s.op && !nearest.s.name.includes(nearest.s.op) ? `, run by ${nearest.s.op}` : ""}${nearest.s.mw ? `. It draws about ${join(power(nearest.s.mw, lang))}` : ""}.`,
                  `${nearest.s.name} di ${place(nearest.s, lang)}${nearest.s.op && !nearest.s.name.includes(nearest.s.op) ? `, dikelola ${nearest.s.op}` : ""}${nearest.s.mw ? `. Dayanya sekitar ${join(power(nearest.s.mw, lang))}` : ""}.`,
                )}
              </p>
              <div className={css.cta}>
                <Link href={`/site/${nearest.s.id}`} prefetch={false} className="btn" data-solid="">
                  {t("Look inside", "Lihat lebih dekat")}
                </Link>
                {spot?.city && (
                  <button type="button" className="btn" onClick={locate}>
                    <Locate size={18} />
                    {t("Use my exact location", "Pakai lokasi persisku")}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <p>{t("Share your location and the globe will take you there. It stays in your browser.", "Bagikan lokasimu dan bola dunianya akan membawamu ke sana. Datanya tetap di perambanmu.")}</p>
              <div className={css.cta}>
                <button type="button" className="btn" data-solid="" onClick={locate}>
                  <Locate size={18} />
                  {t("Find the nearest one", "Cari yang terdekat")}
                </button>
              </div>
            </>
          )}
        </Beat>
      </div>

      <div className={css.ground}>
        <Doors f={f} />
        <Footer asOf={f.asOf} />
      </div>
    </>
  );
}

const far = (d: number, lang: "en" | "id") => (d < 1 ? (lang === "id" ? "kurang dari 1 km" : "less than 1 km") : `${d < 10 ? fixed(d, 1, lang) : int(d, lang)} km`);

function useNow() {
  const [now, set] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => set(Date.now()));
    return () => cancelAnimationFrame(id);
  }, []);
  return now;
}

function Beat({ r, title, children, id }: { r: (el: HTMLElement | null) => void; title: Text; children: ReactNode; id?: string }) {
  const t = useT();
  return (
    <section className={css.beat} ref={r} id={id}>
      <div className={css.card}>
        <h2>{t(title)}</h2>
        {children}
      </div>
    </section>
  );
}

const Go = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} prefetch={false} className={css.go}>
    {children}
    <Arrow size={17} />
  </Link>
);

/** Garis bertingkat kecil yang terisi mengikuti gulungan. */
function Rise({ line }: { line: [string, number][] }) {
  const now = useNow();
  if (!now) return <svg viewBox="0 0 400 90" aria-hidden="true" />;
  const t0 = Date.parse(line[0][0]), past = line.filter((l) => Date.parse(l[0]) <= now), top = Math.max(1, ...past.map((l) => l[1]));
  const X = (ms: number) => ((ms - t0) / (now - t0)) * 400, Y = (v: number) => 86 - (v / top) * 80;
  let d = `M0 ${Y(past[0][1])}`;
  for (let i = 1; i < past.length; i++) d += `H${X(Date.parse(past[i][0])).toFixed(1)}V${Y(past[i][1]).toFixed(1)}`;
  d += "H400";
  return (
    <svg viewBox="0 0 400 90" preserveAspectRatio="none" aria-hidden="true">
      <path d={d} className={css.riseGhost} />
      <path d={d} className={css.riseLine} />
    </svg>
  );
}

/** Meteran semua lokasi pada jam ini, bertambah sejak halaman dibuka. */
function Pulse() {
  const t = useT();
  const lang = useLang();
  const { data, error } = useLive<PulseReply>("/api/live/pulse", 300_000);
  const litres = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!data) return;
    const t0 = performance.now();
    let raf = 0;
    const loc = lang === "id" ? "id-ID" : "en-US";
    const go = (n: number) => {
      if (litres.current) litres.current.textContent = Math.round(((n - t0) / 1000) * data.lps).toLocaleString(loc);
      raf = requestAnimationFrame(go);
    };
    raf = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf);
  }, [data, lang]);
  if (error) return <p>{t("The live feeds are quiet at the moment. The atlas still works from the latest yearly figures.", "Umpan langsungnya sedang tidak menjawab. Atlas tetap bekerja dengan angka tahunan terakhir.")}</p>;
  return (
    <>
      <dl className={css.meter}>
        <div>
          <dt>{t("Electricity", "Listrik")}</dt>
          <dd>
            {data ? join(power(data.mw, lang)) : "–"}
          </dd>
        </div>
        <div>
          <dt>{t("CO₂ every hour", "CO₂ tiap jam")}</dt>
          <dd>{data ? `${num(data.tph, lang)} t` : "–"}</dd>
        </div>
        <div data-wide="">
          <dt>{t("Litres of water since you reached this page", "Liter air sejak kamu membuka halaman ini")}</dt>
          <dd ref={litres as never} data-tick="">
            0
          </dd>
        </div>
      </dl>
      <p>
        {data &&
          t(
            `Worked out from the air temperature at each of ${int(data.sites, lang)} sites this hour. ${data.liveShare}% of that power sits on a grid that reports its fuel mix live.`,
            `Dihitung dari suhu udara di ${int(data.sites, lang)} lokasi pada jam ini. ${data.liveShare}% dari daya itu berada di jaringan yang melaporkan sumber listriknya secara langsung.`,
          )}
      </p>
      <p className={css.src}>
        <Src kind="live" />
        {t("Weather and grids are live, the sites are estimated", "Cuaca dan jaringannya langsung, lokasinya perkiraan")}
      </p>
    </>
  );
}

function Doors({ f }: { f: StoryFacts }) {
  const t = useT();
  const lang = useLang();
  const list: { href?: string; name: string; text: string; onClick?: () => void }[] = [
    { href: "/atlas", name: t("Atlas", "Atlas"), text: t("Turn the globe through six lenses: power, water, carbon, heat, hazards and cables.", "Putar bola dunia lewat enam lensa: listrik, air, karbon, panas, bahaya, dan kabel.") },
    { name: t("Ask", "Tanya"), text: t("Put a question in plain words and get the sites, the numbers and the map.", "Tulis pertanyaan dengan bahasa biasa, lalu dapatkan lokasi, angka, dan petanya."), onClick: () => useApp.setState((s) => ({ ask: { ...s.ask, open: true, mode: "find" } })) },
    { href: "/siting", name: t("Siting studio", "Studio lokasi"), text: t("Decide what matters, then see where on Earth a new data center would do the least harm.", "Tentukan yang penting, lalu lihat di mana data center baru paling kecil dampaknya.") },
    { href: "/compare", name: t("Compare", "Bandingkan"), text: t("Put up to four sites side by side, from litres per kWh to earthquakes.", "Sandingkan sampai empat lokasi, dari liter per kWh sampai gempa.") },
    { href: "/sites", name: t("Data centers", "Data center"), text: t(`Search, sort and download all ${int(f.sites, lang)} sites in ${f.countries} countries.`, `Cari, urutkan, dan unduh ${int(f.sites, lang)} lokasi di ${f.countries} negara.`) },
    { href: "/sources", name: t("Sources", "Sumber"), text: t("See where every number comes from, how sure it is, and which feeds are up.", "Lihat asal setiap angka, seberapa yakin, dan umpan mana yang sedang hidup.") },
  ];
  return (
    <nav className={css.doors} aria-label={t("Explore", "Jelajahi")}>
      <h2>{t("Now go anywhere", "Sekarang bebas ke mana saja")}</h2>
      <ul>
        {list.map((d) => {
          const body = (
            <>
              <strong>{d.name}</strong>
              <span>{d.text}</span>
              <Arrow size={24} />
            </>
          );
          return (
            <li key={d.name}>
              {d.href ? (
                <Link href={d.href} prefetch={false}>
                  {body}
                </Link>
              ) : (
                <button type="button" onClick={d.onClick}>
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
