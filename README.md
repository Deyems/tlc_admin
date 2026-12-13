# TLC 2026 — Admin dashboard

Private dashboard for the TLC team: analytics on registrations, a searchable list of everyone who registered, each person's full answers, and CSV export; plus **orientation attendance** records and the **outreach-day accreditation scanner**. This repository is **`tlc_admin`**. It reads and writes the **one SQLite (Turso) database** shared with two other repositories, each owning its own table:

- `registrations`, owned by the registration site, [`tlc_user`](https://github.com/Deyems/tlc_user);
- `participants`, owned by the orientation site, [`tlc_orientation`](https://github.com/Deyems/tlc_orientation).

This repo owns two tables of its own: `admin_users` (accounts added on the Team page) and `admin_sessions` (one row per signed-in browser).

What each app does, the user flows and a test checklist are in [PRODUCT.md](PRODUCT.md). Privacy, consent, people's data requests and retention (Nigeria Data Protection Act 2023) are in [DATA-PROTECTION.md](DATA-PROTECTION.md).

- Framework: Next.js 16 (App Router), React 19, Tailwind CSS 4 (light and dark themes follow the OS setting)
- Data: SQLite via Drizzle ORM and `@libsql/client`: `../tlc.db` locally, Turso in production
- QR scanning: the browser's `BarcodeDetector` where available (Chrome/Android), otherwise `jsqr` (iPhone Safari)
- Auth: signed session cookie (JWT, HS256, via `jose`) pointing at a session row in the database; scrypt password hashes
- Runs on port **3001** in development

---

## What has been built

### Pages

| Route | What it shows |
|---|---|
| `/login` | Sign-in form (email + password, with an eye button to show what you typed). After a session ends elsewhere it says "Your session ended". |
| `/account` | **Your account** (admins). Every browser you're signed in on (up to 7), when each signed in and when it ends, with **Sign out** per browser and **Sign out all other browsers**. Team accounts can **change their password** here (this signs out their other browsers); owners are told their password lives in `ADMIN_USERS`. |
| `/team` | **Team** (owners only). **Add an account**: name, email, role (Admin or Scanner) and a password (type one or press **Generate**); the sign-in details are shown once with **Copy details**, to pass on privately. A table of every account: owner / admin / scanner, who added it, last sign-in, signed-in browsers (n / 7). **Reset password** (signs them out everywhere and shows the new details once), **Sign out everywhere**, **Remove** (signs them out at once). Accounts set in Vercel are listed read-only. |
| `/` Overview | Six KPI tiles: registrations (with change vs the previous period, or count in the last 7 days), going on outreach, vehicles offered, counsellors, follow-up volunteers, financial pledges (each with % of registrants). **Registrations per day** line chart (West Africa Time, zero-filled days, hover crosshair and tooltip, "View as table"). **Pledged support** totals per currency, plus the number of centres and countries represented. **Top centres** (top 12) and **Countries** (top 10) bar lists. **Age bracket** (in age order), **Package**, **Gender**, **Born again**. Filters: period (7 days / 30 days / all time), centre, country. Export CSV for the current centre/country filter. |
| `/registrations` | Table of registrations, newest first, 25 per page: name, email and phone, centre and country, package, reference, registration time. **Search** across name, email, phone and reference. **Filters**: centre, country, package, gender, age bracket, involvement (outreach, vehicle, counsellor, follow-up, TKP updates, pledge). Selects apply immediately. Each row opens the detail page. "Export filtered / all to CSV". |
| `/registrations/[id]` | Everything one person submitted, grouped as Personal, Centre & location, Involvement (✓/✗ list + pledge amount), **Consent & privacy** (when they agreed and to which notice version, TKP-updates opt-in, under-18 + guardian, link to their privacy request) and Additional information. Buttons: **Email** (`mailto:`), **Call** (`tel:`), **Delete**. Delete asks for confirmation, then frees the email to register again; it is logged as `[audit] <admin> deleted registration <id>`. |
| `/registrations/export` | Downloads a UTF-8 CSV (Excel-friendly BOM) of every column (including consent time, notice version, under 18 and the guardian), honouring the same filters as the list. Each export is logged as `[audit] <admin> exported N registration(s)`. Cells starting with `= + - @` are prefixed with `'` so spreadsheet apps cannot run them as formulas. |
| `/orientation` | Everyone who filled in the orientation form. Tiles: **awaiting confirmation**, **confirmed at orientation** (have a QR pass: the "expected on outreach day" number), accredited (% of confirmed), chose a unit. Bar lists: preferred unit (confirmed), forms submitted by day, accreditation by hour. Table with a **status** column, **search** (name, email, phone digits, pass code) and filters (unit, status: awaiting / confirmed / accredited, day), 25 per page, "Export filtered / all to CSV". Buttons: **Confirm attendance** (with the number waiting) and Open scanner. |
| `/orientation/confirm` | **Confirm attendance** (admins only): the queue used at the orientation venue. Everyone waiting, newest first, re-read every 5 seconds; search by name, email or phone; **Confirm** marks the person as physically present (`confirmed_at`, `confirmed_by`), which makes their QR pass appear on their phone. **Recently confirmed** lists the last 8 with **Undo** (not possible once accredited). |
| `/orientation/[id]` | One attendee: contact details, unit, pass code (once confirmed), **Status** (awaiting confirmation, or confirmed with time and admin; then accreditation time and who did it). **Confirm attendance** while waiting; **Accredit now** / **Undo confirmation** once confirmed; **Undo accreditation**; **Delete** (frees the email and voids the QR). Shows their **TLC 2026 registration** (reference, centre, package) if the same email registered, linking to it. |
| `/orientation/export` | CSV of attendees with the same filters (same formula-injection protection), including *Confirmed at* / *Confirmed by* and *Agreed to privacy notice*; logged as an `[audit]` line with the row count. The pass code is left blank for anyone not yet confirmed. |
| `/accredit` | **Outreach-day scanner.** Phone camera → QR → accredited in one step, with a green / amber / red result, a beep and vibration. The same pass held in view isn't counted twice; a repeat scan later shows "Already accredited at 08:42 by …". **Undo** on each success. Passes never confirmed at orientation are refused with a red **"Not confirmed at orientation"**, and show as *Not confirmed* (no Accredit button) in search. **Enter pass code** (forgives case, missing dashes, O/0 and I/L/1) and **No QR? Search** by name, phone or email for people without their pass. Live "accredited so far" counter. Available to admins and scanner accounts. |
| `/privacy` | **Privacy** (admins). **Requests:** find everything held for an email (registration and attendance, consent and under-18 status); **Download (JSON)** for access and portability (`/privacy/export`, without the pass-link secret); **Delete all their data** for erasure or withdrawn consent. **Retention:** the deletion date (`DATA_RETENTION_UNTIL`), days left, counts, records with no consent record, under-18s with no guardian agreement. **After the date (owners only):** typing `DELETE TLC 2026 DATA` deletes every registration and attendee; the Overview shows owners a reminder. Each action is an `[audit]` line that names no data subject. |

### Charts

The charts are written by hand (SVG and HTML, no chart library) to a fixed spec:
- One blue series colour (`#257de0` light / `#338ced` dark), validated for contrast and colour-vision deficiency in both themes.
- Bars 20px thick, square at the baseline and rounded 4px at the value end, with the value at the tip.
- 2px line with a 10% area wash, hairline gridlines and clean y-axis ticks.
- Hover or keyboard-focus tooltips on every bar and point, and a table view under the time series.

### Authentication & access control

- **Three kinds of account** (`src/lib/accounts.ts`):
  - **Owners**: `ADMIN_USERS` in the environment, comma-separated `email:scrypt:<salt>:<hash>` entries from `npm run hash-password`. Full access, and the only accounts that can open **Team**. They can't be removed from inside the app, so the organisation can't lock itself out.
  - **Team accounts**: added by an owner on the Team page and stored in `admin_users` (password as an scrypt hash). Role **admin** (everything except Team) or **scanner**. No redeploy to add or remove one; there's no fixed limit (20+ is fine).
  - **`SCANNER_USERS`** (optional): scanner accounts set in the environment instead.

  Scanners can **only** open `/accredit` (the proxy redirects everything else there; `requireAdmin()` on every other page, action and export enforces it again). The scanner screen shows name, unit and pass code only. If an email is in both the environment and the table, the environment wins.

  Plain-text passwords in the environment are accepted only for local development; **on Vercel they are rejected**. Sign-in looks up the one account for the email and runs exactly one scrypt check, against a dummy hash if the email doesn't exist, so neither the answer nor the response time reveals which emails have accounts.
- **Brute-force protection on sign-in**:
  - Vercel BotID on the login server action.
  - Rate limits of 10 attempts per 15 minutes per network **and** per account, using the `rate_limits` table shared with the other two apps.
  - A 400ms delay on each failure.
  - Inputs capped at 200 characters.
- **Open-redirect safe**: the `next` parameter after sign-in only accepts same-site paths (`//host` and `/\host` are rejected).
- Sign-ins, deletions, accreditations, undos and every Team / Account change (added, removed, password reset or changed, signed out) are logged as `[audit] …` lines (Vercel → project → Logs); each accreditation also stores who did it.
- **Sessions** (`src/lib/session.ts`, `src/lib/auth.ts`): an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production) holding a JWT signed with `SESSION_SECRET` that carries a random session id. Each sign-in adds a row to `admin_sessions`:
  - **4 hours** from sign-in (`SESSION_TTL_SECONDS`), then sign in again.
  - **At most 7 browsers per account** (`MAX_SESSIONS`): signing in on an 8th removes the oldest.
  - The row is checked on every page, action and export (one query per request), so signing out, **Sign out everywhere**, password resets and removed accounts take effect on the next click. An ended session goes to `/session-ended`, which clears the cookie and shows the sign-in page.
- **Two layers of checks**:
  1. `src/proxy.ts` (Next 16's name for middleware) redirects anyone without a valid session to `/login?next=…`, and signed-in users away from `/login`.
  2. Every page, server action and the CSV routes call `requireAdmin()` / `getAdmin()` (or `requireStaff()` for the scanner) themselves; the proxy is only an optimistic first gate.
- Server actions get Next.js's built-in Origin/Host check against cross-site requests.
- Every page is rendered per request (nothing is cached at the CDN).
- **Headers** (`next.config.ts`): HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (camera allowed for this site only, for the scanner), a CSP blocking framing, `<base>` and plugins, and `X-Robots-Tag: noindex, nofollow` (plus the `robots` meta tag).

Privacy tested in Chrome against copies of all three apps on a migrated copy of the database (36 + 5 checks):
- **Public sites:** `/privacy` on both sites shows the contact, deletion date, version and NDPC link, with footer links.
- **Registration:**
  - *16 – 21* asks "under 18?", and the guardian name and phone are then required;
  - submitting without the boxes shows both errors, and the guardian box is still required after the person's own;
  - the database row has `is_minor`, the guardian, both consent times and the notice version;
  - adults get one box and no guardian data.
- **Orientation:** the form is refused without consent; consent is stored; a pre-notice attendee who resubmits gets consent recorded.
- **Admin:**
  - the nav has Privacy; a search in capitals finds the person with consent and guardian status;
  - the JSON export has no `token` and is refused when signed out;
  - the detail pages and both CSVs carry the consent columns;
  - "Delete all their data" removes the rows.
- **Retention:** with `DATA_RETENTION_UNTIL=2020-01-01`, owners see the banner, a wrong phrase deletes nothing, and the right phrase deletes all 435 rows.
- **Logs:** a forced unique-constraint error is logged without the email.

Orientation & accreditation tested in Chrome with a fake camera feed showing a real pass QR: scanning accredits through both decoders (`BarcodeDetector` and the `jsqr` fallback); holding the QR in view doesn't double-count; manual codes typed as `tlco4wtpqnh` resolve; repeats show "Already accredited" with time and admin; unknown codes show "Pass not found"; search, undo and the counter work. A scanner account lands on `/accredit`, has only that link, and is redirected there from `/`, `/registrations`, `/orientation` and the CSV routes.

Orientation confirmation tested in Chrome against copies of both apps on the local database (23 checks): the participant's waiting screen has no QR and the pass code isn't in its HTML; the scanner refuses the unconfirmed pass and search flags it; the queue lists and searches the person, **Confirm** records the admin, and the phone shows the QR 1.5–4.5 s later without reloading; the pass then accredits, and Undo confirmation is no longer offered; a pass issued before this change still accredits; Undo confirmation brings back the waiting screen; tiles, the status filter and the CSV (new columns, no code for people waiting) are right; a scanner account is sent away from the queue.

Accounts and sessions tested in Chrome (32 checks): the eye button shows and hides the password; an owner sees Team and Account, a team admin sees Account only and is sent away from `/team`; adding an account validates every field, refuses duplicates and owner emails, keeps the typed password after a failed submit, stores the email lower-cased and the password only as an scrypt hash; the 8th sign-in of one account leaves exactly 7 sessions and the oldest browser lands on "Your session ended" with its cookie cleared; "Sign out all other browsers", password change (wrong current password and mismatches refused), password reset, an expired session and a removed account each end the affected sessions on the next click; a team scanner lands on `/accredit` and is kept off `/account`.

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
        [id]/participant-actions.tsx, [id]/actions.ts   confirm / undo / accredit / undo / delete
        confirm/page.tsx           Confirm attendance queue (admins)
        confirm/confirm-row.tsx, confirm/actions.ts, confirm/refresh.tsx   Confirm / Undo buttons, actions, 5-second refresh
        export/route.ts            CSV download
      privacy/
        page.tsx                   Privacy: requests by email, retention, end-of-retention delete
        privacy-forms.tsx, actions.ts   delete-person button, typed-phrase purge form, server actions
        export/route.ts            JSON copy of one person's data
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
    admin-schema.ts                admin_users + admin_sessions (owned by this repo; migrations in drizzle/)
scripts/hash-password.mjs          prints an scrypt hash for ADMIN_USERS
scripts/vercel-migrate.mjs         applies drizzle/ migrations on production deploys (package.json "vercel-build")
next.config.ts                     security headers
vercel.json                        pins functions to London (lhr1)
  lib/
    session.ts                     sign/verify session JWT; roles; 4-hour / 7-browser limits
    auth.ts                        requireAdmin / requireStaff / requireOwner, sign-in, session rows
    accounts.ts                    owners + scanners from the environment, team accounts from admin_users
    passwords.ts                   scrypt hash / verify
    generate-password.ts           readable random passwords (Team page "Generate")
    protection.ts                  client IP, rate limiter, BotID check (identical in all three repos)
    queries.ts                     dashboard aggregates, list/search/export, delete
    orientation-queries.ts         orientation stats, list/search/export, confirm / undo confirmation, atomic accreditation (confirmed passes only)
    privacy-queries.ts             find / export / delete one person's data by email; counts; delete everything
    retention.ts                   DATA_RETENTION_UNTIL (default 2027-06-30) and the purge phrase
```

---

## Running locally

```bash
cp .env.example .env.local     # TURSO_DATABASE_URL=file:../tlc.db, ADMIN_USERS, SESSION_SECRET
npm install
npm run dev                    # http://localhost:3001
```

The tables must already exist: run `npm run db:migrate` here (creates `admin_users` and `admin_sessions`), in `registration/` (creates `registrations`) and in `orientation/` (creates `participants`). All three use the same `../tlc.db` file.

To try the scanner on a phone during development, the camera needs HTTPS: deploy a preview, or run `npx next dev -p 3001 --experimental-https` and open the Network URL.

### Environment variables

| Name | Required | Purpose |
|---|---|---|
| `TURSO_DATABASE_URL` | yes | The shared database: `file:../tlc.db` locally, the Turso `libsql://…` URL in production (same as the other two projects). |
| `TURSO_AUTH_TOKEN` | with Turso | Turso token. |
| `ADMIN_USERS` | yes | **Owners**: `email:scrypt:<salt>:<hash>` entries, comma-separated. Create each hash with `npm run hash-password` (prompts for the password and doesn't echo it). Add everyone else on the Team page. |
| `SESSION_SECRET` | yes | ≥ 32 random characters (`openssl rand -base64 48`). Changing it signs everyone out. |
| `SCANNER_USERS` | no | Outreach-day volunteer accounts, same `email:scrypt:…` format; they can only use `/accredit`. |
| `DATA_RETENTION_UNTIL` | no | `YYYY-MM-DD` (default `2027-06-30`): after it, owners can delete all TLC 2026 data on `/privacy`. Use the same value as the public sites, whose privacy notice promises it. |

### Schema

`src/db/admin-schema.ts` belongs to this repo: after changing it, `npm run db:generate` and commit the new file in `drizzle/`; the production deploy applies it. `src/db/schema.ts` and `src/db/orientation-schema.ts` are copies. The registration repo (`tlc_user`) and the orientation repo (`tlc_orientation`) own their schemas and migrations: change them there first, apply them to the database from there, then copy the file here. The steps are in [DEPLOYMENT.md](DEPLOYMENT.md#schema-changes-the-one-thing-separate-repos-make-manual).

## Deploying

See [DEPLOYMENT.md](DEPLOYMENT.md). In short: import this repo (`tlc_admin`) as its own Vercel project, give it the same Turso `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` as the other two projects, hashed `ADMIN_USERS` for the owners and a fresh `SESSION_SECRET` (and `DATA_RETENTION_UNTIL` if not the default); deploy it **after** tlc_user and tlc_orientation when their schemas change; the first production deploy creates the admin tables, then owners add everyone else on the Team page, and put it on a domain you don't advertise.

## Notes for Next.js 16.5

**Tailwind is wired in through `next.config.ts`.** The `turbopack.rules` entry that runs `*.css` through `@tailwindcss/turbopack` must stay; there is no `postcss.config`. Without it the build still succeeds but warns `Unknown at rule: @theme` / `@utility`, and the site ships unstyled.


Request-time data (cookies, `searchParams`, `usePathname()`) must be read inside `<Suspense>`. Here the `loading.tsx` files provide that boundary for pages, and the nav links are wrapped explicitly.
