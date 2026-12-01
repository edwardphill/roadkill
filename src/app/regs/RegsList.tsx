"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { stateAt } from "@/lib/geo";
import { STATES } from "@/lib/regs";

const DOT: Record<string, string> = {
  open: "bg-green-600",
  notify: "bg-green-600",
  permit: "bg-amber-500",
  discretion: "bg-amber-500",
  prohibited: "bg-red-600",
};

export function RegsList() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [finding, setFinding] = useState("");
  const list = STATES.filter((s) => !q || s.name.toLowerCase().includes(q.toLowerCase()) || s.code === q.toUpperCase());

  function mine() {
    setFinding("Finding you…");
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const code = await stateAt(p.coords.latitude, p.coords.longitude);
        if (code) router.push(`/regs/${code}`);
        else setFinding("You don't seem to be in one of the 50 states.");
      },
      () => setFinding("Couldn't get your location."),
      { timeout: 15000 },
    );
  }

  return (
    <>
      <div className="flex gap-2">
        <input
          className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-transparent px-3 py-3 text-base dark:border-zinc-700"
          placeholder="Search states"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button onClick={mine} className="shrink-0 rounded-xl bg-zinc-900 px-4 font-semibold text-white dark:bg-zinc-100 dark:text-black">
          My state
        </button>
      </div>
      {finding && <p className="text-sm text-zinc-500">{finding}</p>}
      <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {list.map((s) => (
          <li key={s.code}>
            <Link href={`/regs/${s.code}`} className="flex items-center gap-3 px-3 py-3">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[s.status] ?? "bg-zinc-400"}`} />
              <span className="flex-1 font-medium">{s.name}</span>
              <span className="text-sm text-zinc-500">{s.statusLabel}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
