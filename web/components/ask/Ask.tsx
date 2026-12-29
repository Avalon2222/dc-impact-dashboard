"use client";
import { usePathname, useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Atlas } from "@/lib/atlas";
import { runFilter } from "@/lib/filter";
import { int, join, power } from "@/lib/format";
import { slugify } from "@/lib/geo";
import { useLang, useT, type Lang } from "@/lib/i18n";
import { describe, fold, interpret } from "@/lib/interpret";
import { countryName } from "@/lib/labels";
import { loadAtlas, useApp } from "@/lib/store";
import type { Site } from "@/lib/types";
import { place } from "@/lib/value";
import { Arrow, Chat, Close, Columns, Fresh, Globe, Pin, Search, Send, Stop } from "../icons";
import { CardView, useShowOnGlobe } from "./Cards";
import { Say } from "./Say";
import { restoreChat, useChat } from "./chat";
import css from "./ask.module.css";

/** Pencarian dan percakapan. Buka dengan "/", Ctrl K, atau tombol di kepala halaman. */
export function Ask() {
  const { open, mode } = useApp((s) => s.ask);
  const path = usePathname();

  useEffect(() => {
    restoreChat();
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
      if ((e.key === "/" && !typing && !e.ctrlKey && !e.metaKey) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        useApp.setState((s) => ({ ask: { ...s.ask, open: true, mode: "find" } }));
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  // Pindah halaman: konteks "tentang lokasi ini" mengikuti halaman yang sedang dibuka.
  useEffect(() => {
    const id = path.match(/^\/site\/(.+)$/)?.[1];
    useApp.setState((s) => ({ ask: { ...s.ask, about: id ? decodeURIComponent(id) : undefined } }));
  }, [path]);

  useEffect(() => {
    if (open) loadAtlas().catch(() => {});
  }, [open]);

  if (!open) return null;
  return mode === "chat" ? <Talk /> : <Find />;
}

const shut = () => useApp.setState((s) => ({ ask: { ...s.ask, open: false } }));

const EXAMPLES: Record<Lang, string[]> = {
  en: ["Data centers in Indonesia with high water stress", "Biggest AI campuses under construction", "Compare Singapore and Johor", "What is threatening data centers right now?", "Which countries are building the most?", "Is Batam a good place for a 100 MW data center?"],
  id: ["Data center di Indonesia dengan tekanan air tinggi", "Kampus AI terbesar yang sedang dibangun", "Bandingkan Singapura dan Johor", "Apa yang sedang mengancam data center saat ini?", "Negara mana yang paling banyak membangun?", "Apakah Batam cocok untuk data center 100 MW?"],
};
const aboutThis = (n: string, lang: Lang) =>
  lang === "id" ? [`Apa risiko terbesar ${n}?`, `Dari mana ${n} mendapat listrik dan air?`, `Bandingkan ${n} dengan kampus lain di sekitarnya`] : [`What is the biggest risk to ${n}?`, `Where does ${n} get its power and water?`, `How does ${n} compare with others nearby?`];

type Hit = { key: string; icon: "ask" | "map" | "place" | "op" | "site"; title: string; sub?: string; right?: string; go: () => void; group?: string };

function searchAll(atlas: Atlas, q: string, lang: Lang) {
  const n = fold(q).trim(), words = n.split(/\s+/).filter(Boolean);
  const starts = (name: string) => {
    const f = fold(name);
    return f.startsWith(n) ? 2 : words.every((w) => f.split(/[^\p{L}\p{N}]+/u).some((p) => p.startsWith(w))) ? 1 : 0;
  };
  const best = <T,>(list: T[], name: (x: T) => string, weight: (x: T) => number, max: number) =>
    list.map((x) => [starts(name(x)), weight(x), x] as const).filter((r) => r[0] > 0).sort((a, b) => b[0] - a[0] || b[1] - a[1]).slice(0, max).map((r) => r[2]);
  const count = (f: (s: Site) => boolean) => atlas.sites.reduce((a, s) => a + (f(s) ? 1 : 0), 0);
  const countries = best(atlas.countries, (c) => `${c.name} ${countryName(c.iso2, c.name, lang)}`, (c) => count((s) => s.iso2 === c.iso2), 2).map((c) => ({ ...c, n: count((s) => s.iso2 === c.iso2) }));
  const ops = best(atlas.ops.filter(Boolean), (o) => o, (o) => count((s) => s.op === o), 2).map((o) => ({ name: o, n: count((s) => s.op === o) }));
  const sites: [number, Site][] = [];
  for (const s of atlas.sites) {
    const name = fold(s.name), all = ` ${fold(`${s.name} ${s.op} ${s.city} ${s.admin} ${s.country}`)}`;
    if (!words.every((w) => all.includes(` ${w}`) || name.includes(w))) continue;
    sites.push([(name.startsWith(n) ? 4 : name.includes(n) ? 2 : 0) + Math.log10(1 + (s.mw ?? s.plan ?? 0)), s]);
  }
  return { countries, ops, sites: sites.sort((a, b) => b[0] - a[0]).slice(0, 5).map((x) => x[1]), nSites: sites.length };
}

function Find() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const atlas = useApp((s) => s.atlas);
  const about = useApp((s) => s.ask.about);
  const talk = useChat((s) => s.list.length > 0);
  const show = useShowOnGlobe();
  const [q, setQ] = useState(() => useApp.getState().ask.seed ?? "");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const typed = useDeferredValue(q);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    input.current?.focus();
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  const ask = (text: string) => {
    useApp.setState((s) => ({ ask: { ...s.ask, open: true, mode: "chat" } }));
    void useChat.getState().ask(text);
  };
  const open = (href: string) => {
    shut();
    router.push(href);
  };

  const hits = useMemo((): Hit[] => {
    const s = typed.trim();
    if (!atlas) return [];
    if (s.length < 2) {
      const here = about ? atlas.byId.get(about) : undefined;
      return [
        ...(talk ? [{ key: "back", icon: "ask" as const, title: t("Back to your conversation", "Kembali ke percakapanmu"), go: () => useApp.setState((x) => ({ ask: { ...x.ask, open: true, mode: "chat" } })) }] : []),
        ...(here ? aboutThis(here.name, lang) : []).map((e, i) => ({ key: `h${i}`, icon: "ask" as const, title: e, go: () => ask(e), group: i ? undefined : t("About this place", "Tentang tempat ini") })),
        ...EXAMPLES[lang].slice(0, here ? 3 : 6).map((e, i) => ({ key: `e${i}`, icon: "ask" as const, title: e, go: () => ask(e), group: i ? undefined : t("Try asking", "Coba tanyakan") })),
      ];
    }
    const u = interpret(s, atlas), found = searchAll(atlas, s, lang), out: Hit[] = [];
    const filter = Object.keys(u.filter).length && u.sure && !u.compare ? u.filter : null;
    const n = filter ? runFilter(atlas.sites, filter).length : 0;
    const asks: Hit = { key: "ask", icon: "ask", title: s, sub: t("Ask Aquarius", "Tanya Aquarius"), go: () => ask(s) };
    const question = /[?]$/.test(s) || s.split(/\s+/).length > 3 || u.compare;
    if (question) out.push(asks);
    if (filter && n > 0) out.push({ key: "map", icon: "map", title: describe(filter, lang, atlas).join(", "), sub: t("Show on the globe", "Tampilkan di peta"), right: int(n, lang), go: () => (shut(), show(filter)) });
    found.countries.forEach((c, i) => out.push({ key: c.iso2, icon: "place", title: countryName(c.iso2, c.name, lang), sub: t("Country", "Negara"), right: int(c.n, lang), go: () => open(`/country/${c.iso2.toLowerCase()}`), group: i ? undefined : t("Places and operators", "Tempat dan operator") }));
    found.ops.forEach((o, i) => out.push({ key: o.name, icon: "op", title: o.name, sub: t("Operator", "Operator"), right: int(o.n, lang), go: () => open(`/operator/${slugify(o.name)}`), group: i || found.countries.length ? undefined : t("Places and operators", "Tempat dan operator") }));
    found.sites.forEach((x, i) => out.push({ key: x.id, icon: "site", title: x.name, sub: place(x, lang), right: x.mw ? join(power(x.mw, lang)) : x.plan ? join(power(x.plan, lang)) : undefined, go: () => open(`/site/${x.id}`), group: i ? undefined : t(`Data centers, ${int(found.nSites)} found`, `Data center, ${int(found.nSites, "id")} ditemukan`) }));
    if (!question) out.push(asks);
    return out;
    // `ask`, `open`, dan `show` hanya memakai rute dan simpanan yang tetap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atlas, typed, lang, about, talk, t]);

  const sel = Math.min(at, Math.max(0, hits.length - 1));
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return shut();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const to = (sel + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % Math.max(1, hits.length);
      setAt(to);
      box.current?.querySelector(`[data-i="${to}"]`)?.scrollIntoView({ block: "nearest" });
    }
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      // Ketikan terakhir mungkin belum terbaca daftar, jadi kalimat tanya langsung dikirim apa adanya.
      if (q.trim() !== typed.trim() && q.trim()) return ask(q);
      hits[sel]?.go();
    }
    if (e.key === "Tab") {
      e.preventDefault();
      input.current?.focus();
    }
  };
  const ICON = { ask: Chat, map: Globe, place: Pin, op: Columns, site: Pin };

  return (
    <>
      <div className={css.veil} onClick={shut} />
      <div className={css.find} role="dialog" aria-modal="true" aria-label={t("Ask or search", "Tanya atau cari")} onKeyDown={key}>
        <div className={css.box}>
          <Search />
          <input ref={input} value={q} onChange={(e) => (setQ(e.target.value), setAt(0))} placeholder={t("A place, a company, or any question", "Tempat, perusahaan, atau pertanyaan apa saja")} role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-activedescendant={hits.length ? `${id}-${sel}` : undefined} aria-autocomplete="list" aria-label={t("Ask or search", "Tanya atau cari")} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" maxLength={300} />
          <button type="button" className="icon-btn" onClick={shut} aria-label={t("Close", "Tutup")}>
            <Close />
          </button>
        </div>
        <div className={css.results} ref={box} role="listbox" id={`${id}-list`} aria-label={t("Results", "Hasil")}>
          {hits.map((h, i) => {
            const I = ICON[h.icon];
            return (
              <div key={h.key} role="presentation">
                {h.group && <p className={css.group}>{h.group}</p>}
                <button type="button" id={`${id}-${i}`} data-i={i} role="option" aria-selected={i === sel} tabIndex={-1} className={`${css.hit} ${h.key === "ask" ? css.askHit : ""}`} onPointerMove={() => i !== at && setAt(i)} onClick={h.go}>
                  <I size={19} />
                  <span>
                    <strong>{h.title}</strong>
                    {h.sub && <small>{h.sub}</small>}
                  </span>
                  {h.right && <em>{h.right}</em>}
                </button>
              </div>
            );
          })}
        </div>
        <div className={css.keys} aria-hidden="true">
          <span>{t("Up and down to choose", "Panah atas dan bawah untuk memilih")}</span>
          <span>{t("Enter to open", "Enter untuk membuka")}</span>
          <span>{t("Esc to close", "Esc untuk menutup")}</span>
        </div>
      </div>
    </>
  );
}

function Talk() {
  const t = useT();
  const lang = useLang();
  const { list, busy, ask, stop, clear } = useChat();
  const about = useApp((s) => s.ask.about);
  const here = useApp((s) => (s.ask.about ? s.atlas?.byId.get(s.ask.about) : undefined));
  const [q, setQ] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) area.current?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => e.key === "Escape" && shut();
    window.addEventListener("keydown", k);
    // Papan ketik ponsel menutupi bagian bawah layar: panelnya ikut naik.
    const v = window.visualViewport;
    const fit = () => {
      if (!v || !panel.current) return;
      const kb = Math.max(0, window.innerHeight - v.height - v.offsetTop);
      panel.current.style.setProperty("--kb", `${kb}px`);
      panel.current.style.setProperty("--seen", `${v.height}px`);
    };
    fit();
    v?.addEventListener("resize", fit);
    v?.addEventListener("scroll", fit);
    return () => {
      window.removeEventListener("keydown", k);
      v?.removeEventListener("resize", fit);
      v?.removeEventListener("scroll", fit);
    };
  }, []);

  // Pertanyaan baru naik ke atas panel dan jawabannya tumbuh di bawahnya, jadi mata tidak perlu mengejar tulisan.
  const n = list.length;
  useLayoutEffect(() => {
    const el = log.current, last = el?.lastElementChild as HTMLElement | null, mine = last?.previousElementSibling as HTMLElement | null;
    if (!el || !n || !last || !mine) return;
    last.style.minHeight = `${Math.max(0, el.clientHeight - mine.offsetHeight - 70)}px`;
    el.scrollTo({ top: mine.offsetTop - 18, behavior: n > 2 ? "smooth" : "auto" });
  }, [n]);

  useEffect(() => {
    document.documentElement.dataset.chat = "";
    return () => {
      delete document.documentElement.dataset.chat;
    };
  }, []);

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    setQ("");
    if (area.current) area.current.style.height = "";
    void ask(text);
  };
  // Di ponsel, membuka peta atau halaman menutup panelnya supaya hasilnya terlihat.
  const left = () => window.innerWidth < 760 && shut();
  const tries = here ? aboutThis(here.name, lang) : EXAMPLES[lang].slice(0, 5);

  return (
    <aside className={css.chat} ref={panel} role="dialog" aria-label={t("Conversation with Aquarius", "Percakapan dengan Aquarius")}>
      <div className={css.chatHead}>
        <h2>{t("Ask Aquarius", "Tanya Aquarius")}</h2>
        {list.length > 0 && (
          <button type="button" className="icon-btn" onClick={clear} aria-label={t("New conversation", "Percakapan baru")} title={t("New conversation", "Percakapan baru")}>
            <Fresh />
          </button>
        )}
        <button type="button" className="icon-btn" onClick={shut} aria-label={t("Close", "Tutup")}>
          <Close />
        </button>
      </div>
      <div className={css.log} ref={log} aria-live="polite" aria-busy={busy}>
        {!list.length && (
          <div className={css.hello}>
            <p>{t("Ask about any data center, company, country or risk. Every figure comes from the atlas, never from memory.", "Tanyakan data center, perusahaan, negara, atau risiko apa saja. Semua angkanya diambil dari atlas, bukan dari ingatan.")}</p>
            <div className={css.try}>
              {tries.map((e) => (
                <button key={e} type="button" onClick={() => send(e)}>
                  {e}
                  <Arrow size={18} />
                </button>
              ))}
            </div>
          </div>
        )}
        {list.map((m, i) =>
          m.role === "user" ? (
            <p key={i} className={css.me}>
              {m.text}
            </p>
          ) : (
            <div key={i} className={css.it}>
              {m.text && (
                <div className={css.text}>
                  <Say text={m.text} onLink={left} />
                </div>
              )}
              {m.cards.map((c, k) => (
                <CardView key={k} card={c} onGo={left} />
              ))}
              {m.step !== null && busy && i === list.length - 1 && (
                <p className={css.step} role="status">
                  <span className={css.wave} aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  {m.step || t("Reading your question", "Membaca pertanyaanmu")}
                </p>
              )}
              {m.failed && (
                <p className={css.step}>
                  {t("The answer did not arrive.", "Jawabannya tidak sampai.")}
                  <button type="button" className="link" onClick={() => send((list[i - 1] as { text: string }).text)}>
                    {t("Try again", "Coba lagi")}
                  </button>
                </p>
              )}
              {!busy && i === list.length - 1 && m.next.length > 0 && (
                <div className={css.next}>
                  {m.next.map((n) => (
                    <button key={n} type="button" onClick={() => send(n)}>
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ),
        )}
      </div>
      <form
        className={css.form}
        onSubmit={(e) => {
          e.preventDefault();
          send(q);
        }}
      >
        {about && here && (
          <p className={css.about}>
            <span>{t(`About ${here.name}`, `Tentang ${here.name}`)}</span>
            <button type="button" onClick={() => useApp.setState((s) => ({ ask: { ...s.ask, about: undefined } }))} aria-label={t("Ask about everything instead", "Tanya secara umum saja")}>
              <Close size={15} />
            </button>
          </p>
        )}
        <div className={css.field}>
          <textarea
            ref={area}
            rows={1}
            value={q}
            maxLength={800}
            placeholder={t("Ask a question", "Tulis pertanyaan")}
            aria-label={t("Your question", "Pertanyaanmu")}
            onChange={(e) => {
              setQ(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${e.target.scrollHeight}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(q);
              }
            }}
          />
          {busy ? (
            <button type="button" onClick={stop} aria-label={t("Stop", "Hentikan")}>
              <Stop />
            </button>
          ) : (
            <button type="submit" disabled={!q.trim()} aria-label={t("Send", "Kirim")}>
              <Send />
            </button>
          )}
        </div>
        <p className={css.fine}>{t("Written by an AI model from atlas data. Check the site page before you rely on a figure.", "Ditulis model AI dari data atlas. Periksa halaman lokasinya sebelum memakai angkanya.")}</p>
      </form>
    </aside>
  );
}
