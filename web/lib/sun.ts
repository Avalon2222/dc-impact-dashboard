/** Posisi matahari sederhana (galat di bawah 0,5°), cukup untuk garis siang malam dan tema. */
const rad = Math.PI / 180;

export function subsolar(date: Date): { lat: number; lon: number } {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * rad;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / rad;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)) / rad;
  const gmst = (18.697374558 + 24.06570982441908 * d) * 15;
  let lon = (ra - gmst) % 360;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return { lat: dec, lon };
}

/** Tinggi matahari dalam derajat di sebuah titik. */
export function sunAltitude(date: Date, lat: number, lon: number): number {
  const s = subsolar(date);
  const h = (lon - s.lon) * rad;
  return Math.asin(Math.sin(lat * rad) * Math.sin(s.lat * rad) + Math.cos(lat * rad) * Math.cos(s.lat * rad) * Math.cos(h)) / rad;
}

/** Arah kompas matahari, 0 = utara, searah jarum jam. */
export function sunAzimuth(date: Date, lat: number, lon: number): number {
  const s = subsolar(date);
  const h = (lon - s.lon) * rad;
  const y = -Math.sin(h);
  const x = Math.tan(s.lat * rad) * Math.cos(lat * rad) - Math.sin(lat * rad) * Math.cos(h);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

/** Vektor satuan memakai sumbu yang sama dengan bola MapLibre. */
export function sphere(lat: number, lon: number): [number, number, number] {
  const c = Math.cos(lat * rad);
  return [Math.sin(lon * rad) * c, Math.sin(lat * rad), Math.cos(lon * rad) * c];
}
