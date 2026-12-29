import type { StyleSpecification } from "maplibre-gl";

/**
 * Peta dasar buatan sendiri: relief dan kedalaman laut dari data ketinggian terbuka,
 * jalan dan nama tempat dari OpenStreetMap lewat OpenFreeMap. Warnanya sengaja sedang,
 * supaya bidang data dan tiang kampus yang menonjol.
 */
export const OCEAN = "#123E49";
const FONT = ["Noto Sans Regular"];
const BOLD = ["Noto Sans Bold"];
const nameOf = (lang: string) => ["coalesce", ["get", `name:${lang}`], ["get", "name:latin"], ["get", "name"]];

export function baseStyle(lang: string, origin: string): StyleSpecification {
  const label = (color: string, halo = "rgba(8,24,28,.72)", w = 1.3) => ({ "text-color": color, "text-halo-color": halo, "text-halo-width": w, "text-halo-blur": 0.4 });
  return {
    version: 8,
    name: "Aquarius",
    projection: { type: "globe" },
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      dem: {
        type: "raster-dem",
        tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
        encoding: "terrarium",
        tileSize: 256,
        maxzoom: 12,
        attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>',
      },
      // Relief kasar yang selalu ada di bawah, supaya tidak ada petak bolong ketika kamera bergerak cepat.
      // Ubinnya disimpan di situs ini sendiri, jadi benua langsung tampil sebelum ubin rinci datang.
      far: { type: "raster-dem", tiles: [`${origin}/data/dem/{z}/{x}/{y}.webp`], encoding: "terrarium", tileSize: 256, maxzoom: 3, attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>' },
      osm: { type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>' },
      sat: {
        type: "raster",
        tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        maxzoom: 18,
        minzoom: 9,
        attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
      },
      sites: { type: "geojson", data: { type: "FeatureCollection", features: [] }, promoteId: "i" },
      cables: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      landings: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      footprints: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      events: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      picks: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      focus: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": OCEAN } },
      {
        id: "relief-far",
        type: "color-relief",
        source: "far",
        paint: {
          "color-relief-color": [
            "interpolate", ["linear"], ["elevation"],
            -8000, "#0A2730", -5200, "#0F3640", -3600, "#15444F", -2000, "#1C5561", -800, "#276672", -200, "#3A7C86", -30, "#579399", -1, "#72A5A6",
            0, "#8B9A7E", 120, "#97A184", 450, "#A8A98A", 1000, "#B3A685", 1900, "#A6917A", 3200, "#B1A296", 4600, "#D5CFC6", 5800, "#F2F0EB",
          ],
        },
      } as never,
      {
        id: "relief",
        type: "color-relief",
        source: "dem",
        minzoom: 3,
        paint: {
          "color-relief-color": [
            "interpolate", ["linear"], ["elevation"],
            -8000, "#0A2730", -5200, "#0F3640", -3600, "#15444F", -2000, "#1C5561", -800, "#276672", -200, "#3A7C86", -30, "#579399", -1, "#72A5A6",
            0, "#8B9A7E", 120, "#97A184", 450, "#A8A98A", 1000, "#B3A685", 1900, "#A6917A", 3200, "#B1A296", 4600, "#D5CFC6", 5800, "#F2F0EB",
          ],
        },
      } as never,
      { id: "ice", type: "fill", source: "osm", "source-layer": "landcover", filter: ["==", ["get", "class"], "ice"], paint: { "fill-color": "#E9EEEC", "fill-opacity": 0.8 } },
      { id: "wood", type: "fill", source: "osm", "source-layer": "landcover", minzoom: 8, filter: ["==", ["get", "class"], "wood"], paint: { "fill-color": "#6F8A66", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0, 10, 0.35] } },
      { id: "town", type: "fill", source: "osm", "source-layer": "landuse", minzoom: 8, filter: ["in", ["get", "class"], ["literal", ["residential", "commercial", "industrial"]]], paint: { "fill-color": "#C9C2B2", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0, 10, 0.4] } },
      {
        id: "shade-far",
        type: "hillshade",
        source: "far",
        maxzoom: 4,
        paint: { "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], 3, 0.42, 4, 0], "hillshade-shadow-color": "#1C2A2B", "hillshade-highlight-color": "#FBF6EA", "hillshade-accent-color": "#38494A", "hillshade-illumination-direction": 315 },
      },
      {
        id: "shade",
        type: "hillshade",
        source: "dem",
        minzoom: 3,
        paint: { "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], 3, 0, 4, 0.4, 6, 0.36, 12, 0.22], "hillshade-shadow-color": "#1C2A2B", "hillshade-highlight-color": "#FBF6EA", "hillshade-accent-color": "#38494A", "hillshade-illumination-direction": 315 },
      },
      { id: "water", type: "fill", source: "osm", "source-layer": "water", minzoom: 5, paint: { "fill-color": "#1E5A66", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0, 7, 0.9] } },
      { id: "river", type: "line", source: "osm", "source-layer": "waterway", minzoom: 6, paint: { "line-color": "#2D6F7C", "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.5, 13, 2], "line-opacity": 0.8 } },
      { id: "satellite", type: "raster", source: "sat", minzoom: 11, paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], 11.4, 0, 12.8, 1], "raster-saturation": -0.12, "raster-fade-duration": 250 } },
      { id: "road", type: "line", source: "osm", "source-layer": "transportation", minzoom: 7, filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary"]]], layout: { "line-cap": "round" }, paint: { "line-color": "#F1EBDC", "line-opacity": ["interpolate", ["linear"], ["zoom"], 7, 0.12, 10, 0.5, 13, 0.32, 16, 0.2], "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 7, 0.5, 14, 2.6] } },
      { id: "coast", type: "line", source: "osm", "source-layer": "water", maxzoom: 7, paint: { "line-color": "#0E333C", "line-opacity": 0.22, "line-width": 0.6 } },
      { id: "border", type: "line", source: "osm", "source-layer": "boundary", filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1], ["!=", ["get", "disputed"], 1]], paint: { "line-color": "#13292D", "line-opacity": ["interpolate", ["linear"], ["zoom"], 1, 0.35, 6, 0.6], "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.6, 8, 1.4] } },
      { id: "border-disputed", type: "line", source: "osm", "source-layer": "boundary", filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1], ["==", ["get", "disputed"], 1]], paint: { "line-color": "#13292D", "line-opacity": 0.4, "line-width": 0.8, "line-dasharray": [2, 2] } },
      { id: "border-state", type: "line", source: "osm", "source-layer": "boundary", minzoom: 4, filter: ["all", ["==", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]], paint: { "line-color": "#13292D", "line-opacity": 0.28, "line-width": 0.7, "line-dasharray": [3, 2] } },
      { id: "cables", type: "line", source: "cables", layout: { "line-join": "round" }, paint: { "line-color": "#A9DCE3", "line-opacity": 0, "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.7, 6, 1.6], "line-opacity-transition": { duration: 600, delay: 0 } } },
      { id: "landings", type: "circle", source: "landings", minzoom: 3, paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 3, 1.4, 8, 4], "circle-color": "#DFF4F4", "circle-stroke-color": "#0E333C", "circle-stroke-width": 1, "circle-opacity": 0, "circle-stroke-opacity": 0 } },
      { id: "footprints", type: "fill-extrusion", source: "footprints", minzoom: 11, paint: { "fill-extrusion-color": "#FFBE55", "fill-extrusion-height": ["coalesce", ["get", "h"], 14], "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], 11, 0.5, 15, 0.42], "fill-extrusion-vertical-gradient": true } },
      { id: "focus-area", type: "line", source: "focus", filter: ["==", ["geometry-type"], "Polygon"], paint: { "line-color": "#FFFFFF", "line-width": 1.6, "line-opacity": 0.9 } },
      { id: "event-halo", type: "circle", source: "events", paint: { "circle-pitch-alignment": "map", "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, ["+", 5, ["*", 5, ["get", "level"]]], 6, ["+", 14, ["*", 16, ["get", "level"]]]], "circle-color": ["get", "color"], "circle-opacity": 0.18, "circle-stroke-color": ["get", "color"], "circle-stroke-width": 1.2, "circle-stroke-opacity": 0.85 }, layout: { visibility: "none" } },
      { id: "event-core", type: "circle", source: "events", paint: { "circle-radius": 2.6, "circle-color": "#FFFFFF", "circle-stroke-color": ["get", "color"], "circle-stroke-width": 1.6 }, layout: { visibility: "none" } },
      { id: "dots", type: "circle", source: "sites", paint: { "circle-pitch-alignment": "map", "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, ["*", 0.55, ["get", "r"]], 5, ["get", "r"], 10, ["*", 1.7, ["get", "r"]]], "circle-color": ["get", "c"], "circle-opacity": ["interpolate", ["linear"], ["zoom"], 1, 0.85, 12, 0.9, 14, 0], "circle-stroke-color": "#0B2026", "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 1, 0.4, 6, 1], "circle-stroke-opacity": ["interpolate", ["linear"], ["zoom"], 1, 0.5, 12, 0.7, 14, 0] } },
      { id: "dots-hit", type: "circle", source: "sites", paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, 6, 6, 11, 14, 26], "circle-opacity": 0, "circle-color": "#000" } },
      { id: "focus-ring", type: "circle", source: "focus", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, 9, 12, 16, 15, 60], "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#FFFFFF", "circle-stroke-width": 1.8, "circle-stroke-opacity": ["interpolate", ["linear"], ["zoom"], 12, 1, 14, 0] } },
      { id: "picks", type: "circle", source: "picks", paint: { "circle-radius": 12, "circle-color": "#F6F7F4", "circle-stroke-color": "#14201E", "circle-stroke-width": 1.5 } },
      { id: "picks-n", type: "symbol", source: "picks", layout: { "text-field": ["get", "n"], "text-font": BOLD, "text-size": 12, "text-allow-overlap": true, "text-ignore-placement": true }, paint: { "text-color": "#14201E" } },
      { id: "l-ocean", type: "symbol", source: "osm", "source-layer": "water_name", minzoom: 1.6, maxzoom: 7, filter: ["==", ["get", "class"], "ocean"], layout: { "text-field": nameOf(lang) as never, "text-font": FONT, "text-size": 13, "text-letter-spacing": 0.14, "text-max-width": 7 }, paint: label("rgba(205,230,232,.62)", "rgba(8,30,38,.3)", 0.6) },
      { id: "l-country", type: "symbol", source: "osm", "source-layer": "place", minzoom: 1.4, maxzoom: 8, filter: ["all", ["==", ["get", "class"], "country"], ["has", "iso_a2"], ["<=", ["get", "rank"], ["step", ["zoom"], 2, 3, 3, 4, 7]]], layout: { "text-field": nameOf(lang) as never, "text-font": FONT, "text-size": ["interpolate", ["linear"], ["zoom"], 1.5, ["case", ["<=", ["get", "rank"], 2], 12, 10], 6, ["case", ["<=", ["get", "rank"], 2], 18, 14]], "text-max-width": 7, "symbol-sort-key": ["get", "rank"], "text-padding": 6 }, paint: label("#F7F4EA") },
      { id: "l-state", type: "symbol", source: "osm", "source-layer": "place", minzoom: 4.5, maxzoom: 8, filter: ["==", ["get", "class"], "state"], layout: { "text-field": nameOf(lang) as never, "text-font": FONT, "text-size": 11, "text-letter-spacing": 0.08, "text-max-width": 7 }, paint: label("rgba(240,238,228,.78)") },
      { id: "l-city", type: "symbol", source: "osm", "source-layer": "place", minzoom: 4, maxzoom: 14, filter: ["all", ["==", ["get", "class"], "city"], ["<=", ["get", "rank"], ["step", ["zoom"], 4, 5, 6, 7, 9, 9, 20]]], layout: { "text-field": nameOf(lang) as never, "text-font": FONT, "text-size": ["interpolate", ["linear"], ["zoom"], 4, 11, 10, 16], "text-max-width": 8, "symbol-sort-key": ["get", "rank"] }, paint: label("#FFFFFF") },
      { id: "l-town", type: "symbol", source: "osm", "source-layer": "place", minzoom: 9, filter: ["in", ["get", "class"], ["literal", ["town", "suburb", "village"]]], layout: { "text-field": nameOf(lang) as never, "text-font": FONT, "text-size": 12, "text-max-width": 8, "symbol-sort-key": ["get", "rank"] }, paint: label("rgba(255,255,255,.86)") },
      { id: "l-road", type: "symbol", source: "osm", "source-layer": "transportation_name", minzoom: 13.5, layout: { "symbol-placement": "line", "text-field": nameOf(lang) as never, "text-font": FONT, "text-size": 11 }, paint: label("rgba(255,255,255,.75)") },
      { id: "l-sites", type: "symbol", source: "sites", minzoom: 9.5, layout: { "text-field": ["get", "name"], "text-font": BOLD, "text-size": ["interpolate", ["linear"], ["zoom"], 9.5, 11, 15, 14], "text-anchor": "top", "text-offset": [0, 0.8], "text-max-width": 10, "symbol-sort-key": ["-", 0, ["get", "mw"]], "text-optional": true }, paint: label("#FFE9BE", "rgba(8,20,24,.85)", 1.5) },
    ],
  };
}
