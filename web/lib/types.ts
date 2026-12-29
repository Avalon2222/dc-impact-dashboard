export type Segment = "cloud" | "ai" | "colo" | "telecom" | "other";
export type Status = "operating" | "construction" | "planned";
/** Dari mana sebuah angka berasal: laporan resmi, analis, peta, atau hitungan model. */
export type Basis = "reported" | "analyst" | "mapped" | "model";
export type Grade = "A" | "B" | "C" | "D";

export type Site = {
  i: number;
  id: string;
  name: string;
  op: string;
  seg: Segment;
  status: Status;
  lat: number;
  lon: number;
  iso2: string;
  country: string;
  admin: string;
  city: string;
  mw: number | null;
  mwBasis: Basis | null;
  plan: number | null;
  water: number | null;
  flood: number | null;
  heat: number | null;
  quake: number | null;
  storm: number | null;
  drought: number | null;
  risk: number | null;
  ci: number | null;
  grade: Grade;
  year: number | null;
  area: number | null;
  p25: number | null;
  ws50: number | null;
  gwh: number | null;
  m3: number | null;
  wbx: number | null;
  approx: boolean;
};

export type Range = [number, number, number];
export type RiskKey = "water" | "flood" | "heat" | "quake" | "storm" | "drought";
export type Risk = Record<RiskKey, number | null> & { total: number | null };

export type Report = {
  scope: "site" | "region" | "theatre";
  label: string;
  y: number;
  pue: number | null;
  wue: number | null;
  draw: number | null;
  used: number | null;
  mwh: number | null;
  url: string;
  note?: string | null;
};

export type Power = { v: number; lo?: number; hi?: number; basis: Basis; kind?: string; date?: string | null; url?: string };

export type Building = {
  osm: string;
  name: string | null;
  m2: number;
  h: number | null;
  fl: number | null;
  st: Status;
  mw: number | null;
  r: [number, number][][];
};

export type GridInfo = {
  scope?: "state" | "country";
  area?: string;
  y: number;
  ci: number;
  /** Coal, Gas, Other fossil, Nuclear, Hydro, Wind, Solar, Bioenergy, Other renewables */
  mix: number[];
  hist: [number, number][];
  twh?: number;
  /** Tahun dan pemakaian listrik per orang, kWh setahun. */
  person?: [number, number];
};

export type FrontierPoint = { t: string; mw: number | null; it: number | null; h100: number | null; usd: number | null; air: number | null; catatan: string | null };

export type SiteDetail = {
  id: string;
  name: string;
  op: string;
  seg: Segment;
  status: Status;
  lat: number;
  lon: number;
  approx: boolean;
  iso2: string;
  iso3: string;
  country: string;
  admin: string;
  city: string;
  street: string;
  year: number | null;
  site: string;
  note: string | null;
  area: number;
  land: number | null;
  mw: Power | null;
  plan: Power | null;
  foot: {
    gwh: Range;
    m3: Range | null;
    pue: Range;
    wue: Range;
    pueBasis: string;
    wueBasis: string;
    kt: Range | null;
    gwhBasis?: string;
    gwhYear?: number;
    m3Basis?: string;
    m3Year?: number;
    m3Used?: number | null;
  } | null;
  risk: Risk;
  grade: Grade;
  env: Record<string, number | null> & { wb?: (number | null)[]; tb?: (number | null)[]; qmax?: [number, string, string, number]; cmax?: [string, number, number] };
  grid: GridInfo | null;
  reports: Report[];
  plants: { name: string; mw: number; fuel: string; km: number }[];
  landing: { name: string; km: number; lat: number; lon: number } | null;
  metro: { name: string; km: number; pop: number } | null;
  buildings: Building[];
  lands: [number, number][][][] | [number, number][][];
  osm: string[];
  sources: string[];
  evidence: { url: string; tanggal: string | null; jenis: string }[];
  epoch: {
    mw_kini: number | null;
    h100: number | null;
    usd: number | null;
    pemilik: string | null;
    pemakai: string[];
    chip: string | null;
    garis: FrontierPoint[];
    tautan: { judul: string; url: string }[];
  } | null;
};

export type Country = {
  iso2: string;
  iso3: string;
  name: string;
  continent: string;
  sub: string;
  pop: number;
  n: number;
  operating: number;
  construction: number;
  planned: number;
  mw: number;
  mwLo: number;
  mwHi: number;
  mwKnown: number;
  sized: number;
  gwh: number;
  gwhLo: number;
  gwhHi: number;
  plan: number;
  ref: Official | null;
  risk: number | null;
  stressed: number;
  ops: [string, number][];
  seg: number[];
  grid: GridInfo | null;
  bbox: [number, number, number, number];
};

/** Listrik data center satu negara menurut lembaga resmi atau analis, TWh setahun. */
export type Official = { y: number; twh: number; lo?: number; hi?: number; share?: number; kind: "metered" | "official" | "analyst"; fit: boolean; by: string; url: string; note?: { en: string; id: string } };

export type Operator = {
  name: string;
  slug: string;
  seg: Segment;
  n: number;
  countries: [string, number][];
  nCountries: number;
  mw: number;
  mwKnown: number;
  plan: number;
  construction: number;
  planned: number;
  risk: number | null;
  stressed: number;
  reports: Report[];
};

export type Frontier = { id: string; name: string; op: string; lat: number; lon: number; iso2: string; users: string[]; line: [string, number, number, number][] };

export type Meta = {
  asOf: string;
  osm: string;
  sites: number;
  countries: number;
  operators: number;
  buildings: number;
  floor: number;
  status: Record<Status, number>;
  basis: Record<Basis, number>;
  grade: Record<Grade, number>;
  mw: number;
  mwKnown: number;
  mwLo: number;
  mwHi: number;
  gwh: Range;
  m3: Range;
  kt: Range;
  stressed: number;
  stressed80: number;
  world: GridInfo;
};
