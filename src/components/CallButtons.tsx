import { Fragment } from "react";
import type { Contact } from "@/lib/regs";
import { PHONE_RE, telHref } from "@/lib/phone";

// Big tap-to-call buttons for the agency numbers. Sized for a thumb in a moving car.
export function CallButtons({ contacts, emphasis = true }: { contacts: Contact[]; emphasis?: boolean }) {
  if (contacts.length === 0) return null;
  const sources = [...new Set(contacts.map((c) => c.source))];
  return (
    <div className="space-y-2">
      {contacts.map((c) => (
        <a
          key={c.phone}
          href={telHref(c.phone)}
          className={`flex items-center gap-3 rounded-xl px-4 py-3 ${
            emphasis ? "bg-emerald-800 text-white" : "border border-zinc-300 dark:border-zinc-700"
          }`}
        >
          <span aria-hidden className="text-xl">
            📞
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Call {c.phone}</span>
            <span className={`block truncate text-xs ${emphasis ? "text-emerald-100" : "text-zinc-500"}`}>
              {c.label}
              {c.when ? ` · ${c.when}` : ""}
            </span>
          </span>
        </a>
      ))}
      <p className="text-xs text-zinc-500">
        {sources.length === 1 ? "Number from the agency's own site" : "Numbers from the agency's own site"}:{" "}
        {sources.map((src, i) => (
          <Fragment key={src}>
            {i > 0 && ", "}
            <a className="underline" href={src} target="_blank" rel="noreferrer">
              {sources.length === 1 ? "source" : `source ${i + 1}`}
            </a>
          </Fragment>
        ))}
        . In an emergency, or if the animal is blocking the road, call 911.
      </p>
    </div>
  );
}

// Plain text with any phone numbers in it turned into tel: links.
export function PhoneText({ text }: { text: string }) {
  const parts: (string | { phone: string })[] = [];
  let last = 0;
  for (const m of text.matchAll(PHONE_RE)) {
    parts.push(text.slice(last, m.index), { phone: m[0] });
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return (
    <>
      {parts.map((p, i) =>
        typeof p === "string" ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <a key={i} href={telHref(p.phone)} className="font-semibold underline">
            {p.phone}
          </a>
        ),
      )}
    </>
  );
}
