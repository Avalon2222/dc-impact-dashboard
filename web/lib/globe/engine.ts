import type { CameraOptions, GeoJSONSource, Map as MlMap, MapMouseEvent, PaddingOptions } from "maplibre-gl";
import { LENS, powerT, rampAt, type LensId } from "../lenses";
import type { HazardEvent, Light } from "../store";
import type { Site } from "../types";
import { FlowLayer, SpireLayer, type Spire } from "./marks";
import { baseStyle } from "./style";
import { FieldLayer, HaloLayer, NightLayer } from "./surface";

export type View = { center: [number, number]; zoom: number; pitch?: number; bearing?: number };
type Handlers = {
  hover: (id: string | null, x: number, y: number) => void;
  open: (id: string) => void;
  moved: () => void;
  background: (lat: number, lon: number) => void;
  event: (id: string) => void;
};

const EVENT_COLOR: Record<string, string> = { quake: "#E58BC0", cyclone: "#9AD8E6", storm: "#9AD8E6", flood: "#6FB9E8", fire: "#FF9A55", volcano: "#FF7A5C", drought: "#E5C27A" };
const IVORY: [number, number, number] = [250, 246, 234];
const fc = (features: unknown[]) => ({ type: "FeatureCollection", features }) as never;

/** Pembungkus MapLibre: satu bola dunia yang hidup terus selama pengunjung berpindah halaman. */
export class Engine {
  map!: MlMap;
  private field = new FieldLayer("field");
  private night = new NightLayer("night");
  private halo = new HaloLayer();
  readonly spires = new SpireLayer();
  readonly flows = new FlowLayer();
  private sites: Site[] = [];
  private lens: LensId = "power";
  private ready: Promise<void>;
  private resolve!: () => void;
  private cablesLoaded = false;
  private footprintsLoaded = false;
  private warmed = new Set<string>();
  private spin = 0;
  private spinFrame = 0;
  private around = false;
  private on: Partial<Handlers> = {};
  private lang = "en";
  private frontier: Map<number, number> | null = null;
  private live = true;
  private suiting = false;
  private mounting: Promise<void> | null = null;
  calm = false;
  /** Peta sudah siap menerima perintah kamera. */
  isUp = false;

  constructor() {
    this.ready = new Promise((r) => (this.resolve = r));
  }

  /** Selesai begitu daratan sudah terlihat, supaya pengunjung tidak disambut bola biru polos. */
  land(max = 3500) {
    return new Promise<void>((done) => {
      const look = () => {
        if (!this.map.isSourceLoaded("far")) return;
        this.map.off("sourcedata", look);
        requestAnimationFrame(() => done());
      };
      this.map.on("sourcedata", look);
      look();
      setTimeout(done, max);
    });
  }

  /** Petak untuk pemandangan berikutnya diambil lebih dulu, supaya sudah ada di tembolok saat kamera tiba. */
  warm(v: View) {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (!this.map || net?.saveData) return;
    const box = this.map.getContainer();
    const [lon, lat] = v.center, s = Math.sin((lat * Math.PI) / 180);
    const fx = lon / 360 + 0.5, fy = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
    const take = (url: string | undefined, z: number, px: number) => {
      if (!url) return;
      const n = 2 ** z, w = Math.min(2, box.clientWidth / px / 2), h = Math.min(2, box.clientHeight / px / 2);
      for (let y = Math.max(0, Math.floor(fy * n - h)); y <= Math.min(n - 1, Math.floor(fy * n + h)); y++)
        for (let x = Math.floor(fx * n - w); x <= Math.floor(fx * n + w); x++) {
          const at = url.replace("{z}", String(z)).replace("{y}", String(y)).replace("{x}", String(((x % n) + n) % n));
          if (this.warmed.has(at)) continue;
          this.warmed.add(at);
          fetch(at, { priority: "low" }).then((r) => r.arrayBuffer()).catch(() => {});
        }
    };
    const tiles = (id: string) => (this.map!.getSource(id) as { tiles?: string[] } | undefined)?.tiles?.[0];
    const z = v.zoom;
    if (z > 3) take(tiles("dem"), Math.min(12, Math.round(z + 1)), 256);
    take(tiles("osm"), Math.max(0, Math.min(14, Math.floor(z))), 512);
    if (z > 11) take(tiles("sat"), Math.min(18, Math.round(z + 1)), 256);
  }

  whenReady() {
    return this.ready;
  }

  handle(h: Partial<Handlers>) {
    this.on = { ...this.on, ...h };
  }

  mount(el: HTMLElement, opt: { lang: string; view: View; light: Light; calm: boolean }): Promise<void> {
    if (this.mounting) return this.mounting;
    this.mounting = this.start(el, opt);
    return this.mounting;
  }

  private async start(el: HTMLElement, opt: { lang: string; view: View; light: Light; calm: boolean }) {
    const ml = await import("maplibre-gl");
    ml.setWorkerUrl("/vendor/maplibre-worker.mjs");
    this.lang = opt.lang;
    this.calm = opt.calm;
    this.flows.still = opt.calm;
    const map = new ml.Map({
      container: el,
      style: baseStyle(opt.lang, window.location.origin),
      ...opt.view,
      minZoom: 0.6,
      maxZoom: 18,
      maxPitch: 72,
      attributionControl: false,
      fadeDuration: opt.calm ? 0 : 220,
      canvasContextAttributes: { antialias: true, powerPreference: "high-performance" },
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      dragRotate: true,
      renderWorldCopies: false,
    });
    this.map = map;
    map.addControl(new ml.AttributionControl({ compact: true }), "bottom-left");
    map.touchZoomRotate.enableRotation();
    map.on("error", (e) => {
      // Petak yang gagal dimuat tidak boleh membanjiri konsol pengunjung.
      if (process.env.NODE_ENV !== "production") console.warn("map", e.error?.message);
    });
    await new Promise<void>((r) => map.once("style.load", () => r()));
    this.halo.paper = opt.light === "day";
    map.addLayer(this.halo, "sea");
    map.addLayer(this.field, "shade-far");
    map.addLayer(this.night, "cables");
    map.addLayer(this.flows, "landings");
    map.addLayer(this.spires, "picks");
    this.tidyCredits(el);
    this.wire();
    // Dipakai tes otomatis untuk menunggu dan mengatur kamera.
    (window as unknown as { aquarius?: unknown }).aquarius = this;
    this.isUp = true;
    this.resolve();
  }

  /** Sumber peta tampil utuh beberapa detik, lalu mengecil jadi tombol "i". */
  private tidyCredits(el: HTMLElement) {
    const box = el.querySelector(".maplibregl-ctrl-attrib");
    if (!box) return;
    const fold = () => {
      box.classList.remove("maplibregl-compact-show");
      box.removeAttribute("open");
    };
    const o = new MutationObserver(() => {
      if (!box.classList.contains("maplibregl-compact-show")) return;
      o.disconnect();
      // Di layar kecil tulisan panjangnya menutupi peta, jadi langsung dilipat.
      if (window.innerWidth < 900) fold();
      else setTimeout(fold, 5000);
    });
    o.observe(box, { attributes: true, attributeFilter: ["class"] });
  }

  private wire() {
    const map = this.map;
    let last: string | null = null;
    const pick = (e: MapMouseEvent) => {
      const f = map.queryRenderedFeatures(e.point, { layers: ["dots-hit"] });
      if (!f.length) return null;
      // Kalau beberapa kampus bertumpuk, pilih yang paling dekat dengan kursor.
      let best: string | null = null;
      let d = Infinity;
      for (const x of f) {
        const g = x.geometry as unknown as { coordinates: [number, number] };
        const p = map.project(g.coordinates);
        const k = Math.hypot(p.x - e.point.x, p.y - e.point.y) - (x.properties.r as number);
        if (k < d) {
          d = k;
          best = x.properties.id as string;
        }
      }
      return best;
    };
    map.on("mousemove", (e) => {
      if (map.isMoving()) return;
      const id = pick(e);
      const ev = !id && map.getLayoutProperty("event-core", "visibility") === "visible" ? map.queryRenderedFeatures(e.point, { layers: ["event-halo"] })[0] : null;
      map.getCanvas().style.cursor = id || ev ? "pointer" : "";
      if (id !== last || id) this.on.hover?.(id, e.point.x, e.point.y);
      last = id;
    });
    map.on("mouseout", () => {
      last = null;
      this.on.hover?.(null, 0, 0);
    });
    map.on("movestart", () => {
      if (last) {
        last = null;
        this.on.hover?.(null, 0, 0);
      }
    });
    map.on("click", (e) => {
      const id = pick(e);
      if (id) return this.on.open?.(id);
      if (map.getLayoutProperty("event-core", "visibility") === "visible") {
        const f = map.queryRenderedFeatures(e.point, { layers: ["event-halo"] })[0];
        if (f) return this.on.event?.(f.properties.id as string);
      }
      this.on.background?.(e.lngLat.lat, e.lngLat.lng);
    });
    map.on("moveend", () => {
      if (!this.spin) this.on.moved?.();
    });
    for (const n of ["mousedown", "touchstart", "wheel"] as const) map.on(n, () => this.rotate(0));
    map.on("zoom", () => {
      if (map.getZoom() > 9.5) this.loadFootprints();
    });
  }

  setLang(lang: string) {
    if (!this.map || lang === this.lang) return;
    this.lang = lang;
    const e = ["coalesce", ["get", `name:${lang}`], ["get", "name:latin"], ["get", "name"]];
    for (const l of ["l-ocean", "l-country", "l-state", "l-city", "l-town", "l-road"]) this.map.setLayoutProperty(l, "text-field", e as never);
  }

  setLight(light: Light) {
    this.halo.paper = light === "day";
    this.map?.triggerRepaint();
  }

  /** Tampilkan sekumpulan kampus dengan warna sesuai lensa yang aktif. */
  setSites(sites: Site[], lens: LensId = this.lens) {
    this.sites = sites;
    this.lens = lens;
    this.paint();
  }

  /** Untuk garis waktu: daya kampus pada satu tanggal, atau null untuk kembali ke hari ini. */
  setFrontier(mw: Map<number, number> | null) {
    this.frontier = mw;
    this.paint();
  }

  private paint() {
    if (!this.map?.getSource("sites")) return;
    const power = this.lens === "power";
    const ramp = LENS.power.ramp;
    const features: unknown[] = [];
    const spires: Spire[] = [];
    for (const s of this.sites) {
      const mw = this.frontier ? (this.frontier.get(s.i) ?? null) : s.status === "operating" ? s.mw : null;
      const t = powerT(mw);
      const idle = mw === null || mw <= 0;
      if (this.frontier && idle) continue;
      const rgb = power ? (idle ? ([176, 188, 184] as [number, number, number]) : rampAt(ramp, 0.12 + t * 0.88)) : IVORY;
      const r = 1.6 + t * 4.4;
      features.push({ type: "Feature", geometry: { type: "Point", coordinates: [s.lon, s.lat] }, properties: { i: s.i, id: s.id, name: s.name.startsWith("Unnamed") ? "" : s.name, r, c: `rgb(${rgb.join(",")})`, mw: mw ?? 0 } });
      if (!idle) spires.push({ lat: s.lat, lon: s.lon, h: 3 + 118 * t ** 2.1, color: rgb, alpha: power ? 0.95 : 0.8 });
    }
    // Yang terbesar digambar paling akhir supaya tidak tertutup tetangganya.
    spires.sort((a, b) => a.h - b.h);
    (this.map.getSource("sites") as GeoJSONSource).setData(fc(features));
    this.spires.set(spires);
  }

  async setLens(lens: LensId, fieldId?: string) {
    await this.ready;
    this.lens = lens;
    const L = LENS[lens];
    const f = L.fields.find((x) => x.id === fieldId) ?? L.fields[0] ?? null;
    this.field.show(f ? { src: f.src, ramp: L.ramp, lo: f.lo, hi: f.hi, gamma: f.gamma ?? 1, alpha: 0.8 } : null);
    this.mood(Boolean(f));
    this.flows.visible = lens === "network";
    this.map.setPaintProperty("cables", "line-opacity", lens === "network" ? 0.42 : 0);
    this.map.setPaintProperty("landings", "circle-opacity", lens === "network" ? 0.95 : 0);
    this.map.setPaintProperty("landings", "circle-stroke-opacity", lens === "network" ? 0.9 : 0);
    this.showEvents(lens === "hazard");
    if (lens === "network") this.loadCables();
    this.paint();
  }

  onFieldError(fn: (src: string) => void) {
    this.field.onError = fn;
  }

  /** Warnai daratan menurut kecocokan. Null mengembalikan tampilan lensa biasa. */
  setSuitability(w: number[] | null, ramp: string[]) {
    return this.ready.then(() => {
      this.suiting = Boolean(w);
      this.map.setPaintProperty("water", "fill-color", w ? "#0B2B35" : "#1E5A66");
      this.mood();
      return this.field.showSuitability(w, ramp);
    });
  }

  private mood(field = this.field.active) {
    this.night.dark = this.suiting || field ? 0.26 : this.lens === "network" ? 0.6 : 0.68;
    this.night.lamps = this.suiting ? 0.12 : field ? 0.25 : 1;
  }

  private async loadCables() {
    if (this.cablesLoaded) return;
    this.cablesLoaded = true;
    try {
      const d = (await (await fetch("/data/cables.json")).json()) as { cables: { id: string; name: string; l: [number, number][][] }[]; landings: [string, number, number][] };
      (this.map.getSource("cables") as GeoJSONSource).setData(fc(d.cables.map((c) => ({ type: "Feature", geometry: { type: "MultiLineString", coordinates: c.l }, properties: { id: c.id, name: c.name } }))));
      (this.map.getSource("landings") as GeoJSONSource).setData(fc(d.landings.map(([name, lon, lat]) => ({ type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] }, properties: { name } }))));
      this.flows.set(d.cables.flatMap((c) => c.l));
    } catch {
      this.cablesLoaded = false;
    }
  }

  private async loadFootprints() {
    if (this.footprintsLoaded) return;
    this.footprintsLoaded = true;
    try {
      const d = (await (await fetch("/data/footprints.json")).json()) as [number, number | null, [number, number][][]][];
      (this.map.getSource("footprints") as GeoJSONSource).setData(fc(d.map(([i, h, r]) => ({ type: "Feature", geometry: { type: "Polygon", coordinates: r }, properties: { i, h: h ?? 14 } }))));
    } catch {
      this.footprintsLoaded = false;
    }
  }

  setEvents(ev: HazardEvent[]) {
    this.ready.then(() =>
      (this.map.getSource("events") as GeoJSONSource).setData(fc(ev.map((e) => ({ type: "Feature", geometry: { type: "Point", coordinates: [e.lon, e.lat] }, properties: { id: e.id, level: e.level, color: EVENT_COLOR[e.kind] } })))),
    );
  }

  showEvents(on: boolean) {
    for (const l of ["event-halo", "event-core"]) this.map.setLayoutProperty(l, "visibility", on ? "visible" : "none");
  }

  focus(s: { lat: number; lon: number } | null) {
    this.ready.then(() => (this.map.getSource("focus") as GeoJSONSource).setData(fc(s ? [{ type: "Feature", geometry: { type: "Point", coordinates: [s.lon, s.lat] }, properties: {} }] : [])));
  }

  setPicks(p: { lat: number; lon: number; n: string }[]) {
    this.ready.then(() => (this.map.getSource("picks") as GeoJSONSource).setData(fc(p.map((x) => ({ type: "Feature", geometry: { type: "Point", coordinates: [x.lon, x.lat] }, properties: { n: x.n } })))));
  }

  pad(p: PaddingOptions, animate = true) {
    this.ready.then(() => {
      if (animate && !this.calm) this.map.easeTo({ padding: p, duration: 700 });
      else this.map.setPadding(p);
    });
  }

  fly(v: View & { padding?: PaddingOptions; speed?: number; duration?: number }) {
    this.rotate(0);
    return this.ready.then(() => {
      if (this.calm) this.map.jumpTo(v as CameraOptions);
      else this.map.flyTo({ ...v, curve: 1.42, speed: v.speed ?? 1.1, maxDuration: 5200, essential: true, ...(v.duration ? { duration: v.duration } : {}) });
    });
  }

  /** Arahkan kamera supaya sebagian besar titik ini terlihat. Lima persen yang paling pinggir diabaikan. */
  fitSites(sites: { lat: number; lon: number }[], closest = 8.5) {
    if (!sites.length) return;
    const lat = sites.map((x) => x.lat).sort((a, b) => a - b);
    // Pusat bujur dihitung di lingkaran, supaya kawasan yang melintasi garis tanggal tetap utuh.
    const rad = Math.PI / 180, mid = Math.atan2(sites.reduce((a, x) => a + Math.sin(x.lon * rad), 0), sites.reduce((a, x) => a + Math.cos(x.lon * rad), 0)) / rad;
    const lon = sites.map((x) => ((x.lon - mid + 540) % 360) - 180).sort((a, b) => a - b);
    const q = (l: number[], p: number) => l[Math.min(l.length - 1, Math.floor(l.length * p))];
    const span = Math.max(q(lat, 0.95) - q(lat, 0.05), (q(lon, 0.95) - q(lon, 0.05)) * 0.7, 0.5);
    const low = window.innerWidth < 760 ? 1.05 : 2;
    if (span > 95) {
      // Tersebar ke lebih dari satu belahan bumi: hadapkan sisi yang paling banyak isinya.
      const near = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.sin(a.lat * rad) * Math.sin(b.lat * rad) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((a.lon - b.lon) * rad);
      const some = sites.length > 160 ? sites.filter((_, i) => i % Math.ceil(sites.length / 160) === 0) : sites;
      const top = some.map((a) => ({ a, n: some.reduce((k, b) => k + Math.max(0, near(a, b)) ** 2, 0) })).sort((x, y) => y.n - x.n)[0].a;
      return this.fly({ center: [top.lon, top.lat * 0.75], zoom: low });
    }
    return this.fly({ center: [mid + (q(lon, 0.05) + q(lon, 0.95)) / 2, (q(lat, 0.05) + q(lat, 0.95)) / 2], zoom: Math.min(closest, Math.max(low, Math.log2(300 / span) - (window.innerWidth < 760 ? 0.6 : 0))) });
  }

  /** Kamera yang digerakkan gulungan halaman, dipanggil setiap bingkai. */
  pose(v: View, padding: PaddingOptions) {
    this.map.jumpTo({ ...v, padding });
  }

  /** Kampus yang benar-benar terlihat: di sisi depan bola dan di dalam area yang tidak tertutup panel. */
  inView(sites: Site[]): Site[] {
    const map = this.map;
    if (!map) return sites;
    const c = map.getCenter();
    const rad = Math.PI / 180;
    const cv = map.getCanvas();
    const W = cv.clientWidth, H = cv.clientHeight;
    const p = map.getPadding();
    // Ambang cakrawala: semakin dekat kamera, semakin sempit piringan bumi yang terlihat.
    const R = (512 * 2 ** map.getZoom()) / (2 * Math.PI) / Math.cos(c.lat * rad);
    const eye = 1 + (H * 1.5) / R;
    const edge = map.getPitch() > 5 ? -0.1 : 1 / eye;
    const cl = Math.cos(c.lat * rad), sl = Math.sin(c.lat * rad);
    return sites.filter((s) => {
      const d = sl * Math.sin(s.lat * rad) + cl * Math.cos(s.lat * rad) * Math.cos((s.lon - c.lng) * rad);
      if (d < edge) return false;
      const q = map.project([s.lon, s.lat]);
      return q.x > (p.left ?? 0) - 8 && q.x < W - (p.right ?? 0) + 8 && q.y > (p.top ?? 0) - 8 && q.y < H - (p.bottom ?? 0) + 8;
    });
  }

  /** Bola berputar pelan selama belum disentuh. Kecepatan dalam derajat per detik. */
  rotate(speed: number) {
    this.spin = this.calm ? 0 : speed;
    this.around = false;
    cancelAnimationFrame(this.spinFrame);
    if (!this.spin) return;
    let t = performance.now();
    const step = (now: number) => {
      if (!this.spin || !this.map) return;
      const dt = Math.min(64, now - t);
      t = now;
      if (this.live && !this.map.isMoving()) {
        if (this.around) this.map.jumpTo({ bearing: this.map.getBearing() + (this.spin * dt) / 1000 });
        else {
          const c = this.map.getCenter();
          this.map.jumpTo({ center: [c.lng + (this.spin * dt) / 1000, c.lat] });
        }
      }
      this.spinFrame = requestAnimationFrame(step);
    };
    this.spinFrame = requestAnimationFrame(step);
  }

  /** Kamera mengitari satu lokasi pelan-pelan sampai peta disentuh. */
  orbit(speed: number) {
    this.rotate(speed);
    this.around = true;
  }

  /** Jeda gambar ketika bola tidak terlihat, supaya baterai pengunjung hemat. */
  setLive(on: boolean) {
    this.live = on;
    this.flows.still = this.calm || !on;
    if (on) this.map?.triggerRepaint();
  }
}

let engine: Engine | null = null;
export const getEngine = () => (engine ??= new Engine());
