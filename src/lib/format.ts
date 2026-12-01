import { findSpecies } from "./species";

export const speciesLabel = (id: string) => findSpecies(id)?.label ?? id;

export const STATUS_LABEL: Record<string, string> = {
  reported: "Available",
  claimed: "Claimed",
  salvaged: "Picked up",
  gone: "Gone",
};

export const STATUS_COLOR: Record<string, string> = {
  reported: "#ea580c",
  claimed: "#2563eb",
  salvaged: "#16a34a",
  gone: "#71717a",
};

export function fmtDate(d: Date) {
  return d.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

// "12 min ago", "3 h ago", then the date.
export function fmtAgo(d: Date) {
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
