// Phone numbers as the agencies print them ("1-833-PGC-HUNT", "(302) 739-4580")
// turned into tel: links a phone can dial.

const LETTERS: Record<string, string> = {};
["ABC", "DEF", "GHI", "JKL", "MNO", "PQRS", "TUV", "WXYZ"].forEach((group, i) => {
  for (const ch of group) LETTERS[ch] = String(i + 2);
});

export function telHref(phone: string) {
  const digits = phone
    .toUpperCase()
    .replace(/[A-Z]/g, (c) => LETTERS[c] ?? "")
    .replace(/\D/g, "");
  if (digits.length <= 4) return `tel:${digits}`; // short codes like 911
  return `tel:+${digits.length === 10 ? "1" + digits : digits}`;
}

// Finds US phone numbers inside free text so they can be made tappable.
export const PHONE_RE = /(?:1[-. ])?(?:\(\d{3}\)\s?|\d{3}[-. ])(?:\d{3}|[A-Z]{3})[-. ](?:\d{4}|[A-Z]{4})|\b(?:1-)?8\d\d-[A-Z]{2}-[A-Z]{5}\b/g;
