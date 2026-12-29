type Row = Record<string, string | number | boolean | null>;

const cell = (v: Row[string]) => {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export function toCsv(rows: Row[]): string {
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]);
  return [keys.join(","), ...rows.map((r) => keys.map((k) => cell(r[k])).join(","))].join("\r\n") + "\r\n";
}

export function toGeoJson(rows: (Row & { latitude: number; longitude: number })[]): string {
  return JSON.stringify({
    type: "FeatureCollection",
    license: "Open Database License (ODbL) 1.0. Contains OpenStreetMap data, © OpenStreetMap contributors.",
    features: rows.map(({ latitude, longitude, ...properties }) => ({ type: "Feature", geometry: { type: "Point", coordinates: [longitude, latitude] }, properties })),
  });
}
