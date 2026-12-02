// Names the road at a point, so nobody has to type it. Uses OpenStreetMap's
// Nominatim reverse lookup (free; fair use is about one request a second, and
// we only ask once the pin has settled).

const cache = new Map<string, string | null>();

function tidyRef(ref: string) {
  // "I 40;US 70" -> "I-40 / US-70"
  return ref
    .split(";")
    .map((r) => r.trim().replace(/^(I|US|SR|CR|FM|NC|TN|KY|VA|PA)\s+/, "$1-"))
    .join(" / ");
}

export async function roadAt(lat: number, lng: number): Promise<string | null> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (cache.has(key)) return cache.get(key)!;
  const url =
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&namedetails=1&addressdetails=1` +
    `&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) return null;
  const j = (await res.json()) as {
    category?: string;
    namedetails?: { ref?: string; name?: string };
    address?: { road?: string };
  };
  const ref = j.category === "highway" && j.namedetails?.ref ? tidyRef(j.namedetails.ref) : "";
  const name = j.address?.road ?? "";
  let road: string | null = null;
  // "I-40 (Briley Parkway)" is useful; "I-40 (Interstate 40)" is not.
  const sameAsRef = /^(interstate|u\.?s\.?\s|us highway|state (route|highway)|highway|route)\b/i.test(name);
  if (ref && name && !sameAsRef) road = `${ref} (${name})`;
  else road = ref || name || null;
  cache.set(key, road);
  return road;
}

export type Place = { label: string; lat: number; lng: number };

// Typed search for when GPS is off or the animal is somewhere else:
// "I-40 exit 206", "Cookeville TN", "Hwy 70 Lebanon". US only, nearby first.
export async function searchPlaces(q: string, near?: { lat: number; lng: number } | null): Promise<Place[]> {
  const params = new URLSearchParams({ format: "jsonv2", countrycodes: "us", limit: "6", q });
  if (near) {
    const d = 1.5; // ~100 miles: prefer results around here without excluding others
    params.set("viewbox", `${near.lng - d},${near.lat + d},${near.lng + d},${near.lat - d}`);
  }
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Search isn't working right now. Tap the map instead.");
  const rows = (await res.json()) as { display_name: string; lat: string; lon: string }[];
  return rows.map((r) => ({
    label: r.display_name.split(", ").slice(0, 3).join(", "),
    lat: Number(r.lat),
    lng: Number(r.lon),
  }));
}

/** The point `meters` away from (lat, lng) in compass direction `bearingDeg`. */
export function offset(lat: number, lng: number, bearingDeg: number, meters: number) {
  const R = 6371000;
  const b = (bearingDeg * Math.PI) / 180;
  const p1 = (lat * Math.PI) / 180;
  const l1 = (lng * Math.PI) / 180;
  const dr = meters / R;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(dr) + Math.cos(p1) * Math.sin(dr) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(dr) * Math.cos(p1), Math.cos(dr) - Math.sin(p1) * Math.sin(p2));
  return { lat: (p2 * 180) / Math.PI, lng: (l2 * 180) / Math.PI };
}
