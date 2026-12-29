import Link from "next/link";
import type { ReactNode } from "react";

/** Teks jawaban: tebal, tautan, dan daftar sederhana. Tautan luar hanya diterima dari alamat https. */
export function Say({ text, onLink }: { text: string; onLink?: () => void }) {
  const blocks = text.replace(/\r/g, "").split(/\n{2,}|\n(?=\s*(?:[-*•]|\d+\.)\s)/).filter((b) => b.trim());
  const out: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`l${out.length}`}>{list}</ul>);
    list = [];
  };
  blocks.forEach((b, i) => {
    const m = b.match(/^\s*(?:[-*•]|\d+\.)\s+([\s\S]*)$/);
    if (m) list.push(<li key={i}>{inline(m[1], onLink)}</li>);
    else {
      flush();
      out.push(<p key={i}>{inline(b.replace(/^#+\s*/, ""), onLink)}</p>);
    }
  });
  flush();
  return <>{out}</>;
}

function inline(raw: string, onLink?: () => void): ReactNode[] {
  // Alamat yang ditulis telanjang di belakang nama dibuang: kartunya sudah menautkan ke halaman yang sama.
  const s = raw.replace(/(\]?)\s?\(\/(?:site|country|operator)\/[^\s)]*\)/g, (all, link) => (link ? all : ""));
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of s.matchAll(/\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    out.push(s.slice(at, m.index));
    const [all, bold, label, href] = m;
    if (bold) out.push(<strong key={m.index}>{bold}</strong>);
    else if (/^\/(?!\/)/.test(href))
      out.push(
        <Link key={m.index} href={href} prefetch={false} className="link" onClick={onLink}>
          {label}
        </Link>,
      );
    else if (href.startsWith("https://"))
      out.push(
        <a key={m.index} href={href} target="_blank" rel="noreferrer" className="link">
          {label}
        </a>,
      );
    else out.push(label);
    at = m.index + all.length;
  }
  out.push(s.slice(at));
  return out;
}
