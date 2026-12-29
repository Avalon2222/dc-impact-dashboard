"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Filter } from "@/lib/filter";
import { join, power } from "@/lib/format";
import { getEngine } from "@/lib/globe/engine";
import { useLang, useT } from "@/lib/i18n";
import { LENS, type LensId } from "@/lib/lenses";
import { useLive, useMounted } from "@/lib/live";
import type { HazardsReply } from "@/lib/liveTypes";
import { useApp } from "@/lib/store";
import type { Segment, Status } from "@/lib/types";
import { lensValue, place } from "@/lib/value";
import { Globe, Locate, Minus, Plus } from "../icons";
import { Dock } from "./Dock";
import { InView } from "./InView";
import { LensPanel } from "./LensPanel";
import css from "./atlas.module.css";

type Tip = { id: string; x: number; y: number } | null;
type Snap = "peek" | "half" | "full";

const HOME = { center: [105, 12] as [number, number], zoom: 2.35, pitch: 0, bearing: 0 };
let lastView: { center: [number, number]; zoom: number; pitch: number; bearing: number } | null = null;

/** Bagian alamat yang menyimpan keadaan peta, supaya bisa dibagikan. */
function readUrl(): { lens?: LensId; field?: string; filter: Filter; at?: [number, number, number] } {
  const q = new URLSearchParams(window.location.search);
  const list = (k: string) => q.get(k)?.split("~").filter(Boolean);
  const lens = q.get("lens") as LensId | null;
  const at = q.get("at")?.split(",").map(Number);
  const mw = Number(q.get("mw"));
  return {
    lens: lens && lens in LENS ? lens : undefined,
    field: q.get("layer") ?? undefined,
    filter: {
      ...(list("country") ? { iso2: list("country") } : {}),
      ...(list("operator") ? { ops: list("operator") } : {}),
      ...(list("status") ? { status: list("status") as Status[] } : {}),
      ...(list("type") ? { seg: list("type") as Segment[] } : {}),
      ...(mw > 0 ? { min: { mw } } : {}),
    },
    at: at?.length === 3 && at.every(Number.isFinite) ? (at as [number, number, number]) : undefined,
  };
}

function writeUrl() {
  const s = useApp.getState();
  const q = new URLSearchParams();
  if (s.lens !== "power") q.set("lens", s.lens);
  const f = s.field[s.lens];
  if (f && f !== LENS[s.lens].fields[0]?.id) q.set("layer", f);
  if (s.filter.iso2?.length) q.set("country", s.filter.iso2.join("~"));
  if (s.filter.ops?.length) q.set("operator", s.filter.ops.join("~"));
  if (s.filter.status?.length) q.set("status", s.filter.status.join("~"));
  if (s.filter.seg?.length) q.set("type", s.filter.seg.join("~"));
  if (s.filter.min?.mw) q.set("mw", String(s.filter.min.mw));
  const m = getEngine().map;
  if (m) {
    const c = m.getCenter();
    q.set("at", `${c.lat.toFixed(2)},${c.lng.toFixed(2)},${m.getZoom().toFixed(1)}`);
  }
  window.history.replaceState(window.history.state, "", `/atlas?${q}`);
}

export function AtlasView() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const atlas = useApp((s) => s.atlas);
  const lens = useApp((s) => s.lens);
  const field = useApp((s) => s.field);
  const filter = useApp((s) => s.filter);
  const visible = useApp((s) => s.visible);
  const [tip, setTip] = useState<Tip>(null);
  const [snap, setSnap] = useState<Snap>("peek");
  const mounted = useMounted();
  const sheet = useRef<HTMLDivElement>(null);
  const { data: hazards } = useLive<HazardsReply>(lens === "hazard" ? "/api/live/hazards" : null, 180_000);

  const recount = useCallback(() => {
    const e = getEngine();
    if (e.map) useApp.setState({ inView: e.inView(useApp.getState().visible) });
  }, []);

  // Masuk: baca alamat, sambungkan kejadian peta, terbang ke pandangan terakhir.
  useEffect(() => {
    const e = getEngine();
    let gone = false;
    const url = readUrl();
    const st = useApp.getState();
    st.setFilter(url.filter);
    if (url.lens) st.setLens(url.lens, url.field);
    st.set({ focus: null });
    void e.whenReady().then(() => {
      if (gone) return;
      const wide = window.innerWidth >= 1020;
      const padding = wide ? { left: 330, right: 372, top: 8, bottom: 130 } : { left: 0, right: 0, top: 0, bottom: 190 };
      e.focus(null);
      const phone = window.innerWidth < 760;
      const home = { ...HOME, zoom: phone ? 1.05 : window.innerWidth < 1300 ? 2 : HOME.zoom };
      const v = url.at ? { center: [url.at[1], url.at[0]] as [number, number], zoom: url.at[2], pitch: 0, bearing: 0 } : (lastView ?? home);
      void e.fly({ ...v, padding, speed: 1.4 });
      e.handle({
        hover: (id, x, y) => setTip(id ? { id, x, y } : null),
        open: (id) => router.push(`/site/${id}`),
        moved: () => {
          recount();
          writeUrl();
        },
        background: () => setTip(null),
        event: (id) => {
          const ev = useApp.getState().events.find((x) => x.id === id);
          if (ev) window.open(ev.url, "_blank", "noopener");
        },
      });
      recount();
    });
    return () => {
      gone = true;
      const m = e.map;
      if (m) {
        const c = m.getCenter();
        lastView = { center: [c.lng, c.lat], zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing() };
      }
      e.handle({ hover: () => {}, open: (id) => router.push(`/site/${id}`), moved: () => {}, background: () => {}, event: () => {} });
      useApp.setState({ inView: null });
    };
  }, [recount, router]);

  useEffect(() => {
    recount();
    if (getEngine().map) writeUrl();
  }, [visible, lens, field, filter, recount]);

  useEffect(() => {
    if (hazards) useApp.setState({ events: hazards.events });
  }, [hazards]);

  // Pilih satu negara: bola langsung menghadap ke sana.
  const country = filter.iso2?.length === 1 ? filter.iso2[0] : null;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!country || !atlas) return;
    const s = atlas.sites.filter((x) => x.iso2 === country);
    if (!s.length) return;
    const lat = s.map((x) => x.lat).sort((a, b) => a - b);
    const lon = s.map((x) => x.lon).sort((a, b) => a - b);
    const q = (l: number[], p: number) => l[Math.min(l.length - 1, Math.floor(l.length * p))];
    const span = Math.max(q(lat, 0.95) - q(lat, 0.05), (q(lon, 0.95) - q(lon, 0.05)) * 0.7, 1.4);
    void getEngine().fly({ center: [(q(lon, 0.05) + q(lon, 0.95)) / 2, (q(lat, 0.05) + q(lat, 0.95)) / 2], zoom: Math.min(8, Math.max(2.4, Math.log2(300 / span))) });
  }, [country, atlas]);

  const nearMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => void getEngine().fly({ center: [p.coords.longitude, p.coords.latitude], zoom: 7 }),
      () => useApp.getState().say(t("Your location is not available", "Lokasimu tidak tersedia")),
      { maximumAge: 600_000, timeout: 8000 },
    );
  };

  // Lembar bawah di ponsel: seret pegangannya, atau ketuk untuk berganti tinggi.
  const drag = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const down = (e: React.PointerEvent) => {
    drag.current = { y: e.clientY, h: sheet.current!.offsetHeight, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = d.y - e.clientY;
    if (Math.abs(dy) > 4) d.moved = true;
    sheet.current!.style.height = `${Math.max(120, d.h + dy)}px`;
    sheet.current!.dataset.drag = "";
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    const el = sheet.current!;
    delete el.dataset.drag;
    el.style.height = "";
    if (!d) return;
    if (!d.moved) return setSnap(snap === "peek" ? "half" : snap === "half" ? "full" : "peek");
    const f = (d.h + d.y - e.clientY) / window.innerHeight;
    setSnap(f > 0.7 ? "full" : f > 0.36 ? "half" : "peek");
  };

  const s = tip ? atlas?.byId.get(tip.id) : null;
  const v = s ? lensValue(s, lens, lang) : null;
  const flip = tip && typeof window !== "undefined" && tip.x > window.innerWidth - 640;

  return (
    <div className={css.atlas}>
      <h1 className="sr">{t("Atlas of the world's data centers", "Atlas data center dunia")}</h1>
      <div className={css.ui} ref={sheet} data-snap={snap}>
        <button type="button" className={css.grip} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={(e) => e.detail === 0 && setSnap(snap === "peek" ? "half" : "peek")} aria-label={snap === "peek" ? t("Open the list", "Buka daftar") : t("Close the list", "Tutup daftar")}>
          <span />
        </button>
        <LensPanel />
        <div className={css.dockBox}>{mounted && <Dock />}</div>
        <InView />
      </div>
      <div className={css.controls}>
        <button type="button" onClick={() => getEngine().map?.zoomIn()} aria-label={t("Zoom in", "Perbesar")}>
          <Plus />
        </button>
        <button type="button" onClick={() => getEngine().map?.zoomOut()} aria-label={t("Zoom out", "Perkecil")}>
          <Minus />
        </button>
        <button type="button" onClick={nearMe} aria-label={t("Near me", "Di dekatku")} title={t("Near me", "Di dekatku")}>
          <Locate />
        </button>
        <button type="button" onClick={() => void getEngine().fly({ ...HOME, zoom: window.innerWidth < 760 ? 1.05 : HOME.zoom })} aria-label={t("Whole Earth", "Seluruh bumi")} title={t("Whole Earth", "Seluruh bumi")}>
          <Globe />
        </button>
      </div>
      {tip && s && v && (
        <div className={css.tip} style={{ left: tip.x, top: tip.y }} data-flip={flip || undefined} aria-hidden="true">
          <strong>{s.name}</strong>
          <span>{place(s, lang)}</span>
          <span className={css.tipValue}>
            {v.color && <i style={{ background: v.color }} />}
            {v.text}
            {lens !== "power" && lens !== "network" && s.mw !== null && <em>{join(power(s.mw, lang))}</em>}
          </span>
        </div>
      )}
    </div>
  );
}
