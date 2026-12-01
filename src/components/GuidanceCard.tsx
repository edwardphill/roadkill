import type { Guidance } from "@/lib/regs";
import { CallButtons, PhoneText } from "./CallButtons";

const TONE: Record<Guidance["eligibility"], string> = {
  allowed: "border-green-600 bg-green-50 text-green-950 dark:bg-green-950 dark:text-green-50",
  notify: "border-green-600 bg-green-50 text-green-950 dark:bg-green-950 dark:text-green-50",
  permit: "border-amber-500 bg-amber-50 text-amber-950 dark:bg-amber-950 dark:text-amber-50",
  unclear: "border-amber-500 bg-amber-50 text-amber-950 dark:bg-amber-950 dark:text-amber-50",
  prohibited: "border-red-600 bg-red-50 text-red-950 dark:bg-red-950 dark:text-red-50",
};

export function GuidanceCard({ guidance, compact = false }: { guidance: Guidance; compact?: boolean }) {
  const [first, ...rest] = guidance.details;
  return (
    <div className={`space-y-3 rounded-xl border-l-4 p-4 ${TONE[guidance.eligibility]}`}>
      <p className="text-lg font-semibold leading-snug">{guidance.headline}</p>
      {guidance.callFirst && guidance.contacts.length > 0 && (
        <p className="text-sm font-medium">Call before you load it up:</p>
      )}
      {guidance.contacts.length > 0 && <CallButtons contacts={guidance.contacts} emphasis={guidance.callFirst} />}
      {first && (
        <p className="text-sm">
          <PhoneText text={first} />
        </p>
      )}
      {rest.length > 0 &&
        (compact ? (
          <details className="text-sm">
            <summary className="cursor-pointer py-1 font-medium">More about the rules</summary>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {rest.map((d) => (
                <li key={d}>
                  <PhoneText text={d} />
                </li>
              ))}
            </ul>
          </details>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {rest.map((d) => (
              <li key={d}>
                <PhoneText text={d} />
              </li>
            ))}
          </ul>
        ))}
      <p className="text-xs opacity-70">
        {guidance.url && (
          <>
            <a className="underline" href={guidance.url} target="_blank" rel="noreferrer">
              Official rules
            </a>
            {" · "}
          </>
        )}
        Summary only, not legal advice. Rules change; confirm with the agency.
      </p>
    </div>
  );
}
