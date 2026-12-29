import { NextResponse } from "next/server";

export const UA = "aquarius-atlas/1.0";

/** Ambil dengan batas waktu dan simpanan sebentar, supaya sumber publiknya tidak terbebani. */
export async function get(url: string, opt: { revalidate?: number; timeout?: number; headers?: Record<string, string> } = {}): Promise<Response> {
  const r = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "*/*", ...opt.headers },
    signal: AbortSignal.timeout(opt.timeout ?? 9000),
    next: { revalidate: opt.revalidate ?? 240 },
  });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r;
}

export const getJson = async <T,>(url: string, opt?: Parameters<typeof get>[1]): Promise<T> => (await get(url, opt)).json() as Promise<T>;
export const getText = async (url: string, opt?: Parameters<typeof get>[1]) => (await get(url, opt)).text();

export function reply(body: unknown, seconds: number, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": status === 200 ? `public, max-age=30, s-maxage=${seconds}, stale-while-revalidate=${seconds * 6}` : "no-store" },
  });
}

/** Jalankan banyak sumber sekaligus. Yang gagal dicatat, yang lain tetap tampil. */
export async function gather<T>(jobs: { name: string; url: string; run: () => Promise<{ value: T; at: string | null }> }[]) {
  const done = await Promise.allSettled(jobs.map((j) => j.run()));
  return {
    values: done.flatMap((d) => (d.status === "fulfilled" ? [d.value.value] : [])),
    feeds: jobs.map((j, i) => {
      const d = done[i];
      if (d.status === "rejected") console.warn(`umpan ${j.name}:`, d.reason instanceof Error ? d.reason.message : d.reason);
      return { name: j.name, url: j.url, ok: d.status === "fulfilled", at: d.status === "fulfilled" ? d.value.at : null };
    }),
  };
}

/** Ubah jam setempat ("2026-12-29 13:31") di sebuah zona waktu menjadi ISO UTC. */
export function localToIso(y: number, mo: number, d: number, h: number, mi: number, zone: string): string {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
  const p = Object.fromEntries(f.formatToParts(guess).map((x) => [x.type, Number(x.value)]));
  const seen = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return new Date(guess - (seen - guess)).toISOString();
}

export const unXml = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([\da-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const tag = (x: string, name: string) => {
  const m = x.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? unXml(m[1]) : "";
};

/** Simpan satu hasil di memori selama beberapa menit dan bagikan ke permintaan yang datang bersamaan. */
export function shared<T>(ms: number, make: () => Promise<T>): () => Promise<T> {
  let kept: { at: number; job: Promise<T> } | null = null;
  return () => {
    if (kept && Date.now() - kept.at < ms) return kept.job;
    const mine = { at: Date.now(), job: make() };
    kept = mine;
    mine.job.catch(() => {
      if (kept === mine) kept = null;
    });
    return mine.job;
  };
}
