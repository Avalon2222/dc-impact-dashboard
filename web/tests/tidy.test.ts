import { describe, expect, it } from "vitest";
import { tidy, tidyStream } from "../lib/tidy";

const alir = (potongan: string[], lang: "en" | "id" = "en") => {
  const t = tidyStream(lang);
  return potongan.map((p) => t.push(p)).join("") + t.end();
};

describe("tidy", () => {
  it("merapikan angka dan persen", () => {
    expect(tidy("0,9 % dari 654\u202f000 orang", "id")).toBe("0,9% dari 654.000 orang");
    expect(tidy("654\u202f000 U\u202fS residents, 1.07\u202fbillion L")).toBe("654,000 US residents, 1.07 billion L");
    expect(tidy("panas — kering【4†L1】.")).toBe("panas, kering.");
  });

  it("hasil mengalir sama dengan hasil sekaligus, di mana pun teksnya terpotong", () => {
    const teks = "Listriknya 4,53 TWh, atau 0,9\u202f% dari 654\u202f000 rumah — kira-kira【1†x】. U\u202fS 54 % lebih kotor.\n\nBaris baru 12\u202f345 678.";
    for (let n = 1; n <= 9; n++) {
      const p: string[] = [];
      for (let i = 0; i < teks.length; i += n) p.push(teks.slice(i, i + n));
      expect(alir(p, "id")).toBe(tidy(teks, "id"));
    }
  });
});
