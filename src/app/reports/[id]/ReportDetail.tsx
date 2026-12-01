"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/Auth";
import { GuidanceCard } from "@/components/GuidanceCard";
import { fmtAgo, fmtDate, speciesLabel, STATUS_COLOR, STATUS_LABEL } from "@/lib/format";
import { evaluate } from "@/lib/regs";
import type { SpeciesCategory } from "@/lib/species";
import { isDemo } from "@/lib/supabase";
import { getReport, markStatus } from "@/lib/store";
import type { Claim, Report } from "@/lib/types";
import { ClaimForm } from "./ClaimForm";
import { Thread } from "./Thread";

const Map = dynamic(() => import("@/components/Map"), {
  ssr: false,
  loading: () => <div className="h-48 rounded-xl bg-zinc-200 dark:bg-zinc-800" />,
});

const NOT_SURE = "Not sure";
const show = (v: string) => (v === "unknown" ? NOT_SURE : v[0].toUpperCase() + v.slice(1));

// Report data loads in the browser from Supabase (or localStorage in demo mode).
export function ReportDetail({ id, justSaved }: { id: string; justSaved: boolean }) {
  const validId = /^[0-9a-f-]{36}$/i.test(id);
  const { user } = useAuth();
  const [data, setData] = useState<{ report: Report; claim: Claim | null } | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    if (!validId) return;
    getReport(id)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [id, validId]);
  useEffect(load, [load]);

  const pin = useMemo(() => (data ? { lat: data.report.lat, lng: data.report.lng } : null), [data]);

  async function setStatus(status: "salvaged" | "gone") {
    if (status === "gone" && !confirm("Mark this animal as gone from the road?")) return;
    try {
      await markStatus(id, status);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function share(title: string) {
    const url = window.location.href.split("?")[0];
    if (navigator.share) {
      navigator.share({ title, url }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    }
  }

  if (!validId) return <p>Report not found.</p>;
  if (error && !data) return <p className="text-red-600">{error}</p>;
  if (data === undefined) return <p className="text-zinc-500">Loading…</p>;
  if (data === null) return <p>Report not found. It may have been saved on another phone while the site was in test mode.</p>;

  const { report, claim } = data;
  const guidance = evaluate(report.stateCode, report.speciesCategory as SpeciesCategory);
  // Demo mode has no accounts (claimantId is null), so anyone on the device may mark pickup.
  const isClaimant = !!claim && (claim.claimantId === null || claim.claimantId === user?.id);
  const title = speciesLabel(report.species);
  const open = report.status === "reported" || report.status === "claimed";

  return (
    <div className="space-y-5">
      {justSaved && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-green-600 px-4 py-3 text-white">
          <span className="font-semibold">✓ Saved. Thanks!</span>
          <Link href="/report" className="rounded-lg bg-white/20 px-3 py-2 text-sm font-semibold">
            Report another
          </Link>
        </div>
      )}

      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold">{title}</h1>
          <span className="rounded-full px-2 py-0.5 text-xs font-semibold text-white" style={{ background: STATUS_COLOR[report.status] }}>
            {STATUS_LABEL[report.status]}
          </span>
        </div>
        <p className="text-sm text-zinc-500">
          {report.stateCode}
          {report.roadName ? ` · ${report.roadName}` : ""} · seen {fmtAgo(report.observedAt)} ({fmtDate(report.observedAt)})
        </p>
      </div>

      <Map pick={pin} className="h-48" />
      <div className="grid grid-cols-2 gap-2">
        <a
          className="rounded-xl bg-zinc-900 px-4 py-3 text-center font-semibold text-white dark:bg-zinc-100 dark:text-black"
          href={`https://www.google.com/maps/dir/?api=1&destination=${report.lat},${report.lng}`}
          target="_blank"
          rel="noreferrer"
        >
          Directions
        </a>
        <button onClick={() => share(title)} className="rounded-xl border border-zinc-300 px-4 py-3 font-semibold dark:border-zinc-700">
          {copied ? "Link copied" : "Share"}
        </button>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-zinc-500">Condition</dt>
        <dd>{show(report.condition)}</dd>
        <dt className="text-zinc-500">Sex / age</dt>
        <dd>
          {show(report.sex)} / {report.ageClass === "juvenile" ? "Young" : show(report.ageClass)}
        </dd>
        <dt className="text-zinc-500">Spot</dt>
        <dd>
          {report.lat.toFixed(5)}, {report.lng.toFixed(5)}
          {report.accuracyM != null ? ` (±${report.accuracyM} m)` : ""}
        </dd>
      </dl>

      <GuidanceCard guidance={guidance} compact />

      {report.status === "reported" && guidance.eligibility !== "prohibited" && (
        <ClaimForm reportId={report.id} needsPermit={guidance.eligibility === "permit"} onClaimed={load} />
      )}
      {claim && (
        <p className="text-sm">
          Claimed by <b>{claim.claimantHandle}</b> {fmtAgo(claim.claimedAt)}
          {claim.salvagedAt ? `, picked up ${fmtAgo(claim.salvagedAt)}` : ""}.
        </p>
      )}
      {open && (user || isDemo) && (
        <div className="flex flex-wrap gap-2 text-sm">
          {report.status === "claimed" && isClaimant && (
            <button onClick={() => setStatus("salvaged")} className="rounded-xl bg-green-600 px-4 py-3 font-semibold text-white">
              I picked it up
            </button>
          )}
          <button onClick={() => setStatus("gone")} className="rounded-xl border border-zinc-300 px-4 py-3 dark:border-zinc-700">
            It&apos;s gone
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      <Thread report={report} />
    </div>
  );
}
