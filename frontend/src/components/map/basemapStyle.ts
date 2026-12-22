import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";

const ROADS: ExpressionSpecification = [
  "in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary", "minor"]],
];
const NAME: ExpressionSpecification = ["coalesce", ["get", "name:en"], ["get", "name"]];
const FONT = ["Noto Sans Regular"];
const byZoom = (z1: number, v1: number, z2: number, v2: number): ExpressionSpecification =>
  ["interpolate", ["linear"], ["zoom"], z1, v1, z2, v2];

/**
 * The ground under the pins: OpenFreeMap's OpenStreetMap tiles (no key, no
 * account) drawn in our own tokens, so it follows day and night. This file is
 * the only place that knows the tile provider. See docs/adr/010-map-tiles.md.
 */
export function basemapStyle(token: (name: string) => string): StyleSpecification {
  const land = token("--map-land");
  const label = (color: string, width = 1.5) => ({ "text-color": token(color), "text-halo-color": land, "text-halo-width": width });
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: { osm: { type: "vector", url: "https://tiles.openfreemap.org/planet" } },
    layers: [
      { id: "land", type: "background", paint: { "background-color": land } },
      { id: "park", type: "fill", source: "osm", "source-layer": "park", paint: { "fill-color": token("--map-park"), "fill-opacity": 0.7 } },
      { id: "wood", type: "fill", source: "osm", "source-layer": "landcover", filter: ["==", ["get", "class"], "wood"], paint: { "fill-color": token("--map-wood"), "fill-opacity": 0.55 } },
      { id: "park-edge", type: "line", source: "osm", "source-layer": "park", filter: ["==", ["get", "class"], "national_park"], paint: { "line-color": token("--good"), "line-width": 1.5, "line-opacity": 0.55 } },
      { id: "water", type: "fill", source: "osm", "source-layer": "water", paint: { "fill-color": token("--map-water") } },
      { id: "stream", type: "line", source: "osm", "source-layer": "waterway", paint: { "line-color": token("--map-water"), "line-width": byZoom(8, 0.6, 14, 2) } },
      { id: "road-edge", type: "line", source: "osm", "source-layer": "transportation", filter: ROADS, paint: { "line-color": token("--map-road-edge"), "line-width": byZoom(7, 1.5, 14, 7) } },
      { id: "road", type: "line", source: "osm", "source-layer": "transportation", filter: ROADS, paint: { "line-color": token("--map-road"), "line-width": byZoom(7, 0.8, 14, 5) } },
      { id: "water-name", type: "symbol", source: "osm", "source-layer": "water_name", layout: { "text-field": NAME, "text-font": FONT, "text-size": 11 }, paint: label("--info", 1) },
      { id: "peak", type: "symbol", source: "osm", "source-layer": "mountain_peak", minzoom: 10, filter: ["<=", ["get", "rank"], 2], layout: { "text-field": NAME, "text-font": FONT, "text-size": 10.5 }, paint: label("--soft", 1.2) },
      // Points only: a park's outline carries its name too, and would repeat it once per tile.
      { id: "park-name", type: "symbol", source: "osm", "source-layer": "park", filter: ["all", ["has", "name"], ["==", ["geometry-type"], "Point"]], layout: { "text-field": NAME, "text-font": FONT, "text-size": 12.5, "text-max-width": 8, "symbol-sort-key": ["coalesce", ["get", "rank"], 99] }, paint: label("--good") },
      { id: "place", type: "symbol", source: "osm", "source-layer": "place", filter: ["in", ["get", "class"], ["literal", ["city", "town", "village", "hamlet"]]], layout: { "text-field": NAME, "text-font": FONT, "text-size": 12.5 }, paint: label("--ink") },
    ],
  };
}
