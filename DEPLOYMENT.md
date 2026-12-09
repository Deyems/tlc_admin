# Deploying TLC 2026 to Vercel

_This file is identical in `tlc_user` (registration) and `tlc_admin` (admin). Edit both if you change it._

The system is two Git repositories, each deployed as its own Vercel project, sharing one managed Postgres database:

| Repository | Folder locally | Vercel project |
|---|---|---|
| [`Deyems/tlc_user`](https://github.com/Deyems/tlc_user) | `registration/` | public registration site |
| [`Deyems/tlc_admin`](https://github.com/Deyems/tlc_admin) | `admin/` | private admin dashboard |

 Static pages (the landing page and the form's shell) are served from Vercel's global CDN; form submissions and the admin run as functions in **one region next to the database**.

### 1. Push both repositories

```bash
cd registration && git push        # → tlc_user
cd ../admin && git push            # → tlc_admin
```

`.env*` files are git-ignored (except `.env.example`), so no secrets are committed. Keep both repositories **private**.

### 2. Create the database

Use **Neon** from the Vercel Marketplace (Vercel dashboard → Storage → Create → Neon); Supabase or any Postgres 14+ also works.

- **Region: London (AWS eu-west-2).** Both `vercel.json` files pin functions to `lhr1` (London). That is the closest region to West Africa that both Vercel and Neon offer, and the app must sit beside its database. If you choose Frankfurt instead, change both `vercel.json` files to `"fra1"`.
- You get two connection strings. Use the **pooled** one (host contains `-pooler`) as `DATABASE_URL` for the apps, and the **unpooled / direct** one for migrations.

Create the tables once, from your machine (the registration repo owns the migrations):

```bash
cd registration
DATABASE_URL="<direct (unpooled) connection string>" npm run db:migrate
```

### 3. Create the two Vercel projects

Vercel → Add New → Project → import **`tlc_user`**, then do the same for **`tlc_admin`**. Leave Root Directory at the default (`./`); each repo *is* its app.

| | `tlc_user` (registration) | `tlc_admin` (admin) |
|---|---|---|
| Framework | Next.js (auto) | Next.js (auto) |
| Environment variables | `DATABASE_URL` (pooled) · optional `REGISTRATION_CLOSES_AT` | `DATABASE_URL` (pooled) · `ADMIN_USERS` · `SESSION_SECRET` |

Admin secrets:

```bash
cd admin
npm run hash-password          # asks for a password → prints scrypt:<salt>:<hash>
openssl rand -base64 48        # → SESSION_SECRET
```

Set `ADMIN_USERS=you@tkp.org:scrypt:…:…` (comma-separate several people). **Plain-text passwords are rejected on Vercel.**

⚠️ **Scope the production `DATABASE_URL` to the _Production_ environment only.** Otherwise every preview deployment (one per branch or pull request) would read and write real registrations. Give Preview its own database or Neon branch, or leave it unset.

### 4. Domains

Give each project its own domain, for example `register.touchinglivesatchristmas.com` and `admin.<something-not-advertised>`. HTTPS certificates are automatic.

### 5. Turn on the platform protections (Vercel dashboard → project → Firewall)

- **BotID** is already wired in and works on every plan. **Deep Analysis** (Pro plan) gives stronger detection and is recommended for the registration project.
- Keep **Attack Challenge Mode** in mind: one switch challenges all visitors if the form is ever flooded.
- Optionally add a **rate-limit rule** on `POST /register` and `POST /login` as an extra layer in front of the app's own limits.

### 6. Check after the first deploy

- Register once with a real email, then try the same email again: you should see "already registered".
- Sign in to the admin, confirm the registration appears, then delete it.
- `curl -I https://<registration-domain>` should show `strict-transport-security`, `x-frame-options: DENY` and `content-security-policy`.

---

## Is it secure to run publicly?

Yes, with the setup above. What the code already handles:

| Risk | Protection |
|---|---|
| Same person registering twice | Live check + server check + unique index on `lower(email)` (safe even when submissions race) |
| Bots / spam submissions | Vercel BotID on the form's server actions, a hidden honeypot field, per-network rate limits (20 submissions / 10 min) |
| Using the email check to test lists of addresses | Rate-limited (60 / 10 min per network); when over the limit it reveals nothing |
| Admin password guessing | Per-network and per-account limits (10 attempts / 15 min), BotID on sign-in, slow failures, constant-time comparison |
| Leaked environment variables exposing admin passwords | Passwords stored only as scrypt hashes; plain text refused on Vercel |
| Stolen or forged admin sessions | `httpOnly` + `Secure` + `SameSite=Lax` cookie, HS256-signed, 8-hour expiry; every page, action and export re-verifies |
| Cross-site request forgery | Next.js server actions check Origin against Host; the cookie is `SameSite=Lax` |
| Open redirect after login | The `next` parameter only accepts same-site paths |
| Clickjacking, MIME sniffing, downgrade to HTTP | `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `nosniff`, HSTS (2 years) |
| SQL injection | All queries are parameterised through Drizzle; search terms escape `%` and `_` |
| Formula injection in CSV exports | Cells starting with `= + - @` are neutralised |
| Admin being indexed by search engines | `noindex` meta tag + `X-Robots-Tag` header |
| Personal data left on shared or café computers | The form draft expires after 12 hours and is deleted on submit |
| Fake sample data in production | The seed script refuses non-local databases |
| Database connection exhaustion under load | Pooled connection string, small per-instance pool, `attachDatabasePool` for Vercel Fluid compute |

**Not covered by code — decide these as an organisation:**

- **Data protection law.** The form collects contact details and religious information ("born again"), which Nigeria's Data Protection Act 2023 (and GDPR for UK registrants) treats as *sensitive*. Publish a privacy notice, keep the consent checkbox, decide how long to keep the data (for example, delete or anonymise after TLC follow-up ends), and limit who gets admin accounts.
- **Admin accounts are shared-secret logins** (no 2FA). Use long, unique passphrases and remove people when they leave the team; rotating `SESSION_SECRET` signs everyone out immediately. For stronger protection, put the admin behind Vercel's Password Protection or an SSO provider.
- **Backups.** Neon keeps point-in-time history (length depends on plan); export a CSV from the admin after registration closes as an extra copy.
- **Shared networks.** Rate limits are per network (IP). Mobile carriers and church Wi-Fi put many people behind one IP, which is why the limits are generous; if a big centre registers everyone from one place at once, raise the `submit` limit in `src/app/register/actions.ts` (tlc_user).

## Schema changes (the one thing two repos make manual)

Both apps read the same tables, but each repo carries its own `src/db/schema.ts`. **`tlc_user` (registration) is the source of truth and owns the migrations**; `tlc_admin` holds a copy. Likewise `src/lib/protection.ts` is identical in both.

When the schema changes:

```bash
# in registration/ (tlc_user)
#   edit src/db/schema.ts
npm run db:generate                                          # new SQL file in drizzle/
DATABASE_URL="<direct connection string>" npm run db:migrate
git commit -am "schema: …" && git push

# copy it into admin/ (tlc_admin), keeping admin's header comment
cp ../registration/src/db/schema.ts ../admin/src/db/schema.ts   # then restore the "COPY of …" header
cd ../admin && git commit -am "schema: sync from tlc_user" && git push
```

Deploy order for a schema change: **migrate the database first**, then deploy both apps. Locally you can keep using `npm run db:push`.
