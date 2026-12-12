# TLC 2026 — Data protection (Nigeria)

_This file is identical in `tlc_user` (registration), `tlc_orientation` (orientation) and `tlc_admin` (admin). Edit all three if you change it. What each app does is in [PRODUCT.md](PRODUCT.md); how to deploy is in [DEPLOYMENT.md](DEPLOYMENT.md)._

> **Not legal advice.** This is an engineering summary of what the law asks for and what the apps do about it. Before going live, have a **licensed Data Protection Compliance Organisation (DPCO)** or a data-protection lawyer review the privacy notice, the DPIA and TKP's registration status with the NDPC.

**Contents**
1. [The law in one page](#1-the-law-in-one-page)
2. [What personal data TLC holds](#2-what-personal-data-tlc-holds)
3. [What the apps do (built in)](#3-what-the-apps-do-built-in)
4. [What TKP must do (not code)](#4-what-tkp-must-do-not-code)
5. [Procedures](#5-procedures): privacy requests, retention day, a data breach
6. [Settings](#6-settings)
7. [Changing the privacy notice](#7-changing-the-privacy-notice)
8. [Sources](#8-sources)

---

## 1. The law in one page

- **The law:** the **Nigeria Data Protection Act 2023 (NDPA)**. The regulator is the **Nigeria Data Protection Commission (NDPC)**.
- **The detailed rules:** the **General Application and Implementation Directive (GAID) 2025**, issued in March 2025 and in force since 19 September 2025. It replaced the NDPR 2019 and its 2020 Implementation Framework.
- **Who it applies to:** The Kingdom Projects (TKP) is the **data controller**: it decides why and how TLC data is used. Vercel (hosting) and Turso (database) are **data processors**: they store and run things for TKP.
- **Other countries:** registrants in Ghana, CFA countries, the UK and elsewhere may also be covered by their own laws (for example Ghana's Data Protection Act 2012 or the UK GDPR). The measures below cover the same ground.

What the NDPA requires, and where this project answers it:

| Requirement | NDPA | Where it's handled |
|---|---|---|
| Fair, lawful, transparent use; only for stated purposes; no more data than needed; accurate; kept no longer than needed; secure | s.24 | §3 and §4 below |
| A lawful basis for each use (TLC relies on **consent**) | s.25 | Consent boxes on both forms (§3.2) |
| Consent that is freely given, specific, informed, unambiguous, recorded, and as easy to withdraw as to give | s.26 | Unticked boxes, stored time and notice version, withdrawal on the admin Privacy page |
| Tell people who you are, what you collect, why, who gets it, where it goes, how long you keep it and their rights | s.27 | `/privacy` page on both public sites (§3.1) |
| Data protection impact assessment (DPIA) for high-risk processing | s.28 | **TKP to do** (§4) |
| Sensitive data (including **religious beliefs**) needs **explicit consent** or another s.30 ground | s.30 | Faith answers named in the consent text; *Prefer not to say* (§3.3) |
| **Children (under 18)**: consent from a parent or guardian, with a way to check | s.31 | Under-18 flow on registration (§3.4) |
| Data protection officer, for controllers "of major importance" | s.32 | **TKP to decide** (§4) |
| People's rights: access, correction, deletion, restriction, objection, withdrawing consent, portability | s.34–38 | Admin **Privacy** page (§3.6, §5.1) |
| Appropriate security | s.39 | §3.8 |
| Breach: tell the NDPC **within 72 hours** if it risks people's rights, and tell those people if the risk is high | s.40 | **TKP to plan** (§5.3) |
| Sending data outside Nigeria only with adequate protection, or another listed ground such as informed consent | s.41–43 | Disclosed in the notice and the consent text; processors' agreements (§4) |
| Registration with the NDPC and yearly compliance audit returns, for controllers "of major importance" | s.44–45, GAID | **TKP to check** (§4) |

---

## 2. What personal data TLC holds

This is the project's **record of processing**. Keep it up to date when a field is added.

| Data | Collected by | Stored in | Why | Lawful basis | Who can see it | Kept until |
|---|---|---|---|---|---|---|
| Title, name, email, phone, gender, age bracket, profession | registration | `registrations` | Plan TLC per centre; contact the person | Consent | Admins; centre coordinators (via exports) | Retention date |
| **Born again + when** (religious belief: *sensitive*) | registration | `registrations` | Plan counselling and follow-up | **Explicit consent**; optional (*Prefer not to say*) | Admins | Retention date |
| Involvement choices, financial pledge (currency, amount) | registration | `registrations` | Plan volunteers, vehicles and support | Consent | Admins | Retention date |
| "TKP updates" opt-in | registration | `registrations.more_info_tkp` | Send news about other TKP activities | **Separate opt-in** consent | Admins | Until they ask to stop (may be kept after the retention date, see §5.2) |
| Package, centre, city, state, country, contact address, church, additional info | registration | `registrations` | Place the person in a centre | Consent | Admins; centre coordinators | Retention date |
| Under-18 flag; parent/guardian name and phone; when they agreed | registration | `registrations` | NDPA s.31 | Parent/guardian consent | Admins | Retention date |
| Consent time and privacy-notice version | both forms | `consented_at`, `privacy_notice_version` | Proof of consent (s.26) | Needed for compliance | Admins | With the record |
| Orientation: name, email, phone, preferred unit | orientation | `participants` | Confirm attendance; issue the QR pass | Consent | Admins; scanners see **name, unit, pass code only** | Retention date |
| Confirmation and accreditation times, and which staff email did each | admin | `participants` | Run orientation and outreach day | Consent (part of taking part) | Admins | Retention date |
| Staff accounts: email, name, role, password **hash**, sign-in times, browser name | admin | `admin_users`, `admin_sessions` | Secure access to the admin | Needed to run the service | Owners | Remove accounts after TLC (Team page); sessions expire after 4 h |
| Hashed network address / email (rate limiting) | all three | `rate_limits` | Stop abuse | Needed to run the service | Nobody (one-way hashed) | Deleted after about a day |
| Unsubmitted registration draft | registration | the person's own browser (`localStorage`) | Don't lose answers on reload | Their own device | Only them | 12 hours, or until submitted |
| Server logs (errors, `[audit]` lines with staff emails) | all three | Vercel | Fix faults; accountability | Needed to run the service | Vercel project members | Vercel's log retention (short on Hobby) |

**Not collected:** no advertising or tracking cookies, no analytics, no location, no photos, no ID numbers. The only cookie is the admin's sign-in cookie.

**Processors and where the data is:**

| Processor | Role | Location |
|---|---|---|
| Vercel Inc. | Hosting and functions (`vercel.json` pins functions to `lhr1`, London); bot check (BotID) | United Kingdom; global CDN for static pages; US company |
| Turso (ChiselStrike Inc.) | The database | The location chosen when the database was created (the production database is in the United States) |

If you move the database or change providers, update this table, the privacy notice (§7) and the region note in DEPLOYMENT.md.

---

## 3. What the apps do (built in)

### 3.1 Privacy notice

- **Where:** `/privacy` on the registration and orientation sites. One notice covers registration, orientation and accreditation.
  - Code: `src/app/privacy/page.tsx`, identical in both repos.
  - Settings: `src/lib/privacy.ts`.
- **Links to it:** every public page's footer, and the consent text on both forms (which opens it in a new tab, so a half-filled form isn't lost).
- **What it says:** who TKP is and how to contact it, what is collected, why and on what basis, children, who can see it, where it's stored, how long it's kept (the date comes from `DATA_RETENTION_UNTIL`), people's rights and how to complain to the NDPC, security and breach notification.
- **Production check:** a production deploy **fails** unless `PRIVACY_CONTACT_EMAIL` is set (`scripts/vercel-migrate.mjs`), so the public notice can never go live without a contact address.

### 3.2 Consent

- **Registration, step 4 (Review):** one required, unticked box. It names the faith answers, storage outside Nigeria and the privacy notice. It also covers registering someone else: the person filling in the form confirms that person agreed.
- **TKP news:** a **separate**, optional box in step 2 (*Faith & service*), never bundled with the required one.
- **Orientation form:** one required, unticked box, covering use for attendance, the QR pass, accreditation and storage abroad. It also asks under-18s to confirm a parent or guardian agreed.
- **Enforced on the server**, not just in the browser: the shared validation in `src/lib/validation.ts` refuses a submission without it.
- **Proof of consent:** each record stores `consented_at` and `privacy_notice_version`.
  - **Before this change:** registrations and attendees from before the notice have no consent record. The admin shows *"No record: submitted before the privacy notice"*, and the Privacy page counts them.
  - **Returning attendees:** someone from before the notice who submits the orientation form again (ticking the box) gets their consent recorded.
- **Withdrawing consent:** the person contacts TKP, and an admin deletes their data on the Privacy page (§5.1).

### 3.3 Sensitive data (faith)

- *Are you born again?* now has **Prefer not to say**, so nobody has to disclose their faith to take part.
- The consent text says explicitly that it covers "my answers about my faith". That is the **explicit consent** s.30 asks for.
- **Who sees it:** faith answers appear only on admin pages and in the registrations CSV, never to scanners or on public pages.

### 3.4 Children

The registration age brackets are *Below 16*, *16 – 21*, and older brackets.

- ***Below 16*** always counts as under 18.
- ***16 – 21*** asks **"Are you under 18?"**.
- **For an under-18, the form also needs:**
  - the parent or guardian's **name and phone** (step 1);
  - a second box in step 4: *"I am the parent or guardian named above (or they have given permission), and I agree…"*.
- **Stored:** `is_minor`, `guardian_name`, `guardian_phone` and `guardian_consented_at`.
- **Admin:** the registration page shows *Under 18*, the guardian and when they agreed.
- **Existing records:** the migration marked earlier *Below 16* registrations as `is_minor`. They have **no** guardian agreement recorded, and the Privacy page warns about them.

> **Verification** (s.31 asks for "appropriate mechanisms"): the form records *who* agreed; it can't prove it. The organisation's check is to **call the guardian's number** before an under-18 takes part (centre coordinators can do this from the registrations export). Do this at least for *Below 16* registrants.

Orientation doesn't ask for age. Its consent text asks under-18s to confirm a parent or guardian agreed. Centre coordinators should know which of their attendees registered as minors.

### 3.5 Data minimisation and access control

- **Scanners** see only name, preferred unit and pass code (`/accredit`). They can't open registrations, orientation lists, exports or the Privacy page.
- **Admins** see everything except the Team page. **Owners** (`ADMIN_USERS`) also manage accounts and run the end-of-retention deletion.
- **No QR or pass code** is shown, or exported, until staff confirm someone at orientation.
- **Pass links** use an unguessable 128-bit token, and pass pages aren't indexed by search engines.
- **No tracking:** no analytics or advertising cookies. Rate limits store only one-way hashes, cleaned up daily.

### 3.6 People's rights: the admin **Privacy** page (`/privacy`)

For admins and owners.

1. **Search** an email address. It finds the person's registration and orientation records, case-insensitively, with their consent status and under-18 status.
2. **Copy of their data** (access and portability): **Download (JSON)** gives every stored field in a machine-readable file to send to them. The pass-link secret is left out, because it is a credential, not information about them.
3. **Delete / withdraw consent** (erasure): removes the registration and the attendance record in one step. Any QR pass stops working.
4. **Correct something:** there's no edit screen yet ([roadmap](PRODUCT.md#8-roadmap)). Delete the record and ask the person to submit again, or have the developer correct it in the database.
5. Every registration and attendee page has a link to the Privacy page, pre-filled with that person's email.

### 3.7 Retention

- **The date:** `DATA_RETENTION_UNTIL` (default **2027-06-30**, about six months after the outreach). The public notice shows it, and the admin enforces it.
- **Before the date:** the admin Privacy page shows the date, the days left and what is held. Nothing can be bulk-deleted.
- **After the date:**
  - owners see a banner on the Overview;
  - the Privacy page offers **Delete all registrations and attendees**, after typing `DELETE TLC 2026 DATA`;
  - admin accounts are kept, so remove them on the Team page.
- **Housekeeping that already happens:** expired sessions are deleted on every sign-in, and rate-limit rows after about a day.

### 3.8 Security

These measures are described in full in [DEPLOYMENT.md → Is it secure to run publicly?](DEPLOYMENT.md#is-it-secure-to-run-publicly):
- HTTPS everywhere (HSTS), strict security headers and CSP;
- bot protection, rate limits and honeypots on public forms;
- individual admin accounts, with scrypt-hashed passwords, 4-hour server-checked sessions and at most 7 browsers per account;
- role checks on every page, action and export;
- parameterised SQL;
- CSV formula-injection protection;
- separate Production and Preview databases.

**Logs:**
- **No personal data in error logs.** Database errors include the values being written (names, emails, faith answers), so the public apps log only the error's first line (`src/lib/log.ts`).
- **Accountability trail:** the admin writes `[audit]` lines for:
  - sign-ins, confirmations and accreditations, deletions, and CSV exports (with row counts);
  - privacy-request exports and deletions (which name no data subject);
  - account changes.

---

## 4. What TKP must do (not code)

Tick these before going live, and keep the evidence (documents, emails, dates) in one shared folder.

| # | Task | Why | Done |
|---|---|---|---|
| D1 | **Name a responsible person** (DPO or privacy lead) and create a monitored inbox, e.g. `privacy@<tkp domain>`. Set it as `PRIVACY_CONTACT_EMAIL` in the registration and orientation Vercel projects. Optionally set `PRIVACY_POSTAL_ADDRESS`. | s.27, s.32; deploys fail without it | ☐ |
| D2 | **Check whether TKP is a "data controller of major importance" (DCMI).** The NDPC's guidance counts organisations processing data of **more than 200 people in six months**, in three tiers (ordinary, extra-high, ultra-high). TLC already holds more than 200 registrations. If TKP qualifies: **register with the NDPC**, pay the tier's fee, designate a DPO, and file yearly **Compliance Audit Returns** through a licensed DPCO (for the higher tiers, by 31 March). Fees and tiers have changed over time, so confirm the current figures with the NDPC or a DPCO. | s.44–45; GAID | ☐ |
| D3 | **Do a DPIA** (data protection impact assessment) before going live. The processing includes religious beliefs and children, the two clearest high-risk signals. Use §2 as the data map; record the risks (e.g. leaked exports, a shared admin password, minors registering alone) and the measures in §3. A DPCO can supply a template. | s.28 | ☐ |
| D4 | **Processor agreements.** Accept or download Vercel's and Turso's data processing agreements (DPAs) and keep copies. Note where each stores data (§2). They are TKP's evidence of safeguards for sending data abroad. | s.29, s.41–43 | ☐ |
| D5 | **Admin access policy.** Give admin accounts only to people who need them. Use scanner accounts for outreach-day volunteers. Remove people on the Team page when they're done. Use long, unique passwords; never share accounts. | s.24, s.39 | ☐ |
| D6 | **CSV export rules.** Exports are full copies of personal data. Keep them only on TKP devices, never in public or WhatsApp groups. Send centre coordinators only their own centre's rows (filter by centre before exporting). Delete exports when finished. | s.24, s.39 | ☐ |
| D7 | **Brief the team.** Explain to admins, centre coordinators and orientation staff what the data is for, who may see it, not to screenshot or forward it, and what to do with a privacy request or a suspected breach (§5). | s.24, s.39 | ☐ |
| D8 | **Records from before the notice.** People who registered or attended before 12 Dec 2026 never saw the notice (the Privacy page counts them). Email them a short message linking to `/privacy`, offering deletion. For *Below 16* registrants, contact the parent or guardian. Otherwise delete those records. | s.26, s.27, s.31 | ☐ |
| D9 | **Guardian checks.** Before outreach day, centre coordinators call the guardian of each under-18 registrant (at least the *Below 16* ones) and note that it's done. | s.31 | ☐ |
| D10 | **Request log.** Keep a simple spreadsheet of privacy requests: date received, who, what they asked, how you checked it was them, what you did, date answered. Vercel keeps logs only briefly, so the `[audit]` lines are not a record. | s.24 accountability | ☐ |
| D11 | **Breach plan.** Agree who leads (D1), who can rotate credentials (the developer), and who contacts the NDPC (§5.3). Save the NDPC's contact details. | s.40 | ☐ |
| D12 | **Retention day.** Put `DATA_RETENTION_UNTIL` (default 30 June 2027) in the calendar of an owner, and follow §5.2. | s.24 | ☐ |
| D13 | **Turso token.** Keep it only in Vercel. Rotate it if anyone who had it leaves, or if it leaks (DEPLOYMENT.md). | s.39 | ☐ |
| D14 | **Legal review.** Have a DPCO or lawyer read `/privacy` and this file, and adjust the wording. Any change → §7. | — | ☐ |

---

## 5. Procedures

### 5.1 Someone asks about their data

The request can come by email, phone or through a centre coordinator. **Answer within one month.**

1. **Log it** (D10).
2. **Check it's really them.**
   - The simplest check: reply to the email address on the record, or call the phone number on the record.
   - Never send data to a different address than the one on the record without stronger proof.
3. Admin → **Privacy** → search their email.
4. Then, depending on the request:
   - **"What do you have on me?" / "Send me my data"**: **Download (JSON)**, then email the file to them.
   - **"Delete me" / "I withdraw my consent" / "I'm not coming any more"**: **Delete all their data**. Tell them it's done.
   - **"Fix my details"**: delete, then ask them to submit the form again (the email is freed). Or ask the developer to correct the record.
   - **"Stop sending me TKP news"**: remove them from your mailing tool. If the record still exists, note it in the request log.
   - **"Stop using my data, but don't delete it"** (restriction or objection): there's no "paused" state. Discuss with them; usually deletion is what they want.
5. **Log the date answered.**

### 5.2 Retention day (`DATA_RETENTION_UNTIL`)

1. **Before the date:** export anything TKP may lawfully keep. The main case is the **TKP-updates list**:
   - Admin → Registrations → filter by involvement → "Wants TKP updates" → **Export**.
   - Keep only name, email and phone, in the mailing tool, with an unsubscribe link.
   - Delete the CSV afterwards.
   - Optionally note anonymous totals for planning next year: Overview figures, not names.
2. **On or after the date**, an owner: Admin → **Privacy** → type `DELETE TLC 2026 DATA` → **Delete all registrations and attendees**.
3. **Team page:** remove admin and scanner accounts that are no longer needed.
4. **Delete old exports and backups** that hold TLC 2026 personal data: laptops, email attachments, Turso `.dump` files.
5. **Turso** keeps point-in-time history for a while, depending on the plan. It expires on its own; note the date in the request log.
6. **Next year:** decide a new retention date, set `DATA_RETENTION_UNTIL` in all three Vercel projects and update the notice (§7).

### 5.3 A data breach

Examples: a leaked export, a lost phone signed in to the admin, a leaked Turso token, an admin account used by someone else.

1. **Contain it, at once.**
   - **Signed-in phone or laptop lost:** Team → **Sign out everywhere** for the account, or **Remove** it.
   - **Password known to someone else:** **Reset password**.
   - **Turso token leaked:** `turso db tokens invalidate tlc`, create a new token, and update all three Vercel projects.
   - **Many sessions suspect:** rotate `SESSION_SECRET` in the admin project, which signs everyone out.
2. **Assess** what data, how many people, whether it includes faith answers or children, and whether it is likely to harm anyone.
3. **Tell the NDPC within 72 hours** of becoming aware, if the breach is likely to put people's rights at risk.
   - **Include:** what happened, the data and people affected, the likely consequences, what you've done, and a contact.
   - **Not everything known yet?** Report what you know and follow up.
4. **Tell the people affected** without delay if the risk to them is high. Include what happened, what they should watch for and who to contact.
5. **Record** the breach, your assessment and your decisions, even if you decide not to notify.

---

## 6. Settings

| Variable | Projects | Required | Default | What it does |
|---|---|---|---|---|
| `PRIVACY_CONTACT_EMAIL` | registration, orientation | **Yes on Production** (the build fails without it) | — (locally: "the TLC team through your centre coordinator") | The privacy inbox shown on `/privacy` |
| `PRIVACY_POSTAL_ADDRESS` | registration, orientation | No | — | Postal address shown on `/privacy` |
| `DATA_RETENTION_UNTIL` | **all three** (same value) | No | `2027-06-30` | Deletion date: shown in the notice, enforced by the admin Privacy page |

These are read at build time for the public notice, so **redeploy after changing them**. In code:
- **Registration and orientation:** `src/lib/privacy.ts`, which holds `PRIVACY_NOTICE_VERSION`, `CONTROLLER`, the contact and the retention date.
- **Admin:** `src/lib/retention.ts`.

---

## 7. Changing the privacy notice

1. Edit `src/app/privacy/page.tsx` in **both** registration and orientation (the file is identical).
2. If the meaning changed (new data, new purpose, new provider or location, new retention date), set `PRIVACY_NOTICE_VERSION` in `src/lib/privacy.ts` (both repos) to today's date.
   - **Effect:** new consents record the new version. Admin pages show which version each person agreed to.
3. If the change needs people's agreement (a new purpose, or new sensitive data), email existing registrants about it. Don't assume their old consent covers it.
4. Update §2 of this file and the consent wording on the forms if they no longer match.

---

## 8. Sources

- Nigeria Data Protection Act 2023, and the NDPC: <https://ndpc.gov.ng>
- NDPA General Application and Implementation Directive (GAID) 2025 (NDPC PDF): <https://ndpc.gov.ng/wp-content/uploads/2025/07/NDP-ACT-GAID-2025-MARCH-20TH.pdf>
- DLA Piper, *Data protection laws of the world: Nigeria*: <https://www.dlapiperdataprotection.com/index.html?c=NG&t=law>
- DLA Piper, *Nigeria: NDPC issues GAID, key compliance insights* (2025): <https://privacymatters.dlapiper.com/2025/06/nigeria-ndpc-issues-gaid-key-compliance-insights/>
- KPMG Nigeria, *Review of the NDPA GAID 2025*: <https://assets.kpmg.com/content/dam/kpmg/ng/pdf/2025/05/Review%20of%20the%20NDPA%20General%20Application%20and%20Implementation%20Directive%20GAID%202025.pdf>
- Mondaq, *Data protection compliance in Nigeria: audit return obligations for 2026*: <https://www.mondaq.com/nigeria/data-protection/1736914/data-protection-compliance-in-nigeria-audit-return-obligations-for-2026>
- NDPC, *Registration of data controllers and processors of major importance*: <https://ndpc.gov.ng/Files/registration.pdf>
