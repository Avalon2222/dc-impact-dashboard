import type { ReactNode } from "react";

/** Catatan sumber memakai tautan gaya Markdown. Hanya alamat http(s) yang dijadikan tautan. */
export function Rich({ children }: { children: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of children.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
    out.push(children.slice(last, m.index));
    out.push(
      <a key={m.index} className="link" href={m[2]} target="_blank" rel="noreferrer">
        {m[1]}
      </a>,
    );
    last = m.index + m[0].length;
  }
  out.push(children.slice(last));
  return <>{out}</>;
}
