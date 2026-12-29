import type { Atlas } from "./atlas";
import type { Filter, SortKey } from "./filter";
import type { Lang, Text } from "./i18n";
import { SEG, STATUS, countryName } from "./labels";
import { join, power } from "./format";
import type { RiskKey, Segment, Site, Status } from "./types";

/**
 * Membaca pertanyaan biasa menjadi saringan, tanpa model bahasa. Dipakai kotak pencarian (langsung saat mengetik),
 * alat bantu chatbot, dan jawaban cadangan ketika model bahasa sedang tidak tersedia.
 */
export type Understood = {
  filter: Filter;
  /** Benar bila semua kata penting dalam kalimatnya dikenali. */
  sure: boolean;
  rest: string[];
  places: { label: string; iso2?: string[]; near?: Filter["near"]; admin?: string }[];
  ops: string[];
  risk: RiskKey | "risk" | null;
  /** Ukuran yang ditanyakan: listrik, air, daya, karbon, atau jumlahnya. */
  about: SortKey | "count" | null;
  nearMe: boolean;
  compare: boolean;
};

export const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const clean = (s: string) => fold(s).replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}.,&@+-]+/gu, " ").replace(/[.,]+(?=\s|$)/g, "").trim();

export const REGIONS: { id: string; name: Text; words: string[]; iso: string[] }[] = [
  { id: "sea", name: { en: "Southeast Asia", id: "Asia Tenggara" }, words: ["southeast asia", "south east asia", "asean", "asia tenggara"], iso: "ID MY SG TH VN PH KH LA MM BN TL".split(" ") },
  { id: "gulf", name: { en: "the Middle East", id: "Timur Tengah" }, words: ["middle east", "gulf states", "the gulf", "timur tengah"], iso: "AE SA QA BH KW OM IR IQ IL JO LB YE SY TR".split(" ") },
  { id: "nordic", name: { en: "the Nordics", id: "kawasan Nordik" }, words: ["nordics", "nordic", "scandinavia", "skandinavia", "nordik"], iso: "SE NO FI DK IS".split(" ") },
  { id: "eu", name: { en: "Europe", id: "Eropa" }, words: ["european union", "europe", "eropa", "uni eropa"], iso: "AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IM IS IT LT LU LV MD ME MK MT NL NO PL PT RO RS RU SE SI SK UA".split(" ") },
  { id: "africa", name: { en: "Africa", id: "Afrika" }, words: ["africa", "afrika"], iso: "AO BW CD CI CM CV DJ DZ EG ET GH KE LS LY MA MG MU MZ NA NE NG RW SN TN TZ UG ZA ZM ZW".split(" ") },
  { id: "latam", name: { en: "Latin America", id: "Amerika Latin" }, words: ["latin america", "south america", "amerika latin", "amerika selatan"], iso: "AR BO BR CL CO CR CU CW DO EC GT HN JM MX NI PA PE PR PY SV TT UY VE".split(" ") },
  { id: "asia", name: { en: "Asia", id: "Asia" }, words: ["asia"], iso: "AM AZ BD CN GE HK ID IN JP KH KR KZ LA LK MM MN MO MV MY NP PH PK SG TH TW UZ VN BN TL".split(" ") },
  { id: "oceania", name: { en: "Oceania", id: "Oseania" }, words: ["oceania", "oseania"], iso: "AU NZ PG FJ NR TV".split(" ") },
  { id: "na", name: { en: "North America", id: "Amerika Utara" }, words: ["north america", "amerika utara"], iso: ["US", "CA"] },
];

const COUNTRY_WORDS: Record<string, string> = {
  usa: "US", us: "US", "u.s": "US", "u.s.a": "US", america: "US", amerika: "US", "amerika serikat": "US", uk: "GB", britain: "GB", "great britain": "GB", england: "GB", inggris: "GB", scotland: "GB", uae: "AE", emirates: "AE", korea: "KR", holland: "NL",
  czechia: "CZ", turkiye: "TR", macau: "MO", hongkong: "HK", "ivory coast": "CI", "cape verde": "CV", viet: "VN", "viet nam": "VN", congo: "CD",
};
const OP_WORDS: Record<string, string> = {
  aws: "Amazon Web Services", amazon: "Amazon Web Services", azure: "Microsoft", facebook: "Meta", ntt: "NTT Global Data Centers", stack: "STACK Infrastructure", ovh: "OVHcloud", stt: "STT GDC", compass: "Compass Datacenters", "vantage data centers": "Vantage", "aligned data centers": "Aligned", dci: "DCI Indonesia",
};
/** Kata biasa yang kebetulan juga nama kota atau operator. */
const COMMON = new Set("reading orange switch nice best mobile bath split most same data center power water live near over under global edge core first prime ski nos claro ice rise swan hof visa sentul central north south east west apple tim".split(" "));

const RISK_WORDS: [RiskKey | "risk", string[]][] = [
  ["water", ["water stress", "water stressed", "water-stressed", "water scarcity", "water scarce", "water shortage", "short of water", "short on water", "running out of water", "tekanan air", "krisis air", "kekurangan air", "kelangkaan air", "langka air", "rawan air"]],
  ["flood", ["flood risk", "flooding", "floods", "flood", "banjir", "rob"]],
  ["quake", ["earthquakes", "earthquake", "seismic", "quakes", "quake", "gempa bumi", "gempa"]],
  ["storm", ["cyclones", "cyclone", "hurricanes", "hurricane", "typhoons", "typhoon", "storms", "storm", "topan", "siklon", "badai"]],
  ["drought", ["droughts", "drought", "kekeringan"]],
  ["heat", ["heatwave", "heat", "hottest", "hot", "terpanas", "panas"]],
  ["risk", ["overall risk", "climate risk", "hazards", "hazard", "risky", "riskiest", "risks", "risk", "disasters", "disaster", "natural disaster", "paling berisiko", "berisiko", "risiko", "bencana", "bahaya", "dangerous", "threatened", "exposed", "safest", "safe", "paling aman", "aman"]],
];
const SEG_WORDS: [Segment, string[]][] = [
  ["ai", ["ai data centers", "ai campuses", "ai campus", "ai compute", "ai factories", "ai", "kampus ai", "artificial intelligence"]],
  ["cloud", ["hyperscalers", "hyperscaler", "hyperscale", "cloud regions", "cloud"]],
  ["colo", ["colocation", "colo", "kolokasi"]],
  ["telecom", ["telecommunications", "telecom", "telekomunikasi", "telco"]],
];
const STATUS_WORDS: [Status, string[]][] = [
  ["construction", ["under construction", "being built", "in construction", "are building", "is building", "building", "sedang dibangun", "lagi dibangun", "dibangun", "pembangunan"]],
  ["planned", ["planned", "planning", "announced", "proposed", "pipeline", "upcoming", "future", "direncanakan", "rencana", "bakal dibangun", "akan dibangun"]],
  ["operating", ["operating", "operational", "in operation", "already running", "beroperasi", "aktif"]],
];
const MOST = ["biggest", "largest", "most powerful", "highest", "most", "top", "worst", "terbesar", "paling besar", "tertinggi", "paling tinggi", "terbanyak", "paling banyak", "paling", "high", "tinggi", "extreme", "ekstrem", "severe", "parah", "heaviest", "greatest", "thirstiest", "dirtiest", "terkotor", "paling kotor", "boros"];
const LEAST = ["lowest", "smallest", "least", "safest", "safe", "cleanest", "terendah", "paling rendah", "terkecil", "paling kecil", "tersedikit", "paling sedikit", "paling aman", "teraman", "aman", "terbersih", "paling bersih", "low", "rendah", "minimal", "without", "tanpa"];
const STOP = new Set(
  ("a an the of in on at to for from by with and or is are was were be been being do does did has have had it its this that these those there here which what where who when why how many much show me find list give tell get see any all every each some " +
    "data center centers centre centres datacenter datacenters dc campus campuses site sites facility facilities location locations place places building buildings world worlds global globally earth planet countries country area areas region regions province state city around near nearby close within into about than more less over under above below between per up " +
    "run runs running ran operated owned own owns operator operators company companies use uses used using consume consumes consumption need needs drink drinks currently now today right please can could would should will might i we you they them their our my your not no as if so also only just number count total sum average mean amount level levels index score exposed exposure facing face " +
    "yang di ke dari dan atau ini itu ada apa mana siapa kapan kenapa bagaimana gimana berapa banyak jumlah total tampilkan tunjukkan cari carikan lihat kasih tau tahu daftar semua setiap tiap pusat lokasi tempat gedung bangunan dunia negara kota wilayah daerah provinsi sekitar dekat dalam lebih kurang punya milik oleh dengan untuk pada adalah bisa mau tolong dong bro ya nih sih saja aja sekarang hari saat perusahaan pemakaian memakai pakai makai dipakai butuh memiliki paling besar kecil skor tingkat kena rawan situs fasilitas").split(" "),
);

type Index = { countries: [string, string][]; ops: [string, string][]; cities: Map<string, Site[]>; admins: Map<string, { admin: string; iso2: string; sites: Site[] }> };
const kept = new WeakMap<Atlas, Index>();

function index(a: Atlas): Index {
  let x = kept.get(a);
  if (x) return x;
  const countries: [string, string][] = Object.entries(COUNTRY_WORDS);
  for (const c of a.countries) countries.push([fold(c.name), c.iso2], [fold(countryName(c.iso2, c.name, "id")), c.iso2]);
  const ops: [string, string][] = a.ops.filter((o) => o.length > 1).map((o) => [clean(o), o]);
  for (const [w, o] of Object.entries(OP_WORDS)) if (a.ops.includes(o)) ops.push([w, o]);
  const cities: Index["cities"] = new Map(), admins: Index["admins"] = new Map();
  for (const s of a.sites) {
    const c = clean(s.city), d = clean(s.admin);
    if (c.length > 2) cities.set(c, [...(cities.get(c) ?? []), s]);
    if (d.length > 3) {
      const k = admins.get(d);
      if (!k) admins.set(d, { admin: s.admin, iso2: s.iso2, sites: [s] });
      else if (k.iso2 === s.iso2) k.sites.push(s);
    }
  }
  const long = (p: [string, string], q: [string, string]) => q[0].length - p[0].length;
  x = { countries: countries.sort(long), ops: ops.sort(long), cities, admins };
  kept.set(a, x);
  return x;
}

const PROVINCE: Record<string, string> = { "jawa barat": "west java", "jawa timur": "east java", "jawa tengah": "central java", "kepulauan riau": "riau islands", kepri: "riau islands", "virginia utara": "virginia", "northern virginia": "virginia", nova: "virginia" };

export function interpret(question: string, atlas: Atlas): Understood {
  const x = index(atlas);
  let q = ` ${clean(question)} `;
  const has = (w: string) => q.includes(` ${w} `);
  const take = (w: string) => {
    if (!w || !has(w)) return false;
    q = q.split(` ${w} `).join(" ¦ ").replace(/ +/g, " ");
    return true;
  };
  const takeAny = (ws: string[]) => [...ws].sort((a, b) => b.length - a.length).filter(take).length > 0;
  const f: Filter = {};
  const places: Understood["places"] = [];
  const nearMe = takeAny(["near me", "nearest to me", "closest to me", "around me", "my location", "dekat saya", "dekat aku", "dekat gue", "dekat gw", "sekitarku", "di dekatku", "terdekat", "nearest", "closest"]);
  const compare = takeAny(["compare", "comparison", "versus", "vs", "bandingkan", "perbandingan", "dibanding", "dibandingkan", "bandingin"]);

  // Angka daya: "over 100 MW", "di atas 1 GW".
  q = q.replace(/ (over|above|more than|at least|greater than|bigger than|larger than|lebih dari|di atas|diatas|minimal|under|below|less than|smaller than|kurang dari|di bawah|dibawah|maksimal)? ?>?=? ?(\d+(?:[.,]\d+)?) ?(mw|gw|megawatts?|gigawatts?) /g, (_, w: string | undefined, n: string, u: string) => {
    const mw = Number(n.replace(",", ".")) * (u.startsWith("g") ? 1000 : 1);
    if (w && /under|below|less|smaller|kurang|bawah|maks/.test(w)) f.max = { ...f.max, mw };
    else f.min = { ...f.min, mw };
    return " ¦ ";
  });

  const limit = q.match(/ (?:top|first|teratas) (\d{1,2}) | (\d{1,2}) (?=biggest|largest|terbesar|most|paling|data)/);
  if (limit) {
    f.limit = Number(limit[1] ?? limit[2]);
    q = q.replace(limit[1] ?? limit[2], "¦");
  }

  for (const [w, op] of x.ops) {
    if (w.length < 3 && !["bt", "xo"].includes(w)) continue;
    if (COMMON.has(w) && !new RegExp(` (by|from|milik|operator) ${w} `).test(q) && q.trim() !== w) continue;
    if (x.countries.some((c) => c[0] === w)) continue;
    if (take(w) && !f.ops?.includes(op)) f.ops = [...(f.ops ?? []), op];
  }

  // Tempat: kawasan, negara, provinsi, lalu kota.
  for (const r of REGIONS) if (takeAny(r.words)) places.push({ label: typeof r.name === "string" ? r.name : r.name.en, iso2: r.iso });
  for (const [w, iso] of x.countries) {
    if (w === "georgia" && / (atlanta|us|usa) /.test(q)) continue;
    // "us" kecil hampir selalu kata ganti, kecuali ditulis besar atau didahului "the".
    if (w === "us" && !/\bUS\b|\bthe us\b|\bin us\b/.test(question)) continue;
    if (take(w)) places.push({ label: atlas.countries.find((c) => c.iso2 === iso)?.name ?? iso, iso2: [iso] });
  }
  for (const [w, e] of Object.entries(PROVINCE)) if (has(w)) q = q.replace(` ${w} `, ` ${e} `);
  const spots = [...new Set([...x.admins.keys(), ...x.cities.keys()])].filter((w) => has(w) && !COMMON.has(w) && !STOP.has(w)).sort((a, b) => b.length - a.length);
  for (const w of spots) {
    if (!has(w)) continue;
    const c = x.cities.get(w), d = x.admins.get(w);
    // Nama yang sekaligus kota dan provinsi (Jakarta, New York) dibaca sebagai kota kalau kampusnya berkumpul di sana.
    if (d && (!c || c.length < d.sites.length * 0.6 || d.sites.length > 40)) places.push({ label: d.admin, admin: d.admin, iso2: [d.iso2] });
    else if (c) {
      const main = most(c);
      const lat = median(main.map((s) => s.lat)), lon = median(main.map((s) => s.lon));
      places.push({ label: main[0].city, near: { lat, lon, km: 45, label: main[0].city } });
    }
    take(w);
  }

  const segs = SEG_WORDS.filter(([, ws]) => takeAny(ws)).map(([s]) => s);
  if (segs.length) f.seg = segs;
  const sts = STATUS_WORDS.filter(([, ws]) => takeAny(ws)).map(([s]) => s);
  if (sts.length) f.status = sts;

  let about: Understood["about"] = null;
  const want = (k: NonNullable<Understood["about"]>, ws: string[]) => {
    if (takeAny(ws) && !about) about = k;
  };
  const low = LEAST.some(has), high = MOST.some(has), asked = low || high;
  let risk: Understood["risk"] = null;
  for (const [k, ws] of RISK_WORDS) if (takeAny(ws) && (!risk || risk === "risk")) risk = k;
  want("ci", ["carbon intensity", "carbon", "co2", "emissions", "emission", "clean grid", "grid", "cleanest", "clean", "dirtiest", "dirty", "coal", "karbon", "emisi", "bersih", "terbersih", "paling bersih", "kotor", "paling kotor", "terkotor"]);
  want("m3", ["water use", "water usage", "water", "thirstiest", "thirsty", "litres", "liters", "air", "boros air", "minum", "liter"]);
  want("gwh", ["electricity", "energy", "listrik", "energi", "twh", "gwh"]);
  want("mw", ["power", "capacity", "megawatts", "megawatt", "mw", "gw", "daya", "kapasitas"]);
  takeAny([...MOST, ...LEAST]);

  if (risk) {
    f.sort = { key: risk, dir: low && !high ? "asc" : "desc" };
    if (low && !high) f.max = { ...f.max, [risk]: 30 };
    else f.min = { ...f.min, [risk]: risk === "risk" ? 50 : 60 };
  } else if (asked || limit) {
    const key = (about ?? "mw") as SortKey;
    f.sort = { key: key === "mw" && f.status?.length && !f.status.includes("operating") ? "plan" : key, dir: low && !high ? "asc" : "desc" };
  }

  if (!compare || places.length < 2) {
    const iso = places.filter((p) => p.iso2 && !p.admin).flatMap((p) => p.iso2!);
    const admin = places.find((p) => p.admin), near = places.find((p) => p.near);
    if (near) f.near = near.near;
    else if (admin) {
      f.admin = admin.admin;
      f.iso2 = admin.iso2;
    } else if (iso.length) f.iso2 = [...new Set(iso)];
  }

  const rest = q.split(/[¦\s]+/).filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w));
  const some = Boolean(f.ops || f.iso2 || f.near || f.admin || f.seg || f.status || f.min || f.max || f.sort);
  return { filter: f, sure: some && rest.length === 0, rest, places, ops: f.ops ?? [], risk, about: about ?? (/\b(how many|berapa banyak|jumlah)\b/.test(clean(question)) ? "count" : null), nearMe, compare };
}

const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1];
/** Kota dengan nama yang sama di beberapa negara: ambil negara yang kampusnya paling banyak. */
function most(s: Site[]): Site[] {
  const n = new Map<string, Site[]>();
  for (const x of s) n.set(x.iso2 + x.admin, [...(n.get(x.iso2 + x.admin) ?? []), x]);
  return [...n.values()].sort((a, b) => b.length - a.length)[0];
}

const RISK_TEXT: Record<string, Text> = {
  water: { en: "water stress", id: "tekanan air" },
  flood: { en: "flood exposure", id: "paparan banjir" },
  heat: { en: "heat exposure", id: "paparan panas" },
  quake: { en: "earthquake exposure", id: "paparan gempa" },
  storm: { en: "cyclone exposure", id: "paparan siklon" },
  drought: { en: "drought risk", id: "risiko kekeringan" },
  risk: { en: "combined risk", id: "risiko gabungan" },
};
const SORT_TEXT: Partial<Record<SortKey, [Text, Text]>> = {
  mw: [{ en: "largest first", id: "terbesar dulu" }, { en: "smallest first", id: "terkecil dulu" }],
  plan: [{ en: "largest plans first", id: "rencana terbesar dulu" }, { en: "smallest plans first", id: "rencana terkecil dulu" }],
  gwh: [{ en: "most electricity first", id: "listrik terbanyak dulu" }, { en: "least electricity first", id: "listrik tersedikit dulu" }],
  m3: [{ en: "most water first", id: "air terbanyak dulu" }, { en: "least water first", id: "air tersedikit dulu" }],
  ci: [{ en: "dirtiest grid first", id: "listrik terkotor dulu" }, { en: "cleanest grid first", id: "listrik terbersih dulu" }],
};

/** Tulis ulang saringan menjadi potongan kalimat yang bisa dibaca orang. */
export function describe(f: Filter, lang: Lang, atlas?: Atlas | null): string[] {
  const p = (x: Text) => (typeof x === "string" ? x : x[lang]), id = lang === "id", out: string[] = [];
  if (f.ops?.length) out.push(f.ops.join(id ? " atau " : " or "));
  if (f.seg?.length) out.push(f.seg.map((s) => p(SEG[s])).join(id ? " atau " : " or "));
  if (f.status?.length) out.push(f.status.map((s) => p(STATUS[s])).join(id ? " atau " : " or "));
  if (f.near) out.push(id ? `dalam ${Math.round(f.near.km)} km dari ${f.near.label}` : `within ${Math.round(f.near.km)} km of ${f.near.label}`);
  else if (f.admin) out.push(f.admin);
  else if (f.iso2?.length) {
    const r = REGIONS.find((x) => x.iso.length === f.iso2!.length && x.iso.every((c) => f.iso2!.includes(c)));
    const name = (c: string) => countryName(c, atlas?.countries.find((x) => x.iso2 === c)?.name ?? c, lang);
    out.push(r ? p(r.name).replace(/^the /, "") : f.iso2.length > 3 ? (id ? `${f.iso2.length} negara` : `${f.iso2.length} countries`) : f.iso2.map(name).join(id ? " dan " : " and "));
  }
  if (f.min?.mw) out.push(id ? `di atas ${join(power(f.min.mw, lang))}` : `over ${join(power(f.min.mw, lang))}`);
  if (f.max?.mw) out.push(id ? `di bawah ${join(power(f.max.mw, lang))}` : `under ${join(power(f.max.mw, lang))}`);
  for (const k of Object.keys(RISK_TEXT)) {
    if (f.min?.[k as SortKey]) out.push(id ? `${p(RISK_TEXT[k])} tinggi` : `high ${p(RISK_TEXT[k])}`);
    if (f.max?.[k as SortKey] !== undefined) out.push(id ? `${p(RISK_TEXT[k])} rendah` : `low ${p(RISK_TEXT[k])}`);
  }
  if (f.text) out.push(`“${f.text}”`);
  if (f.ids?.length && !out.length) out.push(id ? `${f.ids.length} lokasi pilihan` : `${f.ids.length} chosen sites`);
  const s = f.sort && SORT_TEXT[f.sort.key];
  if (s) out.push(p(s[f.sort!.dir === "desc" ? 0 : 1]));
  return out;
}
