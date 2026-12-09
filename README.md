# TLC 2026 — Admin dashboard

Private dashboard for the TLC team: analytics on registrations, a searchable list of everyone who registered, each person's full answers, and CSV export. This repository is **`tlc_admin`**. It reads the same PostgreSQL database as the registration site, a separate repository, [`tlc_user`](https://github.com/Deyems/tlc_user).

- Framework: Next.js 16 (App Router), React 19, Tailwind CSS 4 (light and dark themes follow the OS setting)
- Data: PostgreSQL via Drizzle ORM (`pg` driver)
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

### Charts

The charts are written by hand (SVG and HTML, no chart library) to a fixed spec:
- One blue series colour (`#257de0` light / `#338ced` dark), validated for contrast and colour-vision deficiency in both themes.
- Bars 20px thick, square at the baseline and rounded 4px at the value end, with the value at the tip.
- 2px line with a 10% area wash, hairline gridlines and clean y-axis ticks.
- Hover or keyboard-focus tooltips on every bar and point, and a table view under the time series.

### Authentication & access control

- **Accounts** come from the `ADMIN_USERS` environment variable: comma-separated `email:secret` entries, where the secret is an **scrypt hash** (`scrypt:<salt>:<hash>`) from `npm run hash-password`. Plain-text passwords are accepted only for local development; **on Vercel they are rejected**. Every account is checked with constant-time comparisons, so response time doesn't reveal which emails exist.
- **Brute-force protection on sign-in**:
  - Vercel BotID on the login server action.
  - Rate limits of 10 attempts per 15 minutes per network **and** per account, using the same Postgres `rate_limits` table as the registration site.
  - A 400ms delay on each failure.
  - Inputs capped at 200 characters.
- **Open-redirect safe**: the `next` parameter after sign-in only accepts same-site paths (`//host` and `/\host` are rejected).
- Sign-ins and deletions are logged as `[audit] …` lines (Vercel → project → Logs).
- **Session**: an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production) holding a JWT signed with `SESSION_SECRET`, valid for 8 hours. Sign out deletes it.
- **Two layers of checks**:
  1. `src/proxy.ts` (Next 16's name for middleware) redirects anyone without a valid session to `/login?next=…`, and signed-in users away from `/login`.
  2. Every page, server action and the CSV route call `requireAdmin()` / `getAdmin()` themselves; the proxy is only an optimistic first gate.
- Server actions get Next.js's built-in Origin/Host check against cross-site requests.
- Every page is rendered per request (nothing is cached at the CDN).
- **Headers** (`next.config.ts`): HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, a CSP blocking framing, `<base>` and plugins, and `X-Robots-Tag: noindex, nofollow` (plus the `robots` meta tag).

Tested over HTTP: hashed-password sign-in; 12 wrong attempts from one network → the 11th and 12th are refused, and even the correct password is refused until the window passes; `next=/\evil.com` and `next=//evil.com` → `/`; all headers present. Earlier tests: signed-out requests to `/` and `/registrations/export` → redirect to login; wrong password → error shown, no cookie; correct password → 303 to `/` with cookie; dashboard, search, detail and CSV all return the expected data. The filtered dashboard count was checked against a direct SQL query.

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
      layout.tsx                   sidebar (Overview / Registrations / Sign out)
      nav-links.tsx                active-link highlighting (inside <Suspense>)
      loading.tsx                  dashboard skeleton
      page.tsx                     Overview
      registrations/
        page.tsx, loading.tsx      list + filters + pagination
        [id]/page.tsx              detail
        [id]/delete-button.tsx, [id]/actions.ts
        export/route.ts            CSV download
  components/
    charts.tsx                     Card, StatTile, BarList, SplitList
    time-series.tsx                daily line chart (client component)
    filter-form.tsx                GET filter form (next/form) that submits on select change
  db/
    schema.ts                      COPY of tlc_user's src/db/schema.ts
    index.ts                       pg Pool + Drizzle client (serverless-tuned)
scripts/hash-password.mjs          prints an scrypt hash for ADMIN_USERS
next.config.ts                     security headers
vercel.json                        pins functions to London (lhr1)
  lib/
    session.ts                     sign/verify session JWT
    auth.ts                        requireAdmin, scrypt credential check, cookie handling
    protection.ts                  client IP, Postgres rate limiter, BotID check (copy of registration's)
    queries.ts                     dashboard aggregates, list/search/export, delete
```

---

## Running locally

```bash
cp .env.example .env.local     # DATABASE_URL, ADMIN_USERS, SESSION_SECRET
npm install
npm run dev                    # http://localhost:3001
```

The table must already exist; create it from the registration folder with `npm run db:push`.

### Environment variables

| Name | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Same database as the registration site. On Vercel use the **pooled** connection string. |
| `ADMIN_USERS` | yes | `email:scrypt:<salt>:<hash>` entries, comma-separated. Create each hash with `npm run hash-password` (prompts for the password and doesn't echo it). |
| `SESSION_SECRET` | yes | ≥ 32 random characters (`openssl rand -base64 48`). Changing it signs everyone out. |

### Schema

`src/db/schema.ts` is a copy. The registration repo (`tlc_user`) owns the schema and its migrations: change it there first, apply it to the database from there, then copy the file here. The steps are in [DEPLOYMENT.md](DEPLOYMENT.md#schema-changes-the-one-thing-two-repos-make-manual).

## Deploying

See [DEPLOYMENT.md](DEPLOYMENT.md). In short: import this repo (`tlc_admin`) as its own Vercel project, give it the same pooled `DATABASE_URL` as the registration site, hashed `ADMIN_USERS` and a fresh `SESSION_SECRET`, and put it on a domain you don't advertise.

## Notes for Next.js 16.5

**Tailwind is wired in through `next.config.ts`.** The `turbopack.rules` entry that runs `*.css` through `@tailwindcss/turbopack` must stay; there is no `postcss.config`. Without it the build still succeeds but warns `Unknown at rule: @theme` / `@utility`, and the site ships unstyled.


Request-time data (cookies, `searchParams`, `usePathname()`) must be read inside `<Suspense>`. Here the `loading.tsx` files provide that boundary for pages, and the nav links are wrapped explicitly.
