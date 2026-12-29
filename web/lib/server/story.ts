import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { km } from "../geo";
import type { Frontier } from "../types";
import { atlasData, metaData, operatorsData } from "./data";

const ASHBURN = [39.03, -77.48] as const;
const HERO = "openai-stargate-abilene";

export type StoryFacts = Awaited<ReturnType<typeof storyFacts>>;

/** Angka-angka untuk cerita pembuka. Semuanya dihitung dari data, tidak ada yang ditulis tangan. */
export async function storyFacts() {
  const [atlas, meta, ops, frontier, cables] = await Promise.all([
    atlasData(),
    metaData(),
    operatorsData(),
    readFile(path.join(process.cwd(), "public/data/frontier.json"), "utf8").then((s) => JSON.parse(s) as Frontier[] | { sites: Frontier[] }),
    readFile(path.join(process.cwd(), "public/data/cables.json"), "utf8").then((s) => JSON.parse(s) as { cables: { l: [number, number][][] }[]; landings: unknown[] }),
  ]);
  const near = atlas.sites.filter((s) => s.status === "operating" && km(ASHBURN[0], ASHBURN[1], s.lat, s.lon) < 40);
  const nearMw = near.reduce((a, s) => a + (s.mw ?? 0), 0);
  const list = Array.isArray(frontier) ? frontier : frontier.sites;
  const hero = list.find((f) => f.id === HERO) ?? list.reduce((a, b) => (b.line[b.line.length - 1][1] > a.line[a.line.length - 1][1] ? b : a));
  const aws = ops.find((o) => o.name === "Amazon Web Services")?.reports ?? [];
  const wue = (label: string) => aws.filter((r) => r.label.includes(label) && r.wue !== null).sort((a, b) => b.y - a.y)[0];
  const a = wue("Northern Virginia"), b = wue("Jakarta");
  let length = 0;
  for (const c of cables.cables) for (const l of c.l) for (let i = 1; i < l.length; i++) length += km(l[i - 1][1], l[i - 1][0], l[i][1], l[i][0]);
  return {
    asOf: atlas.asOf,
    sites: meta.sites,
    countries: meta.countries,
    operators: meta.operators,
    ashburn: { n: near.length, mw: nearMw, share: nearMw / meta.mw },
    hero: { id: hero.id, name: hero.name, users: hero.users, lat: hero.lat, lon: hero.lon, line: hero.line.map(([t, it]) => [t, it] as [string, number]) },
    ai: { n: list.length, lines: list.map((f) => f.line.map(([t, it]) => [t, it] as [string, number])) },
    wue: { low: a.wue!, high: b.wue!, year: b.y, url: b.url },
    stressed: meta.stressed,
    cables: { n: cables.cables.length, km: length, landings: cables.landings.length },
  };
}
