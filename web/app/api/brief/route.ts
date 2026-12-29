import type { Cooling } from "@/lib/model";
import { join, power } from "@/lib/format";
import { reading } from "@/lib/reading";
import { allow, chat, hasAi, tidy, type Msg } from "@/lib/server/ai";
import { countryByIso, operatorBySlug } from "@/lib/server/area";
import { atlasData, siteDetail } from "@/lib/server/data";
import { scoreAt } from "@/lib/server/ground";
import { listing, siteFacts } from "@/lib/server/tools";
import type { SiteDetail } from "@/lib/types";

export const maxDuration = 45;

type Job = { task: string; facts: unknown; plain: string };

async function job(p: URLSearchParams, id: boolean): Promise<Job | null> {
  const lang = id ? "id" : "en", atlas = await atlasData();
  if (p.get("site")) {
    const d = await siteDetail(p.get("site")!);
    return d && { task: "Write a due diligence brief on this data center for someone deciding whether to invest in it, regulate it or live near it. Cover, in this order: what it is and how sure we are of its size; what it takes from the local grid and water supply; its most serious physical risk and how it changes by 2050; the one question to ask the operator.", facts: siteFacts(d), plain: reading(d, lang).join("\n\n") };
  }
  if (p.get("ids")) {
    const ds = (await Promise.all(p.get("ids")!.split("~").slice(0, 4).map(siteDetail))).filter((d): d is SiteDetail => Boolean(d));
    return ds.length > 1 ? { task: "Compare these data centers. Say which one is best placed for the next twenty years and why, which one carries the most risk, and the trade-off that is easy to miss. Name them.", facts: ds.map(siteFacts), plain: ds.map((d) => `**${d.name}.** ${reading(d, lang).join(" ")}`).join("\n\n") } : null;
  }
  if (p.get("country")) {
    const c = await countryByIso(p.get("country")!);
    if (!c) return null;
    const l = listing(atlas, { iso2: [c.iso2] });
    return { task: "Write an analysis of this country's data centers for a minister and an investor reading together: how big the load is next to national supply, where the pressure on water or the grid is highest, what the pipeline means, and what to watch.", facts: { country: c.name, population: c.pop, sites: c.n, operating: c.operating, construction: c.construction, planned: c.planned, running_mw: c.mw, running_mw_range: [c.mwLo, c.mwHi], published_or_analyst_mw: c.mwKnown, planned_mw: c.plan, data_center_gwh_per_year: c.gwh, national_electricity_use_twh: c.grid?.twh, grid_g_co2_per_kwh: c.grid?.ci, world_average_g: 459, average_risk: c.risk, sites_in_high_water_stress: c.stressed, largest_operators: c.ops.slice(0, 5), biggest_sites: (l.out.facts as { top: unknown }).top }, plain: id ? `Ada ${c.n} data center di ${c.name}, dengan sekitar ${join(power(c.mw, lang))} yang berjalan dan ${join(power(c.plan, lang))} yang direncanakan. ${c.stressed} di antaranya berada di daerah dengan tekanan air tinggi.` : `${c.name} has ${c.n} data centers, with about ${join(power(c.mw))} running and ${join(power(c.plan))} planned. ${c.stressed} of them stand where water stress is high.` };
  }
  if (p.get("operator")) {
    const o = await operatorBySlug(p.get("operator")!);
    if (!o) return null;
    const l = listing(atlas, { ops: [o.name] });
    return { task: "Write an analysis of this operator's footprint: how concentrated it is, how exposed to water and climate risk, what its own published efficiency figures show if there are any, and what to watch.", facts: { operator: o.name, sites: o.n, countries: o.countries.slice(0, 8), running_mw: o.mw, planned_mw: o.plan, under_construction: o.construction, planned: o.planned, average_risk: o.risk, sites_in_high_water_stress: o.stressed, biggest_sites: (l.out.facts as { top: unknown }).top, published: o.reports.slice(-14).map((r) => ({ where: r.label, year: r.y, pue: r.pue, litres_per_kwh: r.wue })) }, plain: id ? `${o.name} punya ${o.n} data center di ${o.nCountries} negara dengan sekitar ${join(power(o.mw, lang))} yang berjalan. ${o.stressed} berada di daerah dengan tekanan air tinggi.` : `${o.name} has ${o.n} data centers in ${o.nCountries} countries with about ${join(power(o.mw))} running. ${o.stressed} stand where water stress is high.` };
  }
  if (p.get("at")) {
    const [lat, lon] = p.get("at")!.split(",").map(Number), mw = Math.min(5000, Math.max(1, Number(p.get("mw")) || 50)), load = Math.min(1, Math.max(0.1, Number(p.get("load")) || 0.75));
    const cooling = (["evaporative", "hybrid", "dry"].includes(p.get("cooling") ?? "") ? p.get("cooling") : "evaporative") as Cooling;
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;
    const s = await scoreAt({ lat, lon, mw, load, cooling });
    return s && { task: "Someone wants to build a data center here. Say plainly whether the place suits it, the biggest reason for and against, whether the chosen cooling fits the climate and the water supply, and what design change would help most.", facts: { place: s.place, it_mw: mw, load, cooling, risk_0_100: s.risk, safer_than_percent_of_existing_sites: s.saferThan, grid_g_co2_per_kwh: s.ci, world_average_g: 459, km_to_cable_landing: s.cable, water_stress_0_5: s.env.ws, water_stress_2050: s.env.ws50, average_wet_bulb_c: s.env.wba, hottest_month_wet_bulb_c: s.env.wbx, pue: s.foot.pue, litres_per_kwh: s.foot.wue, gwh_per_year: Math.round(s.foot.gwh), water_million_litres_per_year: Math.round(s.foot.m3 / 1000), co2_kilotonnes_per_year: s.foot.kt, quakes_m5_within_100_km_since_1976: s.env.q5, data_centers_within_100_km: s.near.n }, plain: id ? `Risiko gabungan di sini ${s.risk.total} dari 100, lebih aman daripada ${s.saferThan}% data center yang sudah ada. Listrik setempat mengeluarkan ${s.ci} g CO₂ per kWh.` : `Combined risk here is ${s.risk.total} out of 100, safer than ${s.saferThan}% of existing data centers. The local grid emits ${s.ci} g of CO₂ per kWh.` };
  }
  return null;
}

/** Analisis tertulis. Hasil AI disimpan sebulan di jaringan tepi, jadi satu halaman cukup ditulis sekali. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams, id = p.get("lang") === "id";
  const j = await job(p, id);
  if (!j) return new Response("Not found", { status: 404 });
  const plain = () => new Response(j.plain, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  if (!hasAi() || !allow(req, 10)) return plain();
  const messages: Msg[] = [
    {
      role: "system",
      content:
        `You write for Aquarius, an atlas of the world's data centers. Write in ${id ? "Indonesian, relaxed but proper" : "English"}, 110 to 170 words in three or four short paragraphs, plain and concrete, for a reader with no technical background. ` +
        "Use only the figures given and say when one is an estimate (basis 'model'). Explain any acronym in a few words. Scores run 0 to 100 and are high from 60. Do not invent facts, names or dates. No headings, no bullet points, no dashes as punctuation, no closing summary, no investment recommendation.",
    },
    { role: "user", content: `${j.task}\n\nFigures: ${JSON.stringify(j.facts).slice(0, 5200)}` },
  ];
  const it = chat(messages, { max: 700, temperature: 0.4 });
  // Tunggu potongan pertama supaya kegagalan masih bisa diganti ringkasan dari data.
  let first: string;
  try {
    const r = await it.next();
    if (r.done || !("text" in r.value)) return plain();
    first = tidy(r.value.text);
  } catch (e) {
    console.warn("brief:", e instanceof Error ? e.message : e);
    return plain();
  }
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(c) {
      c.enqueue(enc.encode(first));
      try {
        for await (const x of it) if ("text" in x) c.enqueue(enc.encode(tidy(x.text)));
        c.close();
      } catch (e) {
        c.error(e);
      }
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=2592000" } });
}
