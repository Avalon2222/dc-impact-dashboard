"use client";
import { useLayoutEffect, useRef, useState } from "react";

/** Lebar wadah dalam piksel, supaya teks di grafik tidak ikut melar. */
export function useWidth<T extends HTMLElement>(start = 560) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(start);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setW(Math.max(220, Math.round(el.clientWidth)));
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Batas sumbu yang enak dibaca: 0, 50, 100 dan seterusnya. */
export function nice(lo: number, hi: number, n = 4): number[] {
  const span = Math.max(hi - lo, 1e-9), raw = span / n, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? 10 * p;
  const a = Math.floor(lo / step + 1e-9) * step, out: number[] = [];
  for (let v = a; v < hi + step * 0.999; v += step) out.push(Math.round(v * 1e9) / 1e9);
  return out;
}
