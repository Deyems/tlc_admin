# TLC 2026 — Admin dashboard

Private dashboard for the TLC team: analytics on registrations, a searchable list of everyone who registered, each person's full answers, and CSV export. It reads the same PostgreSQL database as the registration site in `../registration`.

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

- **Accounts** come from the `ADMIN_USERS` environment variable (`email:password` pairs, comma-separated). Comparisons are constant-time and every account is checked, so response time doesn't reveal which emails exist. Failed attempts wait 600ms.
- **Session**: an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production) holding a JWT signed with `SESSION_SECRET`, valid for 8 hours. Sign out deletes it.
- **Two layers of checks**:
  1. `src/proxy.ts` (Next 16's name for middleware) redirects anyone without a valid session to `/login?next=…`, and signed-in users away from `/login`.
  2. Every page, server action and the CSV route call `requireAdmin()` / `getAdmin()` themselves; the proxy is only an optimistic first gate.
- Server actions get Next.js's built-in Origin/Host check against cross-site requests.
- The site sends `robots: noindex, nofollow`.

Tested over HTTP: signed-out requests to `/` and `/registrations/export` → redirect to login; wrong password → error shown, no cookie; correct password → 303 to `/` with cookie; dashboard, search, detail and CSV all return the expected data. The filtered dashboard count was checked against a direct SQL query.

---

## Project structure

```
src/
  proxy.ts                         optimistic auth redirect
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
    schema.ts                      COPY of ../registration/src/db/schema.ts
    index.ts                       pg Pool + Drizzle client
  lib/
    session.ts                     sign/verify session JWT
    auth.ts                        requireAdmin, credentials, cookie handling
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
| `DATABASE_URL` | yes | Same database as the registration site |
| `ADMIN_USERS` | yes | `email:password` pairs, comma-separated |
| `SESSION_SECRET` | yes | ≥ 32 random characters (`openssl rand -base64 48`). Changing it signs everyone out. |

### Schema

`src/db/schema.ts` is a copy. Change `../registration/src/db/schema.ts` first, copy it here, then run `npm run db:push` from the registration folder.

## Notes for Next.js 16.5

Request-time data (cookies, `searchParams`, `usePathname()`) must be read inside `<Suspense>`. Here the `loading.tsx` files provide that boundary for pages, and the nav links are wrapped explicitly.
