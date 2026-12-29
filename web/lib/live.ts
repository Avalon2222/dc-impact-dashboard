"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

type Entry = { data?: unknown; error?: boolean; at: number; run?: Promise<void>; subs: Set<() => void> };
const box = new Map<string, Entry>();

function entry(url: string): Entry {
  let e = box.get(url);
  if (!e) box.set(url, (e = { at: 0, subs: new Set() }));
  return e;
}

function pull(url: string, e: Entry): Promise<void> {
  return (e.run ??= fetch(url)
    .then(async (r) => {
      if (!r.ok) throw new Error(String(r.status));
      e.data = await r.json();
      e.error = false;
    })
    .catch(() => {
      e.error = true;
    })
    .finally(() => {
      e.at = Date.now();
      e.run = undefined;
      e.subs.forEach((f) => f());
    }));
}

/** Data langsung yang disegarkan berkala, dibagi oleh semua komponen yang memakainya. Berhenti saat tab tidak dilihat. */
export function useLive<T>(url: string | null, every = 120_000): { data: T | undefined; error: boolean; loading: boolean; at: number } {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!url) return;
    const e = entry(url);
    const sub = () => tick((n) => n + 1);
    e.subs.add(sub);
    const go = () => {
      if (!document.hidden && Date.now() - e.at > (e.error ? 30_000 : every) * 0.9) void pull(url, e);
    };
    go();
    const id = setInterval(go, Math.min(every, 30_000));
    document.addEventListener("visibilitychange", go);
    return () => {
      e.subs.delete(sub);
      clearInterval(id);
      document.removeEventListener("visibilitychange", go);
    };
  }, [url, every]);
  const e = url ? entry(url) : undefined;
  return { data: e?.data as T | undefined, error: Boolean(e?.error && !e.data), loading: Boolean(url && !e?.data && !e?.error), at: e?.at ?? 0 };
}

const never = () => () => {};
/** Baru benar setelah halaman hidup di peramban, untuk bagian yang bergantung pada jam pengunjung. */
export const useMounted = () => useSyncExternalStore(never, () => true, () => false);
