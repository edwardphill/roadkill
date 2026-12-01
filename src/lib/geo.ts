import type { MultiPolygon, Polygon, Position } from "geojson";
import { STATES } from "./regs";

// Works out which state a GPS point is in, in the browser, with no lookup
// service: the US Census state outlines from us-atlas (~115 KB) load the first
// time someone reports, then a point-in-polygon test picks the state.

type Shape = { code: string; polys: Position[][][] };
let shapes: Promise<Shape[]> | null = null;

function loadShapes(): Promise<Shape[]> {
  shapes ??= Promise.all([import("us-atlas/states-10m.json"), import("topojson-client")]).then(([atlas, topo]) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = (atlas.default ?? atlas) as any;
    const fc = topo.feature(data, data.objects.states) as unknown as GeoJSON.FeatureCollection<Polygon | MultiPolygon, { name: string }>;
    const byName = new Map(STATES.map((s) => [s.name, s.code]));
    return fc.features.flatMap((f) => {
      const code = byName.get(f.properties.name);
      if (!code || !f.geometry) return [];
      const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      return [{ code, polys }];
    });
  });
  return shapes;
}

function inRing(x: number, y: number, ring: Position[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Two-letter state code for a point, or null when it is outside the 50 states. */
export async function stateAt(lat: number, lng: number): Promise<string | null> {
  const all = await loadShapes();
  for (const s of all) {
    for (const poly of s.polys) {
      if (inRing(lng, lat, poly[0]) && !poly.slice(1).some((hole) => inRing(lng, lat, hole))) return s.code;
    }
  }
  return null;
}

/** Rough US-wide view for maps with nothing to show yet. */
export const US_CENTER: [number, number] = [39.5, -98.35];
