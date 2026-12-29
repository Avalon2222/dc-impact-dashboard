import type { LiveGrid } from "../liveTypes";
import { gather, getJson, getText, localToIso, shared } from "./feed";

type Fuel = "coal" | "oil" | "gas" | "nuclear" | "hydro" | "wind" | "solar" | "bio" | "geo" | "other";
type Mix = Partial<Record<Fuel, number>>;

/** Median daur hidup IPCC AR5 (2014), gram CO2e per kWh. */
export const FACTORS: Record<Fuel, number> = { coal: 820, oil: 650, gas: 490, nuclear: 12, hydro: 24, wind: 11, solar: 45, bio: 230, geo: 38, other: 400 };
const FOLD: Fuel[][] = [["coal", "oil"], ["gas"], ["nuclear"], ["hydro"], ["wind", "solar", "bio", "geo"]];

type Spec = Omit<LiveGrid, "ci" | "mix" | "mw" | "at"> & { run: () => Promise<{ mix: Mix; at: string; ci?: number }> };

const add = (m: Mix, f: Fuel, v: unknown) => {
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^\d.-]/g, ""));
  if (Number.isFinite(n) && n > 0) m[f] = (m[f] ?? 0) + n;
};
const csv = (t: string) => t.trim().split(/\r?\n/).map((l) => l.split(",").map((c) => c.replace(/^"|"$/g, "").trim()));
const sites = { stat: "Statnett" };

const nordic = (code: string) => async () => {
  type Row = { countryCode: string | null; value: string };
  const d = await getJson<Record<string, Row[]> & { MeasuredAt: number }>("https://driftsdata.statnett.no/restapi/ProductionConsumption/GetLatestDetailedOverview");
  const v = (k: string) => d[k]?.find((x) => x.countryCode === code)?.value.replace(/[^\d-]/g, "") ?? "0";
  const mix: Mix = {};
  add(mix, "nuclear", v("NuclearData"));
  add(mix, "hydro", v("HydroData"));
  add(mix, "wind", v("WindData"));
  add(mix, code === "NO" ? "gas" : "bio", v("ThermalData"));
  add(mix, "bio", v("NotSpecifiedData"));
  return { mix, at: new Date(d.MeasuredAt).toISOString() };
};

const charts = (country: string) => async () => {
  const d = await getJson<{ unix_seconds: number[]; production_types: { name: string; data: (number | null)[] }[] }>(`https://api.energy-charts.info/public_power?country=${country}`, { revalidate: 900, timeout: 5000 });
  const map: [RegExp, Fuel][] = [[/coal|lignite/i, "coal"], [/oil/i, "oil"], [/gas/i, "gas"], [/nuclear/i, "nuclear"], [/hydro/i, "hydro"], [/wind/i, "wind"], [/solar/i, "solar"], [/biomass/i, "bio"], [/geothermal/i, "geo"], [/^(others|waste)$/i, "other"]];
  const use = d.production_types.filter((p) => !/consumption|load|share|trading|import|export|price/i.test(p.name));
  let i = d.unix_seconds.length - 1;
  // Titik terakhir sering belum lengkap: mundur sampai sebagian besar sumbernya terisi.
  while (i > 0 && use.filter((p) => p.data[i] !== null).length < use.length * 0.7) i--;
  const mix: Mix = {};
  for (const p of use) {
    const f = map.find(([r]) => r.test(p.name));
    if (f) add(mix, f[1], p.data[i]);
  }
  return { mix, at: new Date(d.unix_seconds[i] * 1000).toISOString() };
};

const euro = (id: string, iso2: string, en: string, idn: string, lat: number, lon: number): Spec => ({
  id, iso2, name: `${en} public grid`, place: { en, id: idn }, lat, lon, source: "Fraunhofer ISE, Energy-Charts", url: `https://www.energy-charts.info/index.html?l=en&c=${iso2}`, run: charts(id),
});

export const GRIDS: Spec[] = [
  {
    id: "gb", iso2: "GB", name: "National Grid, Great Britain", place: { en: "Great Britain", id: "Britania Raya" }, lat: 52.8, lon: -1.6, source: "NESO Carbon Intensity and Elexon", url: "https://carbonintensity.org.uk",
    run: async () => {
      const [c, e] = await Promise.all([
        getJson<{ data: { from: string; intensity: { actual: number | null; forecast: number } }[] }>("https://api.carbonintensity.org.uk/intensity"),
        getJson<{ startTime: string; data: { fuelType: string; generation: number }[] }[]>("https://data.elexon.co.uk/bmrs/api/v1/generation/outturn/summary"),
      ]);
      const last = e[e.length - 1];
      const mix: Mix = {};
      const map: Record<string, Fuel> = { BIOMASS: "bio", CCGT: "gas", OCGT: "gas", COAL: "coal", NPSHYD: "hydro", NUCLEAR: "nuclear", OIL: "oil", WIND: "wind", OTHER: "other" };
      for (const r of last.data) if (map[r.fuelType]) add(mix, map[r.fuelType], r.generation);
      return { mix, at: last.startTime, ci: c.data[0].intensity.actual ?? c.data[0].intensity.forecast };
    },
  },
  {
    id: "fr", iso2: "FR", name: "RTE, France", place: { en: "France", id: "Prancis" }, lat: 47, lon: 2.4, source: "RTE éCO2mix", url: "https://www.rte-france.com/en/eco2mix",
    run: async () => {
      const d = await getJson<{ results: Record<string, number | string | null>[] }>("https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/eco2mix-national-tr/records?limit=1&order_by=date_heure%20desc&where=nucleaire%20is%20not%20null");
      const r = d.results[0];
      const mix: Mix = {};
      for (const [k, f] of [["fioul", "oil"], ["charbon", "coal"], ["gaz", "gas"], ["nucleaire", "nuclear"], ["eolien", "wind"], ["solaire", "solar"], ["hydraulique", "hydro"], ["bioenergies", "bio"]] as const) add(mix, f, r[k]);
      return { mix, at: new Date(r.date_heure as string).toISOString(), ci: Number(r.taux_co2) || undefined };
    },
  },
  {
    id: "dk", iso2: "DK", name: "Energinet, Denmark", place: { en: "Denmark", id: "Denmark" }, lat: 56, lon: 9.6, source: "Energinet", url: "https://www.energidataservice.dk",
    run: async () => {
      const d = await getJson<{ records: Record<string, number | string>[] }>("https://api.energidataservice.dk/dataset/PowerSystemRightNow?limit=1");
      const r = d.records[0];
      const mix: Mix = {};
      add(mix, "bio", r.ProductionLt100MW);
      add(mix, "other", r.ProductionGe100MW);
      add(mix, "solar", r.SolarPower);
      add(mix, "wind", Number(r.OffshoreWindPower) + Number(r.OnshoreWindPower));
      return { mix, at: `${r.Minutes1UTC}Z`, ci: Number(r.CO2Emission) };
    },
  },
  { id: "se", iso2: "SE", name: "Svenska kraftnät, Sweden", place: { en: "Sweden", id: "Swedia" }, lat: 62, lon: 15.4, source: `${sites.stat}, Nordic power balance`, url: "https://www.statnett.no/en/for-stakeholders-in-the-power-industry/data-from-the-power-system/", run: nordic("SE") },
  { id: "no", iso2: "NO", name: "Statnett, Norway", place: { en: "Norway", id: "Norwegia" }, lat: 61.2, lon: 9.2, source: `${sites.stat}, Nordic power balance`, url: "https://www.statnett.no/en/for-stakeholders-in-the-power-industry/data-from-the-power-system/", run: nordic("NO") },
  euro("de", "DE", "Germany", "Jerman", 51, 10.2),
  euro("nl", "NL", "Netherlands", "Belanda", 52.2, 5.4),
  euro("es", "ES", "Spain", "Spanyol", 40.2, -3.6),
  euro("it", "IT", "Italy", "Italia", 43.4, 12),
  euro("pl", "PL", "Poland", "Polandia", 52, 19.3),
  euro("ch", "CH", "Switzerland", "Swiss", 46.9, 8.2),
  euro("be", "BE", "Belgium", "Belgia", 50.7, 4.6),
  euro("at", "AT", "Austria", "Austria", 47.6, 14.2),
  {
    id: "caiso", iso2: "US", states: ["California"], name: "California ISO", place: { en: "California", id: "California" }, lat: 37, lon: -120, source: "California ISO", url: "https://www.caiso.com/todays-outlook/supply",
    run: async () => {
      const rows = csv(await getText("https://www.caiso.com/outlook/current/fuelsource.csv"));
      const head = rows[0];
      const r = rows.slice(1).filter((x) => x.length === head.length && x[1] !== "").pop()!;
      const map: Record<string, Fuel> = { Solar: "solar", Wind: "wind", Geothermal: "geo", Biomass: "bio", Biogas: "bio", "Small hydro": "hydro", "Large Hydro": "hydro", Coal: "coal", Nuclear: "nuclear", "Natural Gas": "gas", Other: "other" };
      const mix: Mix = {};
      head.forEach((h, i) => map[h] && add(mix, map[h], r[i]));
      const now = new Date();
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, Number(x.value)]));
      const [h, m] = r[0].split(":").map(Number);
      // Menjelang tengah malam berkasnya masih berisi hari sebelumnya.
      const back = h > p.hour + 1 ? 86400000 : 0;
      return { mix, at: new Date(Date.parse(localToIso(p.year, p.month, p.day, h, m, "America/Los_Angeles")) - back).toISOString() };
    },
  },
  {
    id: "ercot", iso2: "US", states: ["Texas"], name: "ERCOT, Texas", place: { en: "Texas", id: "Texas" }, lat: 31.4, lon: -98.6, source: "ERCOT", url: "https://www.ercot.com/gridmktinfo/dashboards/fuelmix",
    run: async () => {
      const d = await getJson<{ data: Record<string, Record<string, Record<string, { gen: number }>>> }>("https://www.ercot.com/api/1/services/read/dashboards/fuel-mix.json");
      const day = Object.keys(d.data).sort().pop()!;
      const time = Object.keys(d.data[day]).sort().pop()!;
      const map: Record<string, Fuel> = { "Coal and Lignite": "coal", Hydro: "hydro", Nuclear: "nuclear", Other: "other", Solar: "solar", Wind: "wind", "Natural Gas": "gas" };
      const mix: Mix = {};
      for (const [k, v] of Object.entries(d.data[day][time])) if (map[k]) add(mix, map[k], v.gen);
      return { mix, at: new Date(time.replace(" ", "T").replace(/(\d{2})(\d{2})$/, "$1:$2")).toISOString() };
    },
  },
  {
    id: "miso", iso2: "US", states: ["Minnesota", "Wisconsin", "Iowa", "Illinois", "Indiana", "Michigan", "Louisiana", "Arkansas", "Mississippi", "North Dakota", "Missouri"], name: "MISO, central United States", place: { en: "US Midwest", id: "Midwest AS" }, lat: 42.4, lon: -91.5, source: "MISO", url: "https://www.misoenergy.org/markets-and-operations/real-time--market-data/operations-displays/",
    run: async () => {
      const d = await getJson<{ Fuel: { Type: { INTERVALEST: string; CATEGORY: string; ACT: string }[] } }>("https://public-api.misoenergy.org/api/FuelMix");
      const map: Record<string, Fuel> = { Coal: "coal", "Natural Gas": "gas", Nuclear: "nuclear", Wind: "wind", Solar: "solar", Hydro: "hydro", Other: "other" };
      const mix: Mix = {};
      for (const t of d.Fuel.Type) if (map[t.CATEGORY]) add(mix, map[t.CATEGORY], t.ACT);
      const m = d.Fuel.Type[0].INTERVALEST.match(/(\d+)-(\d+)-(\d+) (\d+):(\d+):\d+ (AM|PM)/)!;
      const h = (Number(m[4]) % 12) + (m[6] === "PM" ? 12 : 0);
      return { mix, at: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], h + 5, +m[5])).toISOString() };
    },
  },
  {
    id: "nyiso", iso2: "US", states: ["New York"], name: "New York ISO", place: { en: "New York", id: "New York" }, lat: 42.8, lon: -75.6, source: "New York ISO", url: "https://www.nyiso.com/real-time-dashboard",
    run: async () => {
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date()).replace(/-/g, "");
      const rows = csv(await getText(`http://mis.nyiso.com/public/csv/rtfuelmix/${day}rtfuelmix.csv`)).slice(1);
      const time = rows[rows.length - 1][0];
      const map: Record<string, Fuel> = { "Dual Fuel": "gas", "Natural Gas": "gas", Nuclear: "nuclear", "Other Fossil Fuels": "oil", "Other Renewables": "bio", Wind: "wind", Hydro: "hydro" };
      const mix: Mix = {};
      for (const r of rows) if (r[0] === time && map[r[2]]) add(mix, map[r[2]], r[3]);
      const m = time.match(/(\d+)\/(\d+)\/(\d+) (\d+):(\d+)/)!;
      return { mix, at: localToIso(+m[3], +m[1], +m[2], +m[4], +m[5], "America/New_York") };
    },
  },
  {
    id: "spp", iso2: "US", states: ["Kansas", "Oklahoma", "Nebraska", "South Dakota"], name: "Southwest Power Pool", place: { en: "US Great Plains", id: "Great Plains AS" }, lat: 38.6, lon: -98.2, source: "Southwest Power Pool", url: "https://portal.spp.org/pages/integrated-marketplace-generation-mix",
    run: async () => {
      const d = await getJson<{ response: { labels: string[]; datasets: { label: string; data: (number | null)[] }[] } }>("https://portal.spp.org/chart-api/gen-mix/asChart");
      const map: Record<string, Fuel> = { Coal: "coal", "Diesel Fuel Oil": "oil", Hydro: "hydro", "Natural Gas": "gas", Nuclear: "nuclear", Solar: "solar", "Waste Disposal Services": "bio", Wind: "wind", "Waste Heat": "other", Other: "other" };
      const s = d.response.datasets.filter((x) => map[x.label]);
      let i = d.response.labels.length - 1;
      while (i > 0 && s.some((x) => x.data[i] === null || x.data[i] === undefined)) i--;
      const mix: Mix = {};
      for (const x of s) add(mix, map[x.label], x.data[i]);
      return { mix, at: new Date(d.response.labels[i]).toISOString() };
    },
  },
  {
    id: "bpa", iso2: "US", states: ["Oregon", "Washington"], name: "Bonneville Power, Pacific Northwest", place: { en: "Oregon and Washington", id: "Oregon dan Washington" }, lat: 45.9, lon: -120.4, source: "Bonneville Power Administration", url: "https://transmission.bpa.gov/Business/Operations/Wind/baltwg.aspx",
    run: async () => {
      const t = await getText("https://transmission.bpa.gov/business/operations/wind/baltwg.txt");
      const r = t.split(/\r?\n/).map((l) => l.split("\t")).filter((x) => /^\d+\/\d+\/\d{4} /.test(x[0]) && x[1]?.trim()).pop()!;
      const mix: Mix = {};
      add(mix, "wind", r[2]);
      add(mix, "hydro", r[3]);
      add(mix, "gas", r[4]);
      add(mix, "nuclear", r[5]);
      const m = r[0].match(/(\d+)\/(\d+)\/(\d+) (\d+):(\d+)/)!;
      return { mix, at: localToIso(+m[3], +m[1], +m[2], +m[4], +m[5], "America/Los_Angeles") };
    },
  },
  {
    id: "ieso", iso2: "CA", states: ["Ontario"], name: "IESO, Ontario", place: { en: "Ontario", id: "Ontario" }, lat: 45.4, lon: -79.6, source: "IESO", url: "https://www.ieso.ca/power-data",
    run: async () => {
      const x = await getText("https://reports-public.ieso.ca/public/GenOutputCapability/PUB_GenOutputCapability.xml", { revalidate: 900 });
      const date = x.match(/<Date>(\d+)-(\d+)-(\d+)<\/Date>/)!;
      const map: Record<string, Fuel> = { NUCLEAR: "nuclear", GAS: "gas", HYDRO: "hydro", WIND: "wind", SOLAR: "solar", BIOFUEL: "bio", OTHER: "other" };
      const gens = x.split("<Generator>").slice(1).map((g) => ({ f: map[g.match(/<FuelType>(\w+)/)?.[1] ?? ""], o: [...(g.split("</Outputs>")[0].matchAll(/<Hour>(\d+)<\/Hour>\s*<EnergyMW>(-?\d+)/g))].map((m) => [Number(m[1]), Number(m[2])] as const) }));
      const hour = Math.max(...gens.flatMap((g) => g.o.map(([h]) => h)));
      const mix: Mix = {};
      for (const g of gens) if (g.f) add(mix, g.f, g.o.find(([h]) => h === hour)?.[1] ?? 0);
      return { mix, at: new Date(Date.UTC(+date[1], +date[2] - 1, +date[3], hour + 5)).toISOString() };
    },
  },
  {
    id: "aeso", iso2: "CA", states: ["Alberta"], name: "AESO, Alberta", place: { en: "Alberta", id: "Alberta" }, lat: 52.6, lon: -113.8, source: "AESO", url: "http://ets.aeso.ca/ets_web/ip/Market/Reports/CSDReportServlet",
    run: async () => {
      const t = await getText("http://ets.aeso.ca/ets_web/ip/Market/Reports/CSDReportServlet?contentType=csv");
      const map: Record<string, Fuel> = { COGENERATION: "gas", WIND: "wind", "COMBINED CYCLE": "gas", "GAS FIRED STEAM": "gas", SOLAR: "solar", "SIMPLE CYCLE": "gas", HYDRO: "hydro", OTHER: "bio" };
      const mix: Mix = {};
      for (const r of csv(t)) if (map[r[0]] && r.length === 4) add(mix, map[r[0]], r[2]);
      const m = t.match(/Last Update : (\w{3}) (\d+), (\d{4}) (\d+):(\d+)/)!;
      const mo = "JanFebMarAprMayJunJulAugSepOctNovDec".indexOf(m[1]) / 3 + 1;
      return { mix, at: localToIso(+m[3], mo, +m[2], +m[4], +m[5], "America/Edmonton") };
    },
  },
  {
    id: "hq", iso2: "CA", states: ["Quebec", "Québec"], name: "Hydro-Québec", place: { en: "Quebec", id: "Quebec" }, lat: 49.5, lon: -72, source: "Hydro-Québec", url: "https://www.hydroquebec.com/documents-data/open-data/electricity-production/",
    run: async () => {
      const d = await getJson<{ details: { date: string; valeurs: Record<string, number> }[] }>("https://www.hydroquebec.com/data/documents-donnees/donnees-ouvertes/json/production.json", { revalidate: 900 });
      const r = d.details.filter((x) => x.valeurs.total > 0).pop()!;
      const mix: Mix = {};
      add(mix, "hydro", r.valeurs.hydraulique);
      add(mix, "wind", r.valeurs.eolien);
      add(mix, "solar", r.valeurs.solaire);
      add(mix, "gas", r.valeurs.thermique);
      add(mix, "bio", r.valeurs.autres);
      const m = r.date.match(/(\d+)-(\d+)-(\d+)T(\d+):(\d+)/)!;
      return { mix, at: localToIso(+m[1], +m[2], +m[3], +m[4], +m[5], "America/Toronto") };
    },
  },
  {
    id: "nem", iso2: "AU", states: ["New South Wales", "Victoria", "Queensland", "South Australia", "Tasmania", "Australian Capital Territory"], name: "National Electricity Market, Australia", place: { en: "Eastern Australia", id: "Australia Timur" }, lat: -31.5, lon: 146.6, source: "Open Electricity", url: "https://explore.openelectricity.org.au/energy/nem/",
    run: async () => {
      const d = await getJson<{ data: { type: string; fuel_tech: string | null; history: { last: string; data: (number | null)[] } }[] }>("https://data.openelectricity.org.au/v4/stats/au/NEM/power/7d.json", { revalidate: 600, timeout: 15000 });
      const map: [RegExp, Fuel][] = [[/^coal/, "coal"], [/^distillate/, "oil"], [/^gas/, "gas"], [/^hydro/, "hydro"], [/^wind/, "wind"], [/^solar/, "solar"], [/^bio/, "bio"]];
      const mix: Mix = {};
      let at = "";
      for (const s of d.data) {
        const f = s.type === "power" && s.fuel_tech ? map.find(([r]) => r.test(s.fuel_tech!)) : undefined;
        if (!f) continue;
        add(mix, f[1], [...s.history.data].reverse().find((v) => v !== null) ?? 0);
        if (s.history.last > at) at = s.history.last;
      }
      return { mix, at: new Date(at).toISOString() };
    },
  },
  {
    id: "br", iso2: "BR", name: "ONS, Brazil", place: { en: "Brazil", id: "Brasil" }, lat: -14, lon: -51, source: "ONS", url: "https://www.ons.org.br/paginas/energia-agora/balanco-de-energia",
    run: async () => {
      const d = await getJson<Record<string, unknown> & { Data: string }>("https://tr.ons.org.br/Content/GetBalancoEnergetico/null");
      const mix: Mix = {};
      for (const r of ["sudesteECentroOeste", "sul", "nordeste", "norte"]) {
        const g = (d[r] as { geracao: Record<string, number> }).geracao;
        add(mix, "hydro", (g.hidraulica ?? 0) + (g.itaipu50HzBrasil ?? 0) + (g.itaipu60Hz ?? 0));
        add(mix, "gas", g.termica);
        add(mix, "wind", g.eolica);
        add(mix, "nuclear", g.nuclear);
        add(mix, "solar", (g.solar ?? 0) + (g.mmgd ?? 0));
      }
      return { mix, at: new Date(d.Data).toISOString() };
    },
  },
];

export function summarize(s: Spec, r: { mix: Mix; at: string; ci?: number }): LiveGrid {
  const fuels = Object.entries(r.mix) as [Fuel, number][];
  const mw = fuels.reduce((a, [, v]) => a + v, 0);
  if (!(mw > 100)) throw new Error("produksi kosong");
  // Lebih tua dari enam jam bukan lagi data langsung.
  const age = Date.now() - Date.parse(r.at);
  if (!(age < 6 * 3600e3) || age < -3600e3) throw new Error(`data lama ${r.at}`);
  const ci = r.ci ?? fuels.reduce((a, [f, v]) => a + v * FACTORS[f], 0) / mw;
  const known = mw - (r.mix.other ?? 0);
  const { run: _run, ...rest } = s;
  void _run;
  return { ...rest, ci: Math.round(ci), mw: Math.round(mw), mix: FOLD.map((g) => Math.round((g.reduce((a, f) => a + (r.mix[f] ?? 0), 0) / known) * 1000) / 10), at: r.at };
}

export const liveGrids = shared(4 * 60e3, async () => {
  const { values, feeds } = await gather(GRIDS.map((s) => ({ name: s.name, url: s.url, run: async () => {
    const g = summarize(s, await s.run());
    return { value: g, at: g.at };
  } })));
  return { at: new Date().toISOString(), grids: values, feeds };
});

