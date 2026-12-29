"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import { toTop } from "@/lib/top";
import { useApp, type ThemePref } from "@/lib/store";
import { Auto, Chat, Close, Mark, Menu, Moon, Search, Sun } from "../icons";
import css from "./shell.module.css";

const NAV = [
  { href: "/atlas", en: "Atlas", id: "Atlas" },
  { href: "/sites", en: "Data centers", id: "Data center" },
  { href: "/siting", en: "Siting studio", id: "Studio lokasi" },
  { href: "/compare", en: "Compare", id: "Bandingkan" },
  { href: "/sources", en: "Sources", id: "Sumber" },
];

const NEXT: Record<ThemePref, ThemePref> = { auto: "day", day: "night", night: "auto" };

export function Header() {
  const t = useT();
  const path = usePathname();
  const lang = useApp((s) => s.lang);
  const theme = useApp((s) => s.theme);
  const compare = useApp((s) => s.compare.length);
  const { setLang, setTheme } = useApp.getState();
  const chatting = useApp((s) => s.ask.open && s.ask.mode === "chat");
  const ask = (mode: "find" | "chat") => useApp.setState((s) => ({ ask: { ...s.ask, seed: undefined, mode, open: !(s.ask.open && s.ask.mode === mode) } }));
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);

  const Light = theme === "auto" ? Auto : theme === "day" ? Sun : Moon;
  const lightName = theme === "auto" ? t("Light follows the sun", "Tampilan mengikuti matahari") : theme === "day" ? t("Always day", "Selalu siang") : t("Always night", "Selalu malam");
  const active = (h: string) => (path === h || path.startsWith(`${h}/`) ? "page" : undefined);

  return (
    <header className={css.head}>
      <Link href="/" className={css.brand} aria-label="Aquarius" onClick={(e) => (setOpen(false), toTop(e, path, "/"))}>
        <Mark />
        <span>Aquarius</span>
      </Link>
      <nav className={css.nav} aria-label={t("Main", "Utama")}>
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} prefetch={false} aria-current={active(n.href)} onClick={n.href === path ? (e) => window.scrollY > 0 && toTop(e, path, n.href) : undefined}>
            {t(n.en, n.id)}
            {n.href === "/compare" && compare > 0 && <span className={css.count}>{compare}</span>}
          </Link>
        ))}
      </nav>
      <div className={css.tools}>
        <button type="button" className={css.ask} onClick={() => ask("find")} aria-label={t("Ask or search anything", "Tanya atau cari apa saja")}>
          <Search size={18} />
          <span className={css.askText}>{t("Ask or search anything", "Tanya atau cari apa saja")}</span>
          <kbd>/</kbd>
        </button>
        <button type="button" className="icon-btn" onClick={() => ask("chat")} aria-expanded={chatting} aria-label={t("Chat with Aquarius", "Ngobrol dengan Aquarius")} title={t("Chat with Aquarius", "Ngobrol dengan Aquarius")}>
          <Chat size={22} />
        </button>
        <button type="button" className={css.lang} onClick={() => setLang(lang === "en" ? "id" : "en")} aria-label={t("Ganti ke Bahasa Indonesia", "Switch to English")}>
          <span data-on={lang === "en" || undefined}>EN</span>
          <span data-on={lang === "id" || undefined}>ID</span>
        </button>
        <button type="button" className={`icon-btn ${css.light}`} onClick={() => setTheme(NEXT[theme])} aria-label={lightName} title={lightName}>
          <Light />
        </button>
        <button type="button" className={`icon-btn ${css.burger}`} aria-expanded={open} aria-controls="menu" aria-label={open ? t("Close menu", "Tutup menu") : t("Open menu", "Buka menu")} onClick={() => setOpen(!open)}>
          {open ? <Close /> : <Menu />}
        </button>
      </div>
      <div id="menu" className={css.menu} data-open={open || undefined} inert={!open}>
        <nav aria-label={t("Menu", "Menu")}>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} prefetch={false} aria-current={active(n.href)} onClick={() => setOpen(false)}>
              {t(n.en, n.id)}
            </Link>
          ))}
          <Link href="/developers" prefetch={false} aria-current={active("/developers")} onClick={() => setOpen(false)}>
            {t("Open data and API", "Data terbuka dan API")}
          </Link>
        </nav>
        <div className={css.menuTools}>
          <div className="seg">
            {(["en", "id"] as const).map((l) => (
              <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
                {l === "en" ? "English" : "Indonesia"}
              </button>
            ))}
          </div>
          <div className="seg">
            {(["auto", "day", "night"] as const).map((l) => (
              <button key={l} type="button" aria-pressed={theme === l} onClick={() => setTheme(l)}>
                {l === "auto" ? t("Sun", "Ikut matahari") : l === "day" ? t("Day", "Siang") : t("Night", "Malam")}
              </button>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}
