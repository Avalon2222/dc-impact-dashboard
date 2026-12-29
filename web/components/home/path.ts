import type { View } from "@/lib/globe/engine";

const RAD = Math.PI / 180;
type V3 = [number, number, number];
const toV = ([lon, lat]: [number, number]): V3 => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export const ease = (u: number) => {
  const x = Math.max(0, Math.min(1, u));
  return x * x * x * (x * (x * 6 - 15) + 10);
};

/** Kamera di antara dua pandangan: menyusuri lingkaran besar dan mundur dulu kalau jaraknya jauh. */
export function between(a: Required<View>, b: Required<View>, u: number): Required<View> {
  if (u <= 0) return a;
  if (u >= 1) return b;
  const p = toV(a.center), q = toV(b.center);
  const w = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
  const s = Math.sin(w), k0 = s < 1e-4 ? 1 - u : Math.sin((1 - u) * w) / s, k1 = s < 1e-4 ? u : Math.sin(u * w) / s;
  const v = p.map((x, i) => x * k0 + q[i] * k1);
  // Semakin jauh perjalanannya, semakin tinggi kamera naik di tengah jalan.
  const top = Math.min(a.zoom, b.zoom, Math.max(1.5, Math.log2(3.4 / Math.max(w, 0.0004)) + 0.6));
  const straight = mix(a.zoom, b.zoom, u), arc = 4 * u * (1 - u);
  const low = Math.min(a.zoom, b.zoom) - top;
  let turn = b.bearing - a.bearing;
  if (turn > 180) turn -= 360;
  if (turn < -180) turn += 360;
  return {
    center: [Math.atan2(v[1], v[0]) / RAD, Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD],
    zoom: straight - arc * (low + (straight - Math.min(a.zoom, b.zoom)) * (low > 0.5 ? 0.9 : 0.2)),
    pitch: mix(a.pitch, b.pitch, u) * (1 - arc * (low > 1 ? 0.85 : 0)),
    bearing: a.bearing + turn * u,
  };
}
