# Roadkill

Log roadkill, check whether you can legally salvage it in your state, and claim the pickup. Every report builds a species-level, geotagged dataset of wildlife-vehicle collisions.

See [docs/MVP-plan.md](docs/MVP-plan.md) for the product plan.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

With no Supabase settings the app runs in **demo mode** ("Test mode" on the site): reports are saved in that browser only.

## Names, not passwords

Like the Anglers Club, there is no sign-in wall. The first time someone reports, claims or replies they type a name, which is saved on the phone. Behind it the app opens a Supabase **anonymous** session, so row-level security still knows who wrote what. Google sign-in is optional and only carries the name to other devices. Copy `.env.example` to `.env.local` and fill it in to use the shared database and Google sign-in.

## Hosting

Hosted on Vercel, which builds and deploys every push to `main` (and a preview for every PR). The browser talks straight to Supabase, which holds the data and does Google sign-in.

One-time setup:

1. **Supabase**: create a project, open SQL Editor, paste and run [`supabase/schema.sql`](supabase/schema.sql), then [`supabase/002-comments.sql`](supabase/002-comments.sql) (comments, flags and rate limits; run just this one if you already ran schema.sql). Then Authentication > Sign In / Providers: turn on **Allow anonymous sign-ins** (this is what lets people post with just a name).
2. **Google sign-in**: in Google Cloud Console create an OAuth client (Web application) with authorized redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`. In Supabase, Authentication > Sign In / Providers > Google: turn it on and paste the client ID and secret.
3. **Vercel**: Add New > Project, import `edwardphill/roadkill` (framework Next.js is detected). Under Environment Variables add `NEXT_PUBLIC_SUPABASE_URL` (Project URL) and `NEXT_PUBLIC_SUPABASE_KEY` (the publishable or anon key; it's public by design, row-level security protects the data). Deploy.
4. **Redirects**: Supabase Authentication > URL Configuration: Site URL `https://<your-app>.vercel.app/`, and add `https://<your-app>.vercel.app/**`, `https://*-<your-vercel-team>.vercel.app/**` (previews) and `http://localhost:3000/**` to Redirect URLs.

Without the two env vars the app builds in demo mode.

## What's here

| Path | What |
|---|---|
| `src/app/page.tsx` | Map and list of reports |
| `src/app/report` | Phone-first report screen: tap the animal, GPS pin (drag to fix), save. State and road are filled in from the pin |
| `src/app/reports/[id]` | Report detail, directions, share, call buttons, claim, mark picked up or gone, and a forum-style reply thread |
| `src/app/regs` | Salvage rules and who to call for all 50 states |
| `src/app/account` | Change your saved name; optional Google |
| `src/components/Map.tsx` | Leaflet + OpenStreetMap tiles |
| `src/lib/road.ts` | Road name at the pin from OpenStreetMap Nominatim (reverse lookup, once the pin settles) |
| `src/lib/geo.ts` | Point-in-state lookup from US Census outlines (us-atlas), no web service |
| `src/data/contacts.json` | Wildlife officer / agency phone numbers per state, each with the official page it was read on |
| `src/lib/store.ts` | All reads and writes: Supabase, or localStorage in demo mode |
| `src/lib/csv.ts` | CSV export of observations (no personal fields) |
| `src/components/Auth.tsx` | Saved name + anonymous session, optional Google |
| `src/lib/regs.ts` | Rules engine: state + species category to a verdict |
| `src/data/regs.json` | Normalized state rules the app reads |
| `supabase/schema.sql` | Tables, row-level security, and the claim/status functions |
| `research/` | Raw research per state, the spreadsheet, and the script that builds both from it |

## Updating the rules

Edit the per-state JSON in `research/` (or the hand-coded `N` table in `research/build_regs.py` for the yes/no/unclear calls), then:

```bash
python3 research/build_regs.py research research/roadkill-salvage-regs.xlsx src/data/regs.json
```

Bump `VERSION` in the script so new reports record which rules they were checked against.

Phone numbers live in `src/data/contacts.json`, apart from the rules, so a rules rebuild never drops them. Only add a number you read on the agency's own site, and put that page in `source`.

The rules are a researched summary, not legal advice. Low-confidence states are listed in the spreadsheet's Read me tab.
