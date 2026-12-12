# Deploying TLC 2026 to Vercel

_This file is identical in `tlc_user` (registration), `tlc_orientation` (orientation) and `tlc_admin` (admin). Edit all three if you change it. What each app does is described in [PRODUCT.md](PRODUCT.md); privacy, consent and retention (NDPA 2023) in [DATA-PROTECTION.md](DATA-PROTECTION.md)._

The system is three Git repositories, each deployed as its own Vercel project, sharing **one free SQLite database on Turso**:

| Repository | Folder locally | Vercel project | Tables it owns |
|---|---|---|---|
| [`Deyems/tlc_user`](https://github.com/Deyems/tlc_user) | `registration/` | public registration site | `registrations` |
| [`Deyems/tlc_orientation`](https://github.com/Deyems/tlc_orientation) | `orientation/` | public orientation attendance + QR passes | `participants` |
| [`Deyems/tlc_admin`](https://github.com/Deyems/tlc_admin) | `admin/` | private admin dashboard + outreach-day scanner | `admin_users`, `admin_sessions` (and reads/writes the other two) |

```
registration ─┐
orientation  ─┼──►  one Turso (SQLite) database:  registrations · participants · admin_users · admin_sessions · rate_limits
admin        ─┘
```

Static pages are served from Vercel's global CDN; form submissions, pass pages and the admin run as functions in **one region near the database**. Everything fits the free tiers of Vercel (Hobby) and Turso; no server or VPS is needed.

Why Turso rather than a SQLite file? Vercel functions have no persistent disk, so a file written there disappears. Turso is hosted SQLite: same SQL, same local file for development, and `turso db shell tlc .dump > backup.sql` gives you a portable plain-SQL copy at any time.

### 1. Push the repositories

```bash
cd registration && git push        # → tlc_user
cd ../orientation && git push      # → tlc_orientation
cd ../admin && git push            # → tlc_admin
```

`.env*` files and local `*.db` files are git-ignored (except `.env.example`), so no secrets or data are committed. The shared local database `tlc.db` sits in the workspace folder, outside all three repos. Keep all repositories **private**.

### 2. Create the database (once)

Install the [Turso CLI](https://docs.turso.tech/cli/installation), or use the dashboard at app.turso.tech:

```bash
turso auth signup                      # or: turso auth login
turso db locations                     # pick a European location close to London
turso db create tlc --location <code>
turso db show tlc --url                # → TURSO_DATABASE_URL       (libsql://tlc-<you>.turso.io)
turso db tokens create tlc             # → TURSO_AUTH_TOKEN
```

**The tables are created automatically on deploy.** In all three repos, Vercel runs the `vercel-build` script instead of `build`: on a **Production** deploy it first runs `drizzle-kit migrate` against Turso (`scripts/vercel-migrate.mjs`), then `next build`. Each repo creates only its own tables and keeps its own migration history (`__drizzle_migrations_registration` / `_orientation` / `_admin`), so the order doesn't matter. If the variables are missing or a migration fails, the build fails and the previous deployment stays live. The registration and orientation builds also **fail without `PRIVACY_CONTACT_EMAIL`**, because their public privacy notice must name a contact (see DATA-PROTECTION.md). Preview builds skip the step. Leave **Build Command** at its default in Vercel (an override would bypass `vercel-build`). The admin's pages also read the other two tables, so they work fully once all three have deployed.

To run the migrations by hand instead (e.g. before the first deploy), from the workspace folder:

```bash
set -a; source registration/.env; set +a   # or export TURSO_DATABASE_URL=… TURSO_AUTH_TOKEN=…
(cd registration && npm run db:migrate)
(cd orientation && npm run db:migrate)
(cd admin && npm run db:migrate)
```

Close that terminal afterwards: anything run in it talks to the live database.

**Keep local development on the local file.** Each app's `.env.local` should say `TURSO_DATABASE_URL=file:../tlc.db`; put production values only in Vercel (and, if you keep them on your laptop, in `.env`, which `.env.local` overrides). `npm run dev` refuses a remote database with a clear error, because new code would otherwise run against a production schema that is only migrated on deploy, and test submissions would land in live data. To use a remote database on purpose (for example a separate `tlc-preview` database), add `ALLOW_REMOTE_DB_IN_DEV=1`.

`rate_limits` needs no migration; the apps create it on first use.

**Region.** All three `vercel.json` files pin functions to `lhr1` (London). Keep the functions next to the database: if your Turso location is Ireland use `dub1`, Frankfurt `fra1`, Paris `cdg1`, and change all three files.

**Already have registrations in the old PostgreSQL database (Neon)?** Copy them across. Ids and references are kept, and it is safe to re-run:

```bash
cd registration
TURSO_DATABASE_URL="libsql://…" TURSO_AUTH_TOKEN="…" npm run db:import-postgres -- "postgres://…neon…"
```

### 3. Create the three Vercel projects

Vercel → Add New → Project → import each repository. Leave Root Directory at the default (`./`); each repo *is* its app.

| | `tlc_user` | `tlc_orientation` | `tlc_admin` |
|---|---|---|---|
| Required env vars | `TURSO_DATABASE_URL` · `TURSO_AUTH_TOKEN` · `PRIVACY_CONTACT_EMAIL` | `TURSO_DATABASE_URL` · `TURSO_AUTH_TOKEN` · `PRIVACY_CONTACT_EMAIL` | `TURSO_DATABASE_URL` · `TURSO_AUTH_TOKEN` · `ADMIN_USERS` · `SESSION_SECRET` |
| Optional | `REGISTRATION_CLOSES_AT` · `PRIVACY_POSTAL_ADDRESS` · `DATA_RETENTION_UNTIL` | `ATTENDANCE_CODE` · `PRIVACY_POSTAL_ADDRESS` · `DATA_RETENTION_UNTIL` | `SCANNER_USERS` · `DATA_RETENTION_UNTIL` |

The database URL and token are **the same in all three projects**. For least privilege you can create a separate token per project (`turso db tokens create tlc` again) and revoke one without affecting the others.

Admin secrets:

```bash
cd admin
npm run hash-password          # asks for a password → prints scrypt:<salt>:<hash>
openssl rand -base64 48        # → SESSION_SECRET
```

- `ADMIN_USERS=you@tkp.org:scrypt:…:…` — **owners**: full access, and the only accounts that can open the **Team** page. Keep this to one to three trusted people (comma-separate them). They can't be removed from inside the app, so the organisation can't be locked out.
- Everyone else is added **in the app**, on the Team page (no redeploy): admins (everything except Team) and scanners. There is no fixed limit; 20 or more is fine.
- `SCANNER_USERS=gate1@tkp.org:scrypt:…:…,gate2@…` (optional) — scanner accounts set in Vercel instead. Scanners can **only** open the Accreditation scanner, which shows a participant's name, unit and pass code (no emails, phones or registration data).
- **Plain-text passwords are rejected on Vercel.** Passwords set on the Team page are always stored hashed.
- **Sessions** last 4 hours from sign-in, at most 7 signed-in browsers per account (signing in on an 8th signs out the oldest). Change `SESSION_TTL_SECONDS` / `MAX_SESSIONS` in `src/lib/session.ts`.

Privacy settings (details in [DATA-PROTECTION.md §6](DATA-PROTECTION.md#6-settings)):

- `PRIVACY_CONTACT_EMAIL` (registration and orientation, **required on Production**): the monitored inbox for privacy questions and requests, shown on `/privacy`.
- `PRIVACY_POSTAL_ADDRESS` (optional): shown on `/privacy` too.
- `DATA_RETENTION_UNTIL` (optional, `YYYY-MM-DD`, default `2027-06-30`): the date by which TLC 2026 personal data is deleted. Set the **same value in all three projects**: the notice promises it and the admin's Privacy page enforces it.
- These are read when the pages are built, so **redeploy after changing them**.

`ATTENDANCE_CODE` (orientation, optional): a word announced at the orientation venue, e.g. `GRACE26` (comma-separate several venues' codes). When set, people must enter it, so attendance can't be marked from home. The form is static, so **redeploy after changing it**.

⚠️ **Scope the database variables to the _Production_ environment only.** Otherwise every preview deployment (one per branch or pull request) would read and write real data. Give Preview a separate Turso database (`turso db create tlc-preview`), or leave the variables unset there.

### 4. Domains

Give each project its own domain, e.g. `register.touchinglivesatchristmas.com`, `orientation.touchinglivesatchristmas.com` and `admin.<something-not-advertised>`. HTTPS certificates are automatic (the phone camera on the scanner page **requires** HTTPS, which Vercel always provides).

### 5. Turn on the platform protections (Vercel dashboard → project → Firewall)

- **BotID** is already wired into all three apps and works on every plan. **Deep Analysis** (Pro plan) gives stronger detection.
- Keep **Attack Challenge Mode** in mind: one switch challenges all visitors if a form is ever flooded.
- Optionally add **rate-limit rules** on `POST /register`, `POST /` (orientation) and `POST /login` as an extra layer in front of the apps' own limits.

### 6. Check after the first deploy

Work through the test checklist in [PRODUCT.md](PRODUCT.md#7-test-checklist). The quick version:

- Privacy: open `/privacy` on both public sites; check the contact email and the deletion date.
- Registration: register once with a real email, then try the same email again — you should see "already registered".
- Orientation: mark attendance on your phone; you land on your QR pass. Submit again with the same email and phone — you get the same pass back. Try `/find`.
- Admin: sign in, confirm both records appear (Registrations, Orientation; the attendee page links to the registration). Open **Accreditation** on a phone, allow the camera, scan the pass → "Accredited"; scan again → "Already accredited". Undo it, then delete the test records.
- `curl -I https://<each-domain>` should show `strict-transport-security`, `x-frame-options: DENY` and `content-security-policy`.

### Orientation-day checklist

- Every attendee now needs a staff **Confirm** before their QR pass appears. Give each orientation staff member an **admin** account on the Team page and have them open **Confirm attendance** on their phones before doors open.
- Put the orientation site's link (or a QR poster of it) at the entrance. People fill in the form, then show their "Waiting for confirmation" screen to a staff member, who confirms them; the QR appears on their phone within about 5 seconds.
- The venue needs mobile data or Wi-Fi for both sides.

### Outreach-day checklist

- Add a **scanner** account per gate or volunteer on the Team page (each account can be signed in on up to 7 phones); sign each phone in **that morning**. Sessions last **4 hours**, so plan for volunteers to sign in again mid-day, and keep an owner reachable to reset passwords.
- The scanner needs mobile data or Wi-Fi; there is no offline mode. Keep the **Enter pass code** and **No QR? Search** boxes in mind for dead phones, cracked screens or forgotten passes.
- Participants can recover their pass any time at `/find` (email + phone).

---

## Is it secure to run publicly?

Yes, with the setup above. What the code already handles:

| Risk | Protection |
|---|---|
| Same person registering twice | Live check + server check + unique index on `email` (always stored lower-cased; safe even when submissions race) |
| Same person marking orientation attendance twice | Unique email; re-submitting with the same email **and** phone returns the original pass; a different phone is refused |
| Bots / spam submissions | Vercel BotID on every public form's server actions, a hidden honeypot field, per-network rate limits |
| Marking attendance without being at orientation | No QR pass until an admin confirms the person is physically there; the scanner refuses unconfirmed passes; optional venue code (`ATTENDANCE_CODE`) |
| Guessing someone's pass page | Pass URLs carry a 128-bit random token; pages are `noindex` and send `Referrer-Policy: no-referrer` |
| Forging a QR pass | The QR holds a random 40-bit code that is only meaningful to the signed-in scanner, which shows the holder's name to check; each pass can be accredited once (atomic), repeat scans show who accredited it and when |
| Recovering someone else's pass | `/find` needs both email and phone; rate-limited per network and per email; the same vague answer for "no such email" and "wrong phone" |
| Volunteers seeing personal data | Scanner accounts can only open `/accredit`, enforced in the proxy and in every page, action and export |
| An admin creating accounts for others | Only owners (`ADMIN_USERS` in Vercel) can open the Team page; every change is written to the logs as `[audit]` |
| Using the email check to test lists of addresses | Rate-limited (60 / 10 min per network); when over the limit it reveals nothing |
| Admin password guessing | Per-network and per-account limits (10 attempts / 15 min), BotID on sign-in, slow failures; exactly one scrypt check per attempt whether or not the email exists, so timing doesn't reveal accounts |
| Leaked environment variables exposing admin passwords | Passwords stored only as scrypt hashes; plain text refused on Vercel |
| Stolen or forged admin sessions | `httpOnly` + `Secure` + `SameSite=Lax` cookie, HS256-signed, holding a random session id; the session row in `admin_sessions` is checked on every page, action and export, so sign-out, password resets and removed accounts take effect immediately; 4-hour expiry; at most 7 browsers per account |
| Cross-site request forgery | Next.js server actions check Origin against Host; the cookie is `SameSite=Lax` |
| Open redirect after login | The `next` parameter only accepts same-site paths |
| Clickjacking, MIME sniffing, downgrade to HTTP | `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `nosniff`, HSTS (2 years); camera allowed only on the admin's own origin |
| SQL injection | All queries are parameterised through Drizzle; search terms escape `%`, `_` and `\` |
| Formula injection in CSV exports | Cells starting with `= + - @` are neutralised |
| Admin being indexed by search engines | `noindex` meta tag + `X-Robots-Tag` header |
| Fake sample data in production | Both seed scripts refuse anything but a local `file:` database |
| One app damaging another's tables | Each repo's drizzle-kit is limited to its own table (`tablesFilter`) with its own migration history |
| Database connections exhausted under load | Turso is reached over stateless HTTP: there are no connection pools to exhaust |
| Collecting data without telling people or getting consent | `/privacy` on both public sites; required, unticked consent boxes, recorded with time and notice version; a parent/guardian's agreement for under-18s; production builds fail without a privacy contact |
| Personal data leaking into logs | Database errors include the values being written; the public apps log only the error's first line (`src/lib/log.ts`). Admin `[audit]` lines name staff and record ids/counts, not participants |
| Keeping data forever | `DATA_RETENTION_UNTIL`; after it, owners are reminded and can delete all registrations and attendees (admin → Privacy). Expired sessions and old rate-limit rows are cleaned up automatically |
| Answering people's requests | Admin → Privacy: find by email, download a JSON copy, delete everything for that person |

**Not covered by code — decide these as an organisation:**

- **Data protection law (NDPA 2023).** The app side is built: notice, consent, under-18s, people's requests and retention. The organisation's side is a checklist in [DATA-PROTECTION.md §4](DATA-PROTECTION.md#4-what-tkp-must-do-not-code):
  - a privacy inbox and a named responsible person;
  - checking NDPC registration;
  - a DPIA and processor agreements;
  - export rules and a team briefing;
  - contacting people who registered before the notice, and calling under-18s' guardians;
  - a breach plan (NDPC within 72 hours).
- **Admin accounts are password logins** (no 2FA). Use long, unique passphrases, and remove people on the Team page when they leave; that signs them out at once. Rotating `SESSION_SECRET` signs everyone out.
- **One database token reaches everything.** Anyone with the Turso token can read all tables; keep it only in Vercel's environment variables, and rotate it (`turso db tokens invalidate tlc`, then update all three projects) if it ever leaks.
- **A pass can be shown by someone else.** The scanner shows the holder's name; if that matters on the day, ask for a name or ID at the gate.
- **Backups.** Turso keeps point-in-time history (length depends on plan). Also run `turso db shell tlc .dump > tlc-backup.sql` and export CSVs from the admin after each phase.
- **Shared networks.** Rate limits are per network (IP). Registration allows 20 submissions / 10 min per network and orientation 300 / 10 min (a whole venue may share one Wi-Fi). Raise them in `src/app/register/actions.ts` (tlc_user) or `src/app/actions.ts` (tlc_orientation) if a large group registers from one place.

## Schema changes (the one thing separate repos make manual)

Each table has one owner repo; the admin keeps **copies** of the other two schemas:

| Table | Source of truth (owns migrations) | Copy in `tlc_admin` |
|---|---|---|
| `registrations` | `tlc_user` → `src/db/schema.ts` | `src/db/schema.ts` |
| `participants` | `tlc_orientation` → `src/db/schema.ts` | `src/db/orientation-schema.ts` |
| `admin_users`, `admin_sessions` | `tlc_admin` → `src/db/admin-schema.ts` | (it is the owner) |
| `rate_limits` | none: created at runtime | `src/db/rate-limits.ts` (identical in all three) |

`src/lib/protection.ts` and `src/db/rate-limits.ts` are identical across the three repos. `src/lib/privacy.ts`, `src/lib/log.ts`, `src/components/site-footer.tsx` and `src/app/privacy/page.tsx` are identical in registration and orientation. `DATA_RETENTION_UNTIL`'s default is also in `admin/src/lib/retention.ts`: change both together.

When a schema changes:

```bash
# in the owner repo (registration/, orientation/, or admin/ for its own tables)
#   edit src/db/schema.ts
npm run db:generate                     # new SQL file in drizzle/ (commit it)
git add -A && git commit -m "schema: …" && git push   # the production deploy applies it

# copy the file into admin/ (tlc_admin), keeping admin's "COPY of …" header comment
cd ../admin && git commit -am "schema: sync" && git push
```

Deploy order for a schema change: the owner repo's production deploy migrates the database before it builds; deploy the admin copy after. Example: for the orientation confirmation step (`0001_confirm_attendance.sql`), push **tlc_orientation first** (its deploy adds `confirmed_at` / `confirmed_by` and marks existing attendees as confirmed), then **tlc_admin**. If the admin went live first, its orientation pages would fail until the orientation deploy finished.

**Privacy change (Dec 2026):**
- **What the migrations add:** `registration/drizzle/0001_privacy_consent.sql` and `orientation/drizzle/0002_privacy_consent.sql` add the consent columns, plus the under-18 and guardian columns on registrations. The registration migration also marks earlier *Below 16* registrations as under-18.
- **Before pushing:** set `PRIVACY_CONTACT_EMAIL` in both Vercel projects, or their production builds fail.
- **Deploy order:** push **tlc_user** and **tlc_orientation** first (in either order), then **tlc_admin**, whose pages read the new columns. Locally you can keep using `npm run db:push`; it only touches the repo's own table.
