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
