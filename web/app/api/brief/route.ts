import type { Cooling } from "@/lib/model";
import { join, power } from "@/lib/format";
import { reading } from "@/lib/reading";
import { allow, chat, hasAi, type Msg } from "@/lib/server/ai";
import { tidyStream } from "@/lib/tidy";
import { countryByIso, operatorBySlug } from "@/lib/server/area";
import { atlasData, siteDetail } from "@/lib/server/data";
import { scoreAt } from "@/lib/server/ground";
import { countryLines, operatorLines, placeLines, siteLines } from "@/lib/server/dossier";
import type { SiteDetail } from "@/lib/types";

export const maxDuration = 45;

type Job = { task: string; facts: string; plain: string };

async function job(p: URLSearchParams, id: boolean): Promise<Job | null> {
  const lang = id ? "id" : "en", atlas = await atlasData();
  if (p.get("site")) {
    const d = await siteDetail(p.get("site")!);
    return d && { task: "Write a due diligence brief on this data center for someone deciding whether to invest in it, regulate it or live near it. Cover, in this order: what it is and how sure we are of its size; what it takes from the local grid and water supply; its most serious physical risk and how it changes by 2050; the one question to ask the operator.", facts: siteLines(d, lang), plain: reading(d, lang).join("\n\n") };
  }
  if (p.get("ids")) {
    const ds = (await Promise.all(p.get("ids")!.split("~").slice(0, 4).map(siteDetail))).filter((d): d is SiteDetail => Boolean(d));
    return ds.length > 1 ? { task: "Compare these data centers. Say which one is best placed for the next twenty years and why, which one carries the most risk, and the trade-off that is easy to miss. Name them.", facts: ds.map((d) => siteLines(d, lang)).join("\n\n"), plain: ds.map((d) => `**${d.name}.** ${reading(d, lang).join(" ")}`).join("\n\n") } : null;
  }
  if (p.get("country")) {
    const c = await countryByIso(p.get("country")!);
    if (!c) return null;
    return { task: "Write an analysis of this country's data centers for a minister and an investor reading together: how big the load is next to national supply, where the pressure on water or the grid is highest, what the pipeline means, and what to watch.", facts: countryLines(c, atlas, lang), plain: id ? `Ada ${c.n} data center di ${c.name}, dengan sekitar ${join(power(c.mw, lang))} yang berjalan dan ${join(power(c.plan, lang))} yang direncanakan. ${c.stressed} di antaranya berada di daerah dengan tekanan air tinggi.` : `${c.name} has ${c.n} data centers, with about ${join(power(c.mw))} running and ${join(power(c.plan))} planned. ${c.stressed} of them stand where water stress is high.` };
  }
  if (p.get("operator")) {
    const o = await operatorBySlug(p.get("operator")!);
    if (!o) return null;
    return { task: "Write an analysis of this operator's footprint: how concentrated it is, how exposed to water and climate risk, what its own published efficiency figures show if there are any, and what to watch.", facts: operatorLines(o, atlas, lang), plain: id ? `${o.name} punya ${o.n} data center di ${o.nCountries} negara dengan sekitar ${join(power(o.mw, lang))} yang berjalan. ${o.stressed} berada di daerah dengan tekanan air tinggi.` : `${o.name} has ${o.n} data centers in ${o.nCountries} countries with about ${join(power(o.mw))} running. ${o.stressed} stand where water stress is high.` };
  }
  if (p.get("at")) {
    const [lat, lon] = p.get("at")!.split(",").map(Number), mw = Math.min(5000, Math.max(1, Number(p.get("mw")) || 50)), load = Math.min(1, Math.max(0.1, Number(p.get("load")) || 0.75));
    const cooling = (["evaporative", "hybrid", "dry"].includes(p.get("cooling") ?? "") ? p.get("cooling") : "evaporative") as Cooling;
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;
    const s = await scoreAt({ lat, lon, mw, load, cooling });
    const others = await Promise.all((["evaporative", "hybrid", "dry"] as Cooling[]).filter((c) => c !== cooling).map((c) => scoreAt({ lat, lon, mw, load, cooling: c })));
    return s && { task: "Someone wants to build a data center here. Open with our verdict in plain words and the strongest point against, then the strongest point in favor. Next, say whether the chosen cooling fits the climate and the water supply, and what switching to another cooling would save in water and cost in electricity, using the figures given. End with the one thing to settle before buying land.", facts: placeLines(s, mw, cooling, lang, others.filter((x) => x !== null)), plain: id ? `Risiko gabungan di sini ${s.risk.total} dari 100, lebih aman daripada ${s.saferThan}% data center yang sudah ada. Listrik setempat mengeluarkan ${s.ci} g CO₂ per kWh.` : `Combined risk here is ${s.risk.total} out of 100, safer than ${s.saferThan}% of existing data centers. The local grid emits ${s.ci} g of CO₂ per kWh.` };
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
        `You write for Aquarius, an atlas of the world's data centers. Write in ${id ? "Indonesian, relaxed but proper, never slang" : "English"}, 110 to 170 words in three or four short paragraphs, plain and concrete, for a smart reader with no technical background. ` +
        "Work only from the facts in the user message. Copy figures and units exactly as written there, never convert, add up or invent one, and give the single central figure instead of the whole range unless the uncertainty matters. Never average a range: quote its ends. A fact that says a figure is estimated must sound estimated. Keep each risk at the level written: 'high' is not 'extreme'. Do not claim a cause, benefit or remedy that the facts do not support. Risks listed as low are not a concern: do not present them as a threat. If a fact is missing, leave the subject out instead of commenting on it. " +
        "Judge, do not just list: say what the figures mean together. Explain a technical term in a few words the first time. No headings, no bullet points, no dashes as punctuation, no closing summary, no investment recommendation, no mention of 'the facts' or 'the data provided'.",
    },
    { role: "user", content: `${j.task}\n\nFacts:\n${j.facts.slice(0, 7000)}` },
  ];
  const it = chat(messages, { max: 2000, temperature: 0.25, think: "medium" });
  // Tunggu potongan pertama supaya kegagalan masih bisa diganti ringkasan dari data.
  const clean = tidyStream(id ? "id" : "en");
  let first: string;
  try {
    const r = await it.next();
    if (r.done || !("text" in r.value)) return plain();
    first = clean.push(r.value.text);
  } catch (e) {
    console.warn("brief:", e instanceof Error ? e.message : e);
    return plain();
  }
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(c) {
      c.enqueue(enc.encode(first));
      try {
        for await (const x of it) if ("text" in x) c.enqueue(enc.encode(clean.push(x.text)));
        c.enqueue(enc.encode(clean.end()));
        c.close();
      } catch (e) {
        c.error(e);
      }
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=2592000" } });
}
