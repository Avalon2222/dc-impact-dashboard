import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { decodeAtlas, type Atlas } from "../atlas";
import type { Country, Meta, Operator, SiteDetail } from "../types";

const ROOT = process.cwd();
const kept = new Map<string, Promise<unknown>>();

function once<T>(key: string, make: () => Promise<T>): Promise<T> {
  let job = kept.get(key) as Promise<T> | undefined;
  if (!job) {
    job = make();
    kept.set(key, job);
    job.catch(() => kept.delete(key));
  }
  return job;
}
const json = <T,>(...parts: string[]) => once<T>(parts.join("/"), async () => JSON.parse(await readFile(path.join(ROOT, ...parts), "utf8")) as T);

export const atlasData = (): Promise<Atlas> => once("atlas", async () => decodeAtlas(JSON.parse(await readFile(path.join(ROOT, "public/data/sites.json"), "utf8"))));
export const countriesData = () => json<Country[]>("data", "countries.json");
export const operatorsData = () => json<Operator[]>("data", "operators.json");
/** Batas bawah dan atas tiap lokasi yang berjalan: MW, GWh setahun, m³ setahun. */
export type Bounds = Record<string, [number, number, number, number, number, number]>;
export const boundsData = () => json<Bounds>("data", "ranges.json");
export const metaData = () => json<Meta>("data", "meta.json");

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
/** Rincian lokasi dibagi ke 64 berkas menurut CRC32 dari id-nya, sama dengan perkaya.py. */
export function shardOf(id: string): number {
  let c = 0xffffffff;
  for (const b of new TextEncoder().encode(id)) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return ((c ^ 0xffffffff) >>> 0) % 64;
}

export async function siteDetail(id: string): Promise<SiteDetail | null> {
  if (!/^[\p{L}\p{N}._-]{1,140}$/u.test(id)) return null;
  const all = await json<Record<string, SiteDetail>>("data", "detail", `${String(shardOf(id)).padStart(2, "0")}.json`);
  return Object.hasOwn(all, id) ? all[id] : null;
}
