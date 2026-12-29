import type { Text } from "./i18n";
import type { Site } from "./types";

export type LensId = "power" | "water" | "carbon" | "heat" | "hazard" | "network";

/** Bidang warna di permukaan bumi. Nilai byte dipetakan ke 0..1 lalu diwarnai memakai `ramp`. */
export type Field = {
  id: string;
  label: Text;
  src: string;
  lo: number;
  hi: number;
  gamma?: number;
  note: Text;
};

export type Lens = {
  id: LensId;
  name: Text;
  question: Text;
  about: Text;
  ramp: string[];
  /** Tanda di bawah skala warna, dari kiri ke kanan. */
  ticks: Text[];
  scale: Text;
  fields: Field[];
  /** Nilai yang dipakai untuk urutan daftar. */
  key: keyof Site;
};

const g = (n: string) => `/data/grid/${n}.png`;

export const LENSES: Lens[] = [
  {
    id: "power",
    name: { en: "Power", id: "Listrik" },
    question: { en: "How much electricity does it pull?", id: "Seberapa besar listrik yang ditarik?" },
    about: {
      en: "Each spire is one campus. Its height and color show the power running there today, in megawatts.",
      id: "Setiap tiang adalah satu kampus. Tinggi dan warnanya menunjukkan daya yang berjalan di sana hari ini, dalam megawatt.",
    },
    ramp: ["#7A3E14", "#B5641B", "#E08E2B", "#FFBE55", "#FFEBBE"],
    ticks: ["1", "10", "100", "1,000"],
    scale: { en: "Megawatts running", id: "Megawatt berjalan" },
    fields: [],
    key: "mw",
  },
  {
    id: "water",
    name: { en: "Water", id: "Air" },
    question: { en: "Is there enough water around it?", id: "Cukupkah air di sekitarnya?" },
    about: {
      en: "Baseline water stress compares what people, farms and industry withdraw with what rivers and aquifers refill.",
      id: "Tekanan air membandingkan air yang diambil warga, sawah, dan industri dengan yang diisi ulang sungai dan air tanah.",
    },
    ramp: ["#1F7683", "#6FA9AB", "#D5CFBC", "#D08A4E", "#9C3516"],
    ticks: [
      { en: "Plenty", id: "Cukup" },
      { en: "Medium", id: "Sedang" },
      { en: "Extreme", id: "Ekstrem" },
    ],
    scale: { en: "Water stress", id: "Tekanan air" },
    fields: [
      { id: "now", label: { en: "Today", id: "Kini" }, src: g("stress"), lo: 0, hi: 250, note: "WRI Aqueduct 4.0, baseline" },
      { id: "2030", label: "2030", src: g("stress30"), lo: 0, hi: 250, note: "WRI Aqueduct 4.0, SSP3 RCP 7.0" },
      { id: "2050", label: "2050", src: g("stress50"), lo: 0, hi: 250, note: "WRI Aqueduct 4.0, SSP3 RCP 7.0" },
    ],
    key: "water",
  },
  {
    id: "carbon",
    name: { en: "Carbon", id: "Karbon" },
    question: { en: "How clean is the grid that feeds it?", id: "Seberapa bersih listrik pemasoknya?" },
    about: {
      en: "Grams of CO₂e released for every kilowatt hour on the local grid. Several grids report live, minute by minute.",
      id: "Gram CO₂e yang lepas untuk setiap kilowatt jam di jaringan setempat. Beberapa jaringan melapor langsung, menit demi menit.",
    },
    ramp: ["#DCE6C8", "#C9BE84", "#B08A4B", "#7E5430", "#3E2415"],
    ticks: ["0", "200", "400", "600", "800+"],
    scale: "gCO₂e / kWh",
    fields: [{ id: "year", label: { en: "Latest year", id: "Tahun terakhir" }, src: g("carbon"), lo: 0, hi: 200, note: "Ember, 2025" }],
    key: "ci",
  },
  {
    id: "heat",
    name: { en: "Heat", id: "Panas" },
    question: { en: "How hard must it work to stay cool?", id: "Seberapa berat mendinginkannya?" },
    about: {
      en: "Wet-bulb temperature sets how much power and water cooling needs. Below about 16 °C, outside air does most of the work.",
      id: "Suhu bola basah menentukan listrik dan air untuk pendinginan. Di bawah sekitar 16 °C, udara luar mengerjakan sebagian besarnya.",
    },
    ramp: ["#F7E7C6", "#F5B96B", "#E27A32", "#B0421A", "#5E1A0B"],
    ticks: ["0°", "7°", "14°", "21°", "28 °C"],
    scale: { en: "Wet-bulb temperature", id: "Suhu bola basah" },
    fields: [
      { id: "live", label: { en: "Now", id: "Sekarang" }, src: "/api/live/heat", lo: 120, hi: 232, note: "NOAA GFS" },
      { id: "year", label: { en: "Average", id: "Rata-rata" }, src: g("wetbulb"), lo: 120, hi: 232, note: "WorldClim 2.1, 1970–2000" },
      { id: "peak", label: { en: "Hottest month", id: "Bulan terpanas" }, src: g("wetbulbmax"), lo: 120, hi: 232, note: "WorldClim 2.1, 1970–2000" },
    ],
    key: "heat",
  },
  {
    id: "hazard",
    name: { en: "Hazards", id: "Bencana" },
    question: { en: "What could knock it out?", id: "Apa yang bisa melumpuhkannya?" },
    about: {
      en: "Long-run flood, earthquake and storm exposure, with today's events from USGS and GDACS drawn on top.",
      id: "Paparan banjir, gempa, dan badai jangka panjang, ditambah kejadian hari ini dari USGS dan GDACS.",
    },
    ramp: ["#EFDDE8", "#D9A3C4", "#BF609A", "#8F2B6C", "#4C0F38"],
    ticks: [
      { en: "Low", id: "Rendah" },
      { en: "High", id: "Tinggi" },
    ],
    scale: { en: "Exposure", id: "Paparan" },
    fields: [
      { id: "flood", label: { en: "Floods", id: "Banjir" }, src: g("riverine"), lo: 0, hi: 250, note: "WRI Aqueduct 4.0" },
      { id: "quake", label: { en: "Earthquakes", id: "Gempa" }, src: g("quakes"), lo: 0, hi: 200, gamma: 0.4, note: "USGS, M5+ since 1976" },
      { id: "storm", label: { en: "Cyclones", id: "Siklon" }, src: g("cyclones"), lo: 0, hi: 40, gamma: 0.5, note: "NOAA IBTrACS since 1980" },
    ],
    key: "risk",
  },
  {
    id: "network",
    name: { en: "Network", id: "Jaringan" },
    question: { en: "How is it wired to the world?", id: "Bagaimana ia tersambung ke dunia?" },
    about: {
      en: "Submarine cables carry nearly all traffic between continents. Campuses gather where they come ashore.",
      id: "Kabel laut membawa hampir semua lalu lintas data antarbenua. Kampus berkumpul di tempat kabel mendarat.",
    },
    ramp: ["#2F6F86", "#4F9FB5", "#86CBD6", "#C5EAEC"],
    ticks: [],
    scale: { en: "Submarine cables", id: "Kabel laut" },
    fields: [],
    key: "mw",
  },
];

export const LENS = Object.fromEntries(LENSES.map((l) => [l.id, l])) as Record<LensId, Lens>;

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Warna di titik t (0..1) sepanjang skala, dicampur di ruang linear supaya tidak kusam. */
export function rampAt(ramp: string[], t: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, t)) * (ramp.length - 1);
  const i = Math.min(Math.floor(x), ramp.length - 2);
  const a = hex(ramp[i]);
  const b = hex(ramp[i + 1]);
  return a.map((v, k) => Math.round(((v / 255) ** 2.2 + ((b[k] / 255) ** 2.2 - (v / 255) ** 2.2) * (x - i)) ** (1 / 2.2) * 255)) as [number, number, number];
}

export const rampCss = (ramp: string[]) => `linear-gradient(90deg, ${ramp.join(", ")})`;

/** Posisi daya di skala log 1..1.000 MW. */
export const powerT = (mw: number | null) => (mw && mw > 0 ? Math.max(0, Math.min(1, Math.log10(mw) / 3)) : 0);
