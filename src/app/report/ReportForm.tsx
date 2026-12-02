"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { NameField, useAuth } from "@/components/Auth";
import { stateAt } from "@/lib/geo";
import { offset, roadAt, searchPlaces, type Place } from "@/lib/road";
import { evaluate, getState, REGS_VERSION, STATES } from "@/lib/regs";
import { findSpecies, QUICK_SPECIES, SPECIES } from "@/lib/species";
import { createReport } from "@/lib/store";

const Map = dynamic(() => import("@/components/Map"), { ssr: false, loading: () => <div className="h-[28vh] min-h-48 rounded-xl bg-zinc-200 dark:bg-zinc-800" /> });

const field = "w-full rounded-xl border border-zinc-300 bg-transparent px-3 py-3 text-base dark:border-zinc-700";

// byHand: set by tapping the map, dragging, searching or "passed it", so GPS
// updates no longer move it. note says how it got there.
type Spot = { lat: number; lng: number; acc: number | null; byHand: boolean; note?: string };
type Fix = { lat: number; lng: number; acc: number; speed: number | null; heading: number | null };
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
  // Latest GPS fix, with speed and heading when the car is moving.
  const [fix, setFix] = useState<Fix | null>(null);
  const [q, setQ] = useState("");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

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
        const { latitude, longitude, accuracy, speed, heading } = p.coords;
        setFix({ lat: latitude, lng: longitude, acc: Math.round(accuracy), speed, heading });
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

  const placePin = useCallback((lat: number, lng: number, note: string) => {
    if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    setLocating("ok");
    setLocError("");
    setSpot({ lat, lng, acc: null, byHand: true, note });
  }, []);
  const pickOnMap = useCallback((lat: number, lng: number) => placePin(lat, lng, "Pin moved by hand."), [placePin]);

  // Moving at road speed with a heading: offer to put the pin back where the car was.
  const moving = fix && fix.speed != null && fix.speed > 4 && fix.heading != null && !Number.isNaN(fix.heading) ? fix : null;
  function passedAgo(seconds: number) {
    if (!moving) return;
    const p = offset(moving.lat, moving.lng, (moving.heading! + 180) % 360, moving.speed! * seconds);
    placePin(p.lat, p.lng, `About ${seconds < 60 ? `${seconds} seconds` : "a minute"} back the way you came.`);
  }

  function backToGps() {
    setSpot(null);
    setRoad({ name: "", byHand: false, looking: false });
    setPlaces(null);
    locate();
  }

  async function search() {
    if (q.trim().length < 3) return;
    setSearching(true);
    setSearchError("");
    try {
      const found = await searchPlaces(q.trim(), spot ?? fix);
      setPlaces(found);
      if (found.length === 0) setSearchError("Nothing found. Try a town name, or tap the map.");
    } catch (err) {
      setSearchError((err as Error).message);
    } finally {
      setSearching(false);
    }
  }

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
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Where?</h2>
          <span className="min-w-0 truncate text-sm">
            {spot ? (
              <>📍 {[road.name, getState(stateCode)?.name].filter(Boolean).join(" · ") || (road.looking ? "Finding the road…" : "Pin set")}</>
            ) : locating === "finding" ? (
              <span className="animate-pulse">📍 Finding you…</span>
            ) : (
              "Tap the map or search"
            )}
          </span>
        </div>

        {moving && (
          <div className="space-y-1">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">Already past it? Put the pin back:</p>
            <div className="grid grid-cols-4 gap-2">
              {[[0, "Here"], [15, "15 s ago"], [30, "30 s ago"], [60, "1 min ago"]].map(([sec, label]) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => (sec === 0 ? backToGps() : passedAgo(sec as number))}
                  className="rounded-xl border border-zinc-300 px-1 py-3 text-sm font-semibold dark:border-zinc-700"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="relative">
          <Map pick={spot} onPick={pickOnMap} className="h-[32vh] min-h-56" />
          <button
            type="button"
            onClick={backToGps}
            aria-label="Use my location"
            className="absolute right-2 bottom-8 z-[500] flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl text-zinc-900 shadow-md"
          >
            ◎
          </button>
        </div>
        <p className="text-xs text-zinc-500">
          {spot?.note ?? (spot ? `Your location${spot.acc != null ? ` (±${spot.acc} m)` : ""}.` : "")} Tap the map or drag the pin to move it.
        </p>
        {locError && <p className="text-sm text-red-600">{locError}</p>}

        <div className="flex gap-2" role="search">
          <input
            type="search"
            enterKeyHint="search"
            className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-transparent px-3 py-3 text-base dark:border-zinc-700"
            placeholder="Or type a town, road or exit"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              // Enter searches instead of saving the report.
              if (e.key === "Enter") {
                e.preventDefault();
                search();
              }
            }}
          />
          <button type="button" onClick={search} disabled={searching || q.trim().length < 3} className="shrink-0 rounded-xl bg-zinc-900 px-4 font-semibold text-white disabled:opacity-40 dark:bg-zinc-100 dark:text-black">
            {searching ? "…" : "Find"}
          </button>
        </div>
        {searchError && <p className="text-sm text-red-600">{searchError}</p>}
        {places && places.length > 0 && (
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {places.map((pl) => (
              <li key={`${pl.lat},${pl.lng}`}>
                <button
                  type="button"
                  className="w-full px-3 py-3 text-left text-sm"
                  onClick={() => {
                    placePin(pl.lat, pl.lng, `Near ${pl.label}.`);
                    setPlaces(null);
                  }}
                >
                  {pl.label}
                </button>
              </li>
            ))}
          </ul>
        )}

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
