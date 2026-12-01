"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { NameField, useAuth } from "@/components/Auth";
import { stateAt } from "@/lib/geo";
import { roadAt } from "@/lib/road";
import { evaluate, getState, REGS_VERSION, STATES } from "@/lib/regs";
import { findSpecies, QUICK_SPECIES, SPECIES } from "@/lib/species";
import { createReport } from "@/lib/store";

const Map = dynamic(() => import("@/components/Map"), { ssr: false, loading: () => <div className="h-[28vh] min-h-48 rounded-xl bg-zinc-200 dark:bg-zinc-800" /> });

const field = "w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-3 text-base dark:border-zinc-700";

type Spot = { lat: number; lng: number; acc: number | null; byHand: boolean };
type Locating = "finding" | "ok" | "error";

// Built for a passenger on a phone: the spot comes from GPS on open, one tap
// picks the animal, one tap saves. Everything else is optional and folded away.
export function ReportForm() {
  const router = useRouter();
  const { name, ensureSession } = useAuth();
  const [spot, setSpot] = useState<Spot | null>(null);
  const [locating, setLocating] = useState<Locating>("finding");
  const [locError, setLocError] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [stateByHand, setStateByHand] = useState(false);
  const [speciesId, setSpeciesId] = useState("");
  // Filled in from the map; they can still fix it.
  const [road, setRoad] = useState<{ name: string; byHand: boolean; looking: boolean }>({ name: "", byHand: false, looking: false });
  const [editingRoad, setEditingRoad] = useState(false);
  const [nameInput, setNameInput] = useState("");
  // The moment the form opened is when they passed it.
  const [observedAt] = useState(() => new Date());
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const watch = useRef<number | null>(null);

  const locate = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setLocating("error");
      setLocError("This browser can't share location. Tap the map to place the pin.");
      return;
    }
    setLocating("finding");
    setLocError("");
    if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
    // Keep the best fix for a few seconds: the first one is often rough.
    watch.current = navigator.geolocation.watchPosition(
      (p) => {
        setLocating("ok");
        setSpot((prev) => {
          if (prev?.byHand) return prev;
          if (prev && prev.acc != null && p.coords.accuracy >= prev.acc) return prev;
          return { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy), byHand: false };
        });
      },
      (e) => {
        setLocating("error");
        setLocError(
          e.code === e.PERMISSION_DENIED
            ? "Location is blocked for this site. Allow it in your browser settings, or tap the map to place the pin."
            : "Couldn't get a GPS fix. Tap the map to place the pin, or try again.",
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 },
    );
    window.setTimeout(() => {
      if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
      watch.current = null;
    }, 15000);
  }, []);

  useEffect(() => {
    // Asking for location straight away is the whole point of this page.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    locate();
    return () => {
      if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
    };
  }, [locate]);

  // Fill in the state from the pin unless they picked one themselves.
  useEffect(() => {
    if (!spot || stateByHand) return;
    let live = true;
    stateAt(spot.lat, spot.lng)
      .then((code) => live && code && setStateCode(code))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [spot, stateByHand]);

  // Name the road from the pin, once it has stopped moving for a moment.
  useEffect(() => {
    if (!spot || road.byHand) return;
    let live = true;
    const t = window.setTimeout(() => {
      setRoad((r) => ({ ...r, looking: true }));
      roadAt(spot.lat, spot.lng)
        .then((name) => live && setRoad((r) => (r.byHand ? r : { name: name ?? "", byHand: false, looking: false })))
        .catch(() => live && setRoad((r) => ({ ...r, looking: false })));
    }, 1200);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [spot, road.byHand]);

  const pickOnMap = useCallback((lat: number, lng: number) => {
    if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    setLocating("ok");
    setSpot({ lat, lng, acc: null, byHand: true });
  }, []);

  const species = findSpecies(speciesId);
  const st = getState(stateCode);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!spot) return setError("Tap the map where the animal is.");
    if (!st) return setError("Pick the state.");
    if (!species) return setError("Tap what kind of animal it is.");
    const when = observedAt;

    setPending(true);
    try {
      const who = name || nameInput;
      const userId = await ensureSession(who);
      const id = await createReport(
        {
          observedAt: when,
          lat: Number(spot.lat.toFixed(6)),
          lng: Number(spot.lng.toFixed(6)),
          accuracyM: spot.acc,
          stateCode: st.code,
          roadName: road.name.trim() || null,
          species: species.id,
          speciesCategory: species.category,
          sex: "unknown",
          ageClass: "unknown",
          condition: "unknown",
          eligibility: evaluate(st.code, species.category).eligibility,
          regsVersion: REGS_VERSION,
          reporterHandle: who.trim() || null,
          notes: null,
        },
        userId,
      );
      router.push(`/reports/${id}?new=1`);
    } catch (err) {
      setError((err as Error).message);
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5 pb-28">
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">What is it?</h2>
        <div className="grid grid-cols-3 gap-2">
          {QUICK_SPECIES.map((id) => {
            const s = findSpecies(id)!;
            const on = speciesId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSpeciesId(id)}
                aria-pressed={on}
                className={`min-h-14 rounded-xl border px-2 py-2 text-sm font-semibold leading-tight ${
                  on ? "border-orange-600 bg-orange-600 text-white" : "border-zinc-300 dark:border-zinc-700"
                }`}
              >
                {s.short ?? s.label}
              </button>
            );
          })}
        </div>
        <select
          className={`${field} ${species && !QUICK_SPECIES.includes(species.id) ? "border-orange-600 ring-2 ring-orange-600" : ""}`}
          value={species && !QUICK_SPECIES.includes(species.id) ? species.id : ""}
          onChange={(e) => setSpeciesId(e.target.value)}
          aria-label="Other animal"
        >
          <option value="">Something else…</option>
          {SPECIES.filter((s) => !QUICK_SPECIES.includes(s.id)).map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Where?</h2>
        <Map pick={spot} onPick={pickOnMap} className="h-[28vh] min-h-48" />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {locating === "finding" && !spot && <span className="animate-pulse">📍 Finding you…</span>}
          {spot && (
            <span>
              📍 {spot.byHand ? "Pin placed by hand" : `Your location${spot.acc != null ? ` (±${spot.acc} m)` : ""}`}
            </span>
          )}
          {(spot?.byHand || locating === "error") && (
            <button type="button" onClick={() => { setSpot(null); locate(); }} className="underline">
              Use my location
            </button>
          )}
        </div>
        {locError && <p className="text-sm text-red-600">{locError}</p>}
        {spot && (
          <div className="flex items-center gap-2 text-sm">
            <span className="shrink-0">🛣️</span>
            {editingRoad ? (
              <input
                autoFocus
                className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-2 py-2 text-base dark:border-zinc-700"
                value={road.name}
                maxLength={200}
                placeholder="Road or highway"
                onChange={(e) => setRoad({ name: e.target.value, byHand: true, looking: false })}
                onBlur={() => setEditingRoad(false)}
              />
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate">
                  {road.looking && !road.name ? "Finding the road…" : road.name || "Road not found"}
                </span>
                <button type="button" className="shrink-0 underline" onClick={() => setEditingRoad(true)}>
                  {road.name ? "Fix" : "Type it"}
                </button>
              </>
            )}
          </div>
        )}
        <p className="text-xs text-zinc-500">Already past it? Drag the pin or tap the map where it is.</p>
        <label className="flex items-center gap-2 text-sm">
          <span className="shrink-0 text-zinc-500">State</span>
          <select
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-2 py-2 dark:border-zinc-700"
            value={stateCode}
            onChange={(e) => {
              setStateCode(e.target.value);
              setStateByHand(true);
            }}
          >
            <option value="">{spot ? "Working it out…" : "Pick the state"}</option>
            {STATES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </section>



      <NameField value={nameInput} onChange={setNameInput} />

      {error && <p className="text-sm font-medium text-red-600">{error}</p>}

      <div className="pb-safe fixed inset-x-0 bottom-16 z-20 border-t border-zinc-200 bg-[var(--background)]/95 px-4 pt-2 backdrop-blur dark:border-zinc-800 sm:bottom-0">
        <button
          disabled={pending}
          className="mx-auto block w-full max-w-3xl rounded-xl bg-orange-600 px-4 py-4 text-lg font-bold text-white disabled:opacity-50"
        >
          {pending ? "Saving…" : species ? `Save: ${species.short ?? species.label}` : "Save report"}
        </button>
      </div>
    </form>
  );
}
