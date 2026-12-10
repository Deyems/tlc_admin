# TLC 2026 — Admin dashboard

Private dashboard for the TLC team: analytics on registrations, a searchable list of everyone who registered, each person's full answers, and CSV export; plus **orientation attendance** records and the **outreach-day accreditation scanner**. This repository is **`tlc_admin`**. It reads and writes the **one SQLite (Turso) database** shared with two other repositories, each owning its own table:

- `registrations`, owned by the registration site, [`tlc_user`](https://github.com/Deyems/tlc_user);
- `participants`, owned by the orientation site, [`tlc_orientation`](https://github.com/Deyems/tlc_orientation).

What each app does, the user flows and a test checklist are in [PRODUCT.md](PRODUCT.md).

- Framework: Next.js 16 (App Router), React 19, Tailwind CSS 4 (light and dark themes follow the OS setting)
- Data: SQLite via Drizzle ORM and `@libsql/client`: `../tlc.db` locally, Turso in production
- QR scanning: the browser's `BarcodeDetector` where available (Chrome/Android), otherwise `jsqr` (iPhone Safari)
- Auth: signed session cookie (JWT, HS256, via `jose`)
- Runs on port **3001** in development

---

## What has been built

### Pages

| Route | What it shows |
|---|---|
| `/login` | Sign-in form (email + password). |
| `/` Overview | Six KPI tiles: registrations (with change vs the previous period, or count in the last 7 days), going on outreach, vehicles offered, counsellors, follow-up volunteers, financial pledges (each with % of registrants). **Registrations per day** line chart (West Africa Time, zero-filled days, hover crosshair and tooltip, "View as table"). **Pledged support** totals per currency, plus the number of centres and countries represented. **Top centres** (top 12) and **Countries** (top 10) bar lists. **Age bracket** (in age order), **Package**, **Gender**, **Born again**. Filters: period (7 days / 30 days / all time), centre, country. Export CSV for the current centre/country filter. |
| `/registrations` | Table of registrations, newest first, 25 per page: name, email and phone, centre and country, package, reference, registration time. **Search** across name, email, phone and reference. **Filters**: centre, country, package, gender, age bracket, involvement (outreach, vehicle, counsellor, follow-up, TKP info, pledge). Selects apply immediately. Each row opens the detail page. "Export filtered / all to CSV". |
| `/registrations/[id]` | Everything one person submitted, grouped as Personal, Centre & location, Involvement (✓/✗ list + pledge amount) and Additional information. Buttons: **Email** (`mailto:`), **Call** (`tel:`), **Delete**. Delete asks for confirmation, then frees the email to register again; it is logged as `[audit] <admin> deleted registration <id>`. |
| `/registrations/export` | Downloads a UTF-8 CSV (Excel-friendly BOM) of every column, honouring the same filters as the list. Cells starting with `= + - @` are prefixed with `'` so spreadsheet apps cannot run them as formulas. |
| `/orientation` | Everyone who marked attendance at orientation (the "expected on outreach day" list). Tiles: attended, accredited, not yet accredited, chose a unit. Bar lists: **preferred unit**, **attendance by day**, **accreditation by hour** (outreach-day check-in flow). Table with **search** (name, email, phone digits, pass code) and filters (unit, accreditation status, orientation day), 25 per page, "Export filtered / all to CSV". |
| `/orientation/[id]` | One attendee: contact details, unit, pass code, accreditation time and who did it. **Accredit now / Undo accreditation**, **Delete** (frees the email and voids the QR). Shows their **TLC 2026 registration** (reference, centre, package) if the same email registered, linking to it. |
| `/orientation/export` | CSV of attendees with the same filters (same formula-injection protection). |
| `/accredit` | **Outreach-day scanner.** Phone camera → QR → accredited in one step, with a green / amber / red result, a beep and vibration. The same pass held in view isn't counted twice; a repeat scan later shows "Already accredited at 08:42 by …". **Undo** on each success. **Enter pass code** (forgives case, missing dashes, O/0 and I/L/1) and **No QR? Search** by name, phone or email for people without their pass. Live "accredited so far" counter. Available to admins and scanner accounts. |

### Charts

The charts are written by hand (SVG and HTML, no chart library) to a fixed spec:
- One blue series colour (`#257de0` light / `#338ced` dark), validated for contrast and colour-vision deficiency in both themes.
- Bars 20px thick, square at the baseline and rounded 4px at the value end, with the value at the tip.
- 2px line with a 10% area wash, hairline gridlines and clean y-axis ticks.
- Hover or keyboard-focus tooltips on every bar and point, and a table view under the time series.

### Authentication & access control

- **Accounts** come from two environment variables of comma-separated `email:secret` entries, where the secret is an **scrypt hash** (`scrypt:<salt>:<hash>`) from `npm run hash-password`:
  - `ADMIN_USERS` — full access.
  - `SCANNER_USERS` — outreach-day volunteers. Their session has the `scanner` role and can **only** open `/accredit` (the proxy redirects everything else there; `requireAdmin()` on every other page, action and export enforces it again). The scanner screen shows name, unit and pass code only.

  Plain-text passwords are accepted only for local development; **on Vercel they are rejected**. Every account is checked with constant-time comparisons, so response time doesn't reveal which emails exist.
- **Brute-force protection on sign-in**:
  - Vercel BotID on the login server action.
  - Rate limits of 10 attempts per 15 minutes per network **and** per account, using the `rate_limits` table shared with the other two apps.
  - A 400ms delay on each failure.
  - Inputs capped at 200 characters.
- **Open-redirect safe**: the `next` parameter after sign-in only accepts same-site paths (`//host` and `/\host` are rejected).
- Sign-ins, deletions, accreditations and undos are logged as `[audit] …` lines (Vercel → project → Logs); each accreditation also stores who did it.
- **Session**: an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production) holding a JWT signed with `SESSION_SECRET`, valid for 8 hours. Sign out deletes it.
- **Two layers of checks**:
  1. `src/proxy.ts` (Next 16's name for middleware) redirects anyone without a valid session to `/login?next=…`, and signed-in users away from `/login`.
  2. Every page, server action and the CSV routes call `requireAdmin()` / `getAdmin()` (or `requireStaff()` for the scanner) themselves; the proxy is only an optimistic first gate.
- Server actions get Next.js's built-in Origin/Host check against cross-site requests.
- Every page is rendered per request (nothing is cached at the CDN).
- **Headers** (`next.config.ts`): HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (camera allowed for this site only, for the scanner), a CSP blocking framing, `<base>` and plugins, and `X-Robots-Tag: noindex, nofollow` (plus the `robots` meta tag).

Orientation & accreditation tested in Chrome with a fake camera feed showing a real pass QR: scanning accredits through both decoders (`BarcodeDetector` and the `jsqr` fallback); holding the QR in view doesn't double-count; manual codes typed as `tlco4wtpqnh` resolve; repeats show "Already accredited" with time and admin; unknown codes show "Pass not found"; search, undo and the counter work. A scanner account lands on `/accredit`, has only that link, and is redirected there from `/`, `/registrations`, `/orientation` and the CSV routes.

Tested over HTTP: hashed-password sign-in; 12 wrong attempts from one network → the 11th and 12th are refused, and even the correct password is refused until the window passes; `next=/\evil.com` and `next=//evil.com` → `/`; all headers present. Earlier tests: signed-out requests to `/` and `/registrations/export` → redirect to login; wrong password → error shown, no cookie; correct password → 303 to `/` with cookie; dashboard, search, detail and CSV all return the expected data. The filtered dashboard count was checked against a direct SQL query.

After the move to the shared SQLite database, rechecked against direct SQL:
- overall and per-centre tiles (registrations, outreach, vehicles, counsellors, follow-up, pledges) all match;
- pledge totals per currency match;
- search combined with a filter matches, and a literal `50%` is escaped and matches nothing;
- the per-centre CSV row count matches;
- an orientation attendee whose email also registered shows that registration.

---

## Project structure

```
src/
  proxy.ts                         optimistic auth redirect
  instrumentation-client.ts        Vercel BotID client setup (protects POST /login)
  app/
    layout.tsx, globals.css        fonts, light/dark tokens, .field / .card utilities
    login/                         page, client form (useActionState), login/logout actions
    (dashboard)/
      layout.tsx                   sidebar; links depend on the role (inside <Suspense>)
      nav-links.tsx                active-link highlighting
      loading.tsx                  dashboard skeleton
      page.tsx                     Overview
      registrations/
        page.tsx, loading.tsx      list + filters + pagination
        [id]/page.tsx              detail
        [id]/delete-button.tsx, [id]/actions.ts
        export/route.ts            CSV download
      orientation/
        page.tsx, loading.tsx      orientation stats + attendee list/filters
        [id]/page.tsx              attendee detail + matching registration
        [id]/participant-actions.tsx, [id]/actions.ts   accredit / undo / delete
        export/route.ts            CSV download
      accredit/
        page.tsx                   outreach-day scanner (admins and scanners)
        scanner.tsx                camera + QR decoding, result panel, manual code, search
        actions.ts                 accredit by code / id, undo, search (requireStaff)
  components/
    charts.tsx                     Card, StatTile, BarList, SplitList
    time-series.tsx                daily line chart (client component)
    filter-form.tsx                GET filter form (next/form) that submits on select change
  db/
    schema.ts                      COPY of tlc_user's src/db/schema.ts
    index.ts                       libSQL client + Drizzle for the shared database (both schemas)
    orientation-schema.ts          COPY of tlc_orientation's src/db/schema.ts
scripts/hash-password.mjs          prints an scrypt hash for ADMIN_USERS
next.config.ts                     security headers
vercel.json                        pins functions to London (lhr1)
  lib/
    session.ts                     sign/verify session JWT; roles (admin / scanner)
    auth.ts                        requireAdmin, requireStaff, scrypt credential check, cookie handling
    protection.ts                  client IP, rate limiter, BotID check (identical in all three repos)
    queries.ts                     dashboard aggregates, list/search/export, delete
    orientation-queries.ts         orientation stats, list/search/export, atomic accreditation
```

---

## Running locally

```bash
cp .env.example .env.local     # TURSO_DATABASE_URL=file:../tlc.db, ADMIN_USERS, SESSION_SECRET
npm install
npm run dev                    # http://localhost:3001
```

The tables must already exist: run `npm run db:push` in `registration/` (creates `registrations`) and in `orientation/` (creates `participants`). Both write to the same `../tlc.db` file the admin reads.

To try the scanner on a phone during development, the camera needs HTTPS: deploy a preview, or run `npx next dev -p 3001 --experimental-https` and open the Network URL.

### Environment variables

| Name | Required | Purpose |
|---|---|---|
| `TURSO_DATABASE_URL` | yes | The shared database: `file:../tlc.db` locally, the Turso `libsql://…` URL in production (same as the other two projects). |
| `TURSO_AUTH_TOKEN` | with Turso | Turso token. |
| `ADMIN_USERS` | yes | `email:scrypt:<salt>:<hash>` entries, comma-separated. Create each hash with `npm run hash-password` (prompts for the password and doesn't echo it). |
| `SESSION_SECRET` | yes | ≥ 32 random characters (`openssl rand -base64 48`). Changing it signs everyone out. |
| `SCANNER_USERS` | no | Outreach-day volunteer accounts, same `email:scrypt:…` format; they can only use `/accredit`. |

### Schema

`src/db/schema.ts` and `src/db/orientation-schema.ts` are copies. The registration repo (`tlc_user`) and the orientation repo (`tlc_orientation`) own their schemas and migrations: change them there first, apply them to the database from there, then copy the file here. The steps are in [DEPLOYMENT.md](DEPLOYMENT.md#schema-changes-the-one-thing-separate-repos-make-manual).

## Deploying

See [DEPLOYMENT.md](DEPLOYMENT.md). In short: import this repo (`tlc_admin`) as its own Vercel project, give it the same Turso `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` as the other two projects, hashed `ADMIN_USERS` (and `SCANNER_USERS` for outreach day) and a fresh `SESSION_SECRET`, and put it on a domain you don't advertise.

## Notes for Next.js 16.5

**Tailwind is wired in through `next.config.ts`.** The `turbopack.rules` entry that runs `*.css` through `@tailwindcss/turbopack` must stay; there is no `postcss.config`. Without it the build still succeeds but warns `Unknown at rule: @theme` / `@utility`, and the site ships unstyled.


Request-time data (cookies, `searchParams`, `usePathname()`) must be read inside `<Suspense>`. Here the `loading.tsx` files provide that boundary for pages, and the nav links are wrapped explicitly.
