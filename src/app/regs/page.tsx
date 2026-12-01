import { RegsList } from "./RegsList";
import { REGS_VERSION } from "@/lib/regs";

export default function RegsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Salvage rules by state</h1>
        <p className="text-sm text-zinc-500">
          Researched {REGS_VERSION}. A summary, not legal advice. Always confirm with the state agency.
        </p>
      </div>
      <RegsList />
    </div>
  );
}
