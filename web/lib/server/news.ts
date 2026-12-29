import type { NewsReply } from "../liveTypes";
import { gather, getText, tag, unXml } from "./feed";

const FEEDS = [
  { name: "Data Center Dynamics", url: "https://www.datacenterdynamics.com/en/rss/", all: true },
  { name: "Data Center Knowledge", url: "https://www.datacenterknowledge.com/rss.xml", all: true },
  { name: "Data Center Frontier", url: "https://www.datacenterfrontier.com/__rss/website-scheduled-content.xml?input=%7B%22sectionAlias%22%3A%22home%22%7D", all: true },
  { name: "DCNN", url: "https://dcnnmagazine.com/feed/", all: true },
  { name: "DataCenterNews Asia", url: "https://datacenternews.asia/feed", all: true },
  { name: "W.Media", url: "https://w.media/feed/", all: true },
  { name: "The Register", url: "https://www.theregister.com/on_prem/headlines.atom", all: false },
  { name: "Utility Dive", url: "https://www.utilitydive.com/feeds/news/", all: false },
  { name: "Canary Media", url: "https://www.canarymedia.com/rss", all: false },
];
const TOPIC = /data ?cent(er|re)|hyperscale|colocation|server farm/i;
type Item = Omit<NewsReply["items"][number], "about"> & { text: string };

const parse = (x: string, source: string, all: boolean): Item[] =>
  x
    .split(/<item[\s>]|<entry[\s>]/)
    .slice(1)
    .flatMap((i) => {
      const title = tag(i, "title");
      const url = tag(i, "link") || (i.match(/<link[^>]*href="([^"]+)"/)?.[1] ?? "");
      const time = Date.parse(tag(i, "pubDate") || tag(i, "published") || tag(i, "updated"));
      const text = `${title} ${tag(i, "description") || tag(i, "summary")}`.slice(0, 900);
      if (!title || !/^https?:\/\//.test(unXml(url)) || !Number.isFinite(time) || (!all && !TOPIC.test(text))) return [];
      return [{ title, url: unXml(url), source, time: new Date(time).toISOString(), text }];
    });

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const has = (text: string, word: string) => word.length > 2 && new RegExp(`(^|[^\\p{L}])${esc(word)}($|[^\\p{L}])`, "iu").test(text);

/** Judul berita dari RSS media yang meliput data center, yang menyebut tempat atau operatornya lebih dulu. */
export async function newsFor(q: { op?: string; city?: string; admin?: string; country?: string }): Promise<NewsReply> {
  const { values } = await gather(FEEDS.map((f) => ({ name: f.name, url: f.url, run: async () => ({ value: parse(await getText(f.url, { revalidate: 1800, timeout: 8000 }), f.name, f.all), at: null }) })));
  const seen = new Set<string>();
  const short = q.op === "Amazon Web Services" ? "AWS" : "";
  const items = values.flat().flatMap((i) => {
    const key = i.title.toLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    const op = Boolean(q.op && (has(i.text, q.op) || (short && has(i.text, short)))), city = Boolean(q.city && has(i.text, q.city)), admin = Boolean(q.admin && has(i.text, q.admin)), country = Boolean(q.country && has(i.text, q.country));
    const score = (city ? 5 : 0) + (op ? 4 : 0) + (admin ? 3 : 0) + (country ? 2 : 0);
    const about = city || admin ? "place" : op ? "operator" : country ? "country" : "industry";
    return [{ title: i.title, url: i.url, source: i.source, time: i.time, about, score } as const];
  });
  items.sort((a, b) => b.score - a.score || Date.parse(b.time) - Date.parse(a.time));
  return { at: new Date().toISOString(), items: items.slice(0, 12).map((i) => ({ title: i.title, url: i.url, source: i.source, time: i.time, about: i.about })) };
}
