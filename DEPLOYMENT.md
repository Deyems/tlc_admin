# Deploying TLC 2026 to Vercel

_This file is identical in `tlc_user` (registration), `tlc_orientation` (orientation) and `tlc_admin` (admin). Edit all three if you change it._

The system is three Git repositories, each deployed as its own Vercel project, and two free-tier databases:

| Repository | Folder locally | Vercel project | Database |
|---|---|---|---|
| [`Deyems/tlc_user`](https://github.com/Deyems/tlc_user) | `registration/` | public registration site | PostgreSQL (Neon) — owns its schema |
| [`Deyems/tlc_orientation`](https://github.com/Deyems/tlc_orientation) | `orientation/` | public orientation attendance + QR passes | SQLite (Turso) — owns its schema |
| [`Deyems/tlc_admin`](https://github.com/Deyems/tlc_admin) | `admin/` | private admin dashboard + outreach-day scanner | reads/writes **both** |

```
registration ──► Postgres (Neon)  ◄──┐
                                     ├── admin (analytics, search, accreditation scanner)
orientation  ──► SQLite (Turso)   ◄──┘
```

Static pages are served from Vercel's global CDN; form submissions, pass pages and the admin run as functions in **one region (London, `lhr1`) next to the databases**. Everything here fits the free tiers of Vercel (Hobby), Neon and Turso.

### 1. Push the repositories

```bash
cd registration && git push        # → tlc_user
cd ../orientation && git push      # → tlc_orientation
cd ../admin && git push            # → tlc_admin
```

`.env*` files and the local `*.db` SQLite file are git-ignored (except `.env.example`), so no secrets or data are committed. Keep all repositories **private**.

### 2. Create the databases

**PostgreSQL for registration — Neon** (Vercel dashboard → Storage → Create → Neon; Supabase or any Postgres 14+ also works).

- **Region: London (AWS eu-west-2)**, beside the `lhr1` functions. If you choose Frankfurt instead, change every `vercel.json` to `"fra1"`.
- Use the **pooled** connection string (host contains `-pooler`) as `DATABASE_URL` for the apps, and the **direct** one for migrations:

```bash
cd registration
DATABASE_URL="<direct (unpooled) connection string>" npm run db:migrate
```

**SQLite for orientation — Turso** (hosted SQLite/libSQL; free plan, no server to run). With the [Turso CLI](https://docs.turso.tech/cli/installation):

```bash
turso auth signup                                  # or: turso auth login
turso db create tlc-orientation                    # pick a European location if asked (closest to lhr1)
turso db show tlc-orientation --url                # → libsql://tlc-orientation-<you>.turso.io
turso db tokens create tlc-orientation             # → auth token

cd orientation
DATABASE_URL="libsql://…" DATABASE_AUTH_TOKEN="…" npm run db:migrate
```

(The Turso dashboard at app.turso.tech can do the same without the CLI.) Why not a SQLite *file* on Vercel? Vercel functions have no persistent disk: a file written there disappears. Turso keeps SQLite's simplicity and portability (`turso db shell tlc-orientation .dump > backup.sql` gives you a plain SQL file) while storing it safely.

### 3. Create the three Vercel projects

Vercel → Add New → Project → import each repository. Leave Root Directory at the default (`./`); each repo *is* its app.

| | `tlc_user` | `tlc_orientation` | `tlc_admin` |
|---|---|---|---|
| Required env vars | `DATABASE_URL` (Neon, pooled) | `DATABASE_URL` (Turso `libsql://…`) · `DATABASE_AUTH_TOKEN` | `DATABASE_URL` (Neon, pooled) · `ORIENTATION_DATABASE_URL` (Turso) · `ORIENTATION_DATABASE_AUTH_TOKEN` · `ADMIN_USERS` · `SESSION_SECRET` |
| Optional | `REGISTRATION_CLOSES_AT` | `ATTENDANCE_CODE` | `SCANNER_USERS` |

Admin secrets:

```bash
cd admin
npm run hash-password          # asks for a password → prints scrypt:<salt>:<hash>
openssl rand -base64 48        # → SESSION_SECRET
```

- `ADMIN_USERS=you@tkp.org:scrypt:…:…` — full access (comma-separate several people).
- `SCANNER_USERS=gate1@tkp.org:scrypt:…:…,gate2@…` — outreach-day volunteers. They can **only** open the Accreditation scanner, which shows a participant's name, unit and pass code (no emails, phones or registration data).
- **Plain-text passwords are rejected on Vercel.**

`ATTENDANCE_CODE` (orientation, optional): a word announced at the orientation venue, e.g. `GRACE26` (comma-separate several venues' codes). When set, people must enter it, so attendance can't be marked from home. The form is static, so **redeploy after changing it**.

⚠️ **Scope production database variables to the _Production_ environment only.** Otherwise every preview deployment (one per branch or pull request) would read and write real data. Give Preview its own Neon branch / Turso database, or leave them unset.

### 4. Domains

Give each project its own domain, e.g. `register.touchinglivesatchristmas.com`, `orientation.touchinglivesatchristmas.com` and `admin.<something-not-advertised>`. HTTPS certificates are automatic (the phone camera on the scanner page **requires** HTTPS, which Vercel always provides).

### 5. Turn on the platform protections (Vercel dashboard → project → Firewall)

- **BotID** is already wired into all three apps and works on every plan. **Deep Analysis** (Pro plan) gives stronger detection.
- Keep **Attack Challenge Mode** in mind: one switch challenges all visitors if a form is ever flooded.
- Optionally add **rate-limit rules** on `POST /register`, `POST /` (orientation) and `POST /login` as an extra layer in front of the apps' own limits.

### 6. Check after the first deploy

- Registration: register once with a real email, then try the same email again — you should see "already registered".
- Orientation: mark attendance on your phone; you land on your QR pass. Submit again with the same email and phone — you get the same pass back. Try `/find`.
- Admin: sign in, confirm both records appear (Registrations, Orientation). Open **Accreditation** on a phone, allow the camera, scan the pass → "Accredited"; scan again → "Already accredited". Undo it, then delete the test records.
- `curl -I https://<each-domain>` should show `strict-transport-security`, `x-frame-options: DENY` and `content-security-policy`.

### Outreach-day checklist

- Create a `SCANNER_USERS` account per gate/team; sign each phone in **before** the day (sessions last 8 hours, so sign in that morning).
- The scanner needs mobile data or Wi-Fi; there is no offline mode. Keep the **Enter pass code** and **No QR? Search** boxes in mind for dead phones, cracked screens or forgotten passes.
- Participants can recover their pass any time at `/find` (email + phone).

---

## Is it secure to run publicly?

Yes, with the setup above. What the code already handles:

| Risk | Protection |
|---|---|
| Same person registering twice | Live check + server check + unique index on `lower(email)` (safe even when submissions race) |
| Same person marking orientation attendance twice | Unique email; re-submitting with the same email **and** phone returns the original pass; a different phone is refused |
| Bots / spam submissions | Vercel BotID on every public form's server actions, a hidden honeypot field, per-network rate limits |
| Marking attendance without being at orientation | Optional venue code (`ATTENDANCE_CODE`) |
| Guessing someone's pass page | Pass URLs carry a 128-bit random token; pages are `noindex` and send `Referrer-Policy: no-referrer` |
| Forging a QR pass | The QR holds a random 40-bit code that is only meaningful to the signed-in scanner, which shows the holder's name to check; each pass can be accredited once (atomic), repeat scans show who accredited it and when |
| Recovering someone else's pass | `/find` needs both email and phone; rate-limited per network and per email; the same vague answer for "no such email" and "wrong phone" |
| Volunteers seeing personal data | Scanner accounts can only open `/accredit`, enforced in the proxy and in every page, action and export |
| Using the email check to test lists of addresses | Rate-limited (60 / 10 min per network); when over the limit it reveals nothing |
| Admin password guessing | Per-network and per-account limits (10 attempts / 15 min), BotID on sign-in, slow failures, constant-time comparison |
| Leaked environment variables exposing admin passwords | Passwords stored only as scrypt hashes; plain text refused on Vercel |
| Stolen or forged admin sessions | `httpOnly` + `Secure` + `SameSite=Lax` cookie, HS256-signed, 8-hour expiry; every page, action and export re-verifies |
| Cross-site request forgery | Next.js server actions check Origin against Host; the cookie is `SameSite=Lax` |
| Open redirect after login | The `next` parameter only accepts same-site paths |
| Clickjacking, MIME sniffing, downgrade to HTTP | `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `nosniff`, HSTS (2 years); camera allowed only on the admin's own origin |
| SQL injection | All queries are parameterised through Drizzle; search terms escape `%` and `_` |
| Formula injection in CSV exports | Cells starting with `= + - @` are neutralised |
| Admin being indexed by search engines | `noindex` meta tag + `X-Robots-Tag` header |
| Fake sample data in production | Both seed scripts refuse non-local databases |
| Database connection exhaustion under load | Neon: pooled connection string, small per-instance pool, `attachDatabasePool`. Turso: stateless HTTP, no connections to exhaust |

**Not covered by code — decide these as an organisation:**

- **Data protection law.** The forms collect contact details and religious information ("born again"), which Nigeria's Data Protection Act 2023 (and GDPR for UK registrants) treats as *sensitive*. Publish a privacy notice, decide how long to keep the data (for example, delete or anonymise after TLC follow-up ends), and limit who gets admin accounts.
- **Admin accounts are shared-secret logins** (no 2FA). Use long, unique passphrases and remove people when they leave the team; rotating `SESSION_SECRET` signs everyone out immediately.
- **A pass can be shown by someone else.** The scanner shows the holder's name; if that matters on the day, ask for a name or ID at the gate.
- **Backups.** Neon keeps point-in-time history (length depends on plan); Turso can be dumped with `turso db shell tlc-orientation .dump`. Export CSVs from the admin after each phase as an extra copy.
- **Shared networks.** Rate limits are per network (IP). A whole orientation venue may share one Wi-Fi or carrier IP, so the orientation limit is 300 submissions / 10 min per network; raise it in `src/app/actions.ts` (tlc_orientation) for very large venues.

## Schema changes (the one thing separate repos make manual)

Each database has one owner repo; the admin keeps **copies** of both schemas:

| Database | Source of truth (owns migrations) | Copy in `tlc_admin` |
|---|---|---|
| PostgreSQL | `tlc_user` → `src/db/schema.ts` | `src/db/schema.ts` |
| SQLite (Turso) | `tlc_orientation` → `src/db/schema.ts` | `src/db/orientation-schema.ts` |

`src/lib/protection.ts` is also near-identical across the three repos (orientation's rate limiter uses SQLite syntax).

When a schema changes:

```bash
# in the owner repo (registration/ or orientation/)
#   edit src/db/schema.ts
npm run db:generate                                          # new SQL file in drizzle/
DATABASE_URL="…" [DATABASE_AUTH_TOKEN="…"] npm run db:migrate   # against production
git commit -am "schema: …" && git push

# copy it into admin/ (tlc_admin), keeping admin's "COPY of …" header comment
cd ../admin && git commit -am "schema: sync" && git push
```

Deploy order for a schema change: **migrate the database first**, then deploy the apps. Locally you can keep using `npm run db:push`.
