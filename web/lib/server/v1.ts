import "server-only";
import { NextResponse } from "next/server";
import { SITE_URL } from "../site";
import type { Site } from "../types";

const HEAD = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Cache-Control": "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800" };

export const ok = (body: unknown) => NextResponse.json(body, { headers: HEAD });
export const bad = (error: string, status = 400) => NextResponse.json({ error, docs: `${SITE_URL}/developers` }, { status, headers: { ...HEAD, "Cache-Control": "no-store" } });
export const file = (body: string, type: string, name: string) => new Response(body, { headers: { ...HEAD, "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"` } });

/** Bentuk satu lokasi di API publik: nama lengkap, satuan tertulis di nama kolomnya. */
export const flat = (s: Site) => ({
  id: s.id, name: s.name, operator: s.op || null, type: s.seg, status: s.status, latitude: s.lat, longitude: s.lon, position_approximate: s.approx, country_code: s.iso2, country: s.country, region: s.admin || null, city: s.city || null, opened: s.year,
  running_mw: s.mw, running_mw_basis: s.mwBasis, planned_mw: s.plan, electricity_gwh_per_year: s.gwh, water_m3_per_year: s.m3, grid_g_co2_per_kwh: s.ci, floor_area_m2: s.area, people_within_25_km: s.p25,
  risk_total: s.risk, risk_water: s.water, risk_flood: s.flood, risk_heat: s.heat, risk_quake: s.quake, risk_cyclone: s.storm, risk_drought: s.drought, evidence_grade: s.grade, url: `${SITE_URL}/site/${s.id}`,
});
