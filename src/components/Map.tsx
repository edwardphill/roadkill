"use client";

import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import { useEffect, useRef } from "react";
import { US_CENTER } from "@/lib/geo";

export type MapPoint = { id: string; lat: number; lng: number; color: string; label: string; href?: string };

type Props = {
  points?: MapPoint[];
  // A movable pin: tap the map or drag the pin to change it.
  pick?: { lat: number; lng: number } | null;
  onPick?: (lat: number, lng: number) => void;
  // Zoom to fit the points (or the pin) when they change.
  fit?: boolean;
  className?: string;
};

type L = typeof import("leaflet");

// OpenStreetMap through Leaflet. Loaded only in the browser, on pages that show a map.
export default function Map({ points = [], pick = null, onPick, fit = true, className = "h-64" }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const lib = useRef<L | null>(null);
  const dots = useRef<LayerGroup | null>(null);
  const pin = useRef<Marker | null>(null);
  const onPickRef = useRef(onPick);
  const ready = useRef<Promise<void> | null>(null);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    ready.current = import("leaflet").then((mod) => {
      const Lf = (mod.default ?? mod) as L;
      if (cancelled || !el.current) return;
      lib.current = Lf;
      const m = Lf.map(el.current, { zoomControl: true, attributionControl: true }).setView(US_CENTER, 4);
      Lf.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      m.on("click", (e) => onPickRef.current?.(e.latlng.lat, e.latlng.lng));
      dots.current = Lf.layerGroup().addTo(m);
      map.current = m;
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      pin.current = null;
    };
  }, []);

  // Report dots.
  useEffect(() => {
    ready.current?.then(() => {
      const Lf = lib.current;
      const m = map.current;
      if (!Lf || !m || !dots.current) return;
      dots.current.clearLayers();
      for (const p of points) {
        const c = Lf.circleMarker([p.lat, p.lng], { radius: 9, color: "#fff", weight: 2, fillColor: p.color, fillOpacity: 1 });
        c.bindPopup(p.href ? `<a href="${p.href}" style="font-weight:600">${escapeHtml(p.label)}</a>` : escapeHtml(p.label));
        c.addTo(dots.current);
      }
      if (fit && !pick && points.length > 0) {
        if (points.length === 1) m.setView([points[0].lat, points[0].lng], 13);
        else m.fitBounds(Lf.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [30, 30], maxZoom: 13 });
      }
    });
  }, [points, fit, pick]);

  // The movable pin.
  useEffect(() => {
    ready.current?.then(() => {
      const Lf = lib.current;
      const m = map.current;
      if (!Lf || !m) return;
      if (!pick) {
        pin.current?.remove();
        pin.current = null;
        return;
      }
      if (!pin.current) {
        pin.current = Lf.marker([pick.lat, pick.lng], {
          draggable: !!onPickRef.current,
          icon: Lf.divIcon({ className: "rk-pin", html: "<span></span>", iconSize: [30, 42], iconAnchor: [15, 42] }),
        }).addTo(m);
        pin.current.on("dragend", () => {
          const ll = pin.current!.getLatLng();
          onPickRef.current?.(ll.lat, ll.lng);
        });
        m.setView([pick.lat, pick.lng], 16);
      } else {
        pin.current.setLatLng([pick.lat, pick.lng]);
        if (fit && !m.getBounds().pad(-0.2).contains([pick.lat, pick.lng])) m.setView([pick.lat, pick.lng], Math.max(m.getZoom(), 15));
      }
    });
  }, [pick, fit]);

  return <div ref={el} className={`z-0 w-full overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-800 ${className}`} />;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
