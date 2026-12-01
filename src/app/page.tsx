"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { downloadCsv } from "@/lib/csv";
import { fmtAgo, speciesLabel, STATUS_COLOR, STATUS_LABEL } from "@/lib/format";
import { commentCounts, getStats, listReports } from "@/lib/store";
import type { Report, Stats } from "@/lib/types";

const Map = dynamic(() => import("@/components/Map"), {
  ssr: false,
  loading: () => <div className="h-[45vh] rounded-xl bg-zinc-200 dark:bg-zinc-800" />,
});

type Filter = "available" | "all";

export default function Home() {
  const [data, setData] = useState<{ rows: Report[]; totals: Stats; replies: Record<string, number> } | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("available");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    Promise.all([listReports(500), getStats(), commentCounts().catch(() => ({}))])
      .then(([rows, totals, replies]) => setData({ rows, totals, replies }))
      .catch((e: Error) => setError(e.message));
  }, []);

  const rows = useMemo(
    () => (data?.rows ?? []).filter((r) => filter === "all" || r.status === "reported" || r.status === "claimed"),
    [data, filter],
  );
  const points = useMemo(
    () =>
      rows.map((r) => ({
        id: r.id,
        lat: r.lat,
        lng: r.lng,
        color: STATUS_COLOR[r.status],
        label: `${speciesLabel(r.species)} · ${STATUS_LABEL[r.status]}`,
        href: `/reports/${r.id}`,
      })),
    [rows],
  );

  async function exportAll() {
    setExporting(true);
    try {
      downloadCsv(await listReports());
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Reported roadkill</h1>
        <div className="flex rounded-full border border-zinc-300 p-0.5 text-sm dark:border-zinc-700">
          {(["available", "all"] as Filter[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={`rounded-full px-3 py-1.5 ${filter === f ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-black" : ""}`}
            >
              {f === "available" ? "Up for grabs" : "All"}
            </button>
          ))}
        </div>
      </div>

      <Map points={points} className="h-[45vh] min-h-64" />
      <Legend />

      {error && <p className="text-red-600">Couldn&apos;t load reports: {error}</p>}
      {!data && !error && <p className="text-zinc-500">Loading…</p>}

      {data && (
        <>
          {rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-center dark:border-zinc-700">
              <p className="mb-3 text-zinc-500">{filter === "available" ? "Nothing up for grabs right now." : "No reports yet."}</p>
              <Link href="/report" className="inline-block rounded-xl bg-orange-600 px-5 py-3 font-semibold text-white">
                Report one
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/reports/${r.id}`} className="flex items-center gap-3 px-3 py-3 active:bg-zinc-100 dark:active:bg-zinc-900">
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: STATUS_COLOR[r.status] }} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{speciesLabel(r.species)}</span>
                      <span className="block truncate text-sm text-zinc-500">
                        {r.stateCode}
                        {r.roadName ? ` · ${r.roadName}` : ""} · {fmtAgo(r.observedAt)}
                        {data.replies[r.id] ? ` · 💬 ${data.replies[r.id]}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-zinc-500">{STATUS_LABEL[r.status]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <p className="text-sm text-zinc-500">
            {data.totals.reports} reports in {data.totals.states} states, {data.totals.salvaged} picked up ·{" "}
            <button onClick={exportAll} disabled={exporting} className="underline disabled:opacity-50">
              {exporting ? "Preparing…" : "Download data (CSV)"}
            </button>
          </p>
        </>
      )}
    </div>
  );
}

function Legend() {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
      {(["reported", "claimed", "salvaged", "gone"] as const).map((s) => (
        <span key={s} className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />
          {STATUS_LABEL[s]}
        </span>
      ))}
    </p>
  );
}
