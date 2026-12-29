import { readFileSync } from "node:fs";
import { describe as group, expect, it } from "vitest";
import { decodeAtlas } from "@/lib/atlas";
import { runFilter } from "@/lib/filter";
import { describe as words, interpret } from "@/lib/interpret";

const atlas = decodeAtlas(JSON.parse(readFileSync("public/data/sites.json", "utf8")));
const q = (s: string) => interpret(s, atlas);

group("interpret", () => {
  const cases: [string, object, boolean?][] = [
    ["data centers in Indonesia with high water stress", { iso2: ["ID"], min: { water: 60 }, sort: { key: "water", dir: "desc" } }],
    ["data center di Indonesia yang krisis air", { iso2: ["ID"], min: { water: 60 }, sort: { key: "water", dir: "desc" } }],
    ["Google data centers in Europe", { ops: ["Google"] }],
    ["AWS in Ohio over 100 MW", { ops: ["Amazon Web Services"], admin: "Ohio", iso2: ["US"], min: { mw: 100 } }],
    ["biggest AI campuses under construction", { seg: ["ai"], status: ["construction"], sort: { key: "plan", dir: "desc" } }],
    ["top 5 largest data centers in Germany", { iso2: ["DE"], limit: 5, sort: { key: "mw", dir: "desc" } }],
    ["cleanest grid in Asia", { sort: { key: "ci", dir: "asc" } }],
    ["yang paling boros air di Singapura", { iso2: ["SG"], sort: { key: "m3", dir: "desc" } }],
    ["Equinix di Jepang", { ops: ["Equinix"], iso2: ["JP"] }],
    ["how many data centers are in the Netherlands?", { iso2: ["NL"] }],
    ["earthquake risk in Japan", { iso2: ["JP"], min: { quake: 60 }, sort: { key: "quake", dir: "desc" } }],
    ["data center dengan risiko banjir rendah di Malaysia", { iso2: ["MY"], max: { flood: 30 }, sort: { key: "flood", dir: "asc" } }],
    ["hyperscale planned in the US", { seg: ["cloud"], status: ["planned"], iso2: ["US"] }],
  ];
  it.each(cases)("%s", (s, want) => {
    const r = q(s);
    expect(r.filter).toMatchObject(want);
    expect(r.sure, r.rest.join(",")).toBe(true);
    expect(runFilter(atlas.sites, r.filter).length).toBeGreaterThan(0);
  });
  it("kota menjadi radius", () => {
    const r = q("how much water do data centers in Jakarta use?");
    expect(r.filter.near?.label).toBe("Jakarta");
    expect(r.about).toBe("m3");
    expect(r.sure).toBe(true);
  });
  it("tidak menebak ketika ada kata yang asing", () => {
    expect(q("who invented the transistor").sure).toBe(false);
    expect(q("tell us a joke").filter).toEqual({});
  });
  it("dua tempat dibandingkan", () => {
    const r = q("compare Singapore and Johor");
    expect(r.compare).toBe(true);
    expect(r.places.map((p) => p.label)).toEqual(["Singapore", "Johor"]);
  });
  it("bisa ditulis ulang", () => {
    expect(words(q("AWS in Ohio over 100 MW").filter, "en", atlas).join(", ")).toBe("Amazon Web Services, Ohio, over 100 MW");
  });
});
