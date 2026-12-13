# TLC 2026 — Product guide, user flows & test checklist

_This file is identical in `tlc_user` (registration), `tlc_orientation` (orientation) and `tlc_admin` (admin). Edit all three if you change it. How to deploy is in [DEPLOYMENT.md](DEPLOYMENT.md); privacy, consent and data retention (Nigeria Data Protection Act 2023) are in [DATA-PROTECTION.md](DATA-PROTECTION.md); how each app is built is in its README._

**Contents**
1. [The TLC journey](#1-the-tlc-journey)
2. [The three apps](#2-the-three-apps)
3. [How the data fits together](#3-how-the-data-fits-together)
4. [Public side: user flows and actions](#4-public-side-user-flows-and-actions)
5. [Admin side: user flows and actions](#5-admin-side-user-flows-and-actions)
6. [Setting up for testing](#6-setting-up-for-testing)
7. [Test checklist](#7-test-checklist)
8. [Roadmap](#8-roadmap)

---

## 1. The TLC journey

How TLC worked by hand, and which app now handles each stage:

| Stage | Manual process | Now handled by |
|---|---|---|
| 1. Register | A registration form is sent out. | **Registration site** (`registration/`): people register online, once per email. |
| 2. Invite to orientation | An orientation date is scheduled and an SMS is sent to people who registered. | **Not built yet** (see the [roadmap](#8-roadmap)). Use the admin's CSV export of phone numbers with your SMS tool. |
| 3. Attend orientation | People who come are recorded; they count as "99% going", so plans can be made for them and their axis. | **Orientation site** (`orientation/`) + **Admin → Confirm attendance**: attendees fill in the form on their phones; an orientation staff member (admin) confirms each person is physically there, and only then does the **QR pass** appear (the stakeholders' "Option A"). |
| 4. Outreach day | Participants are accredited, then go to their axis to preach. | **Admin → Accreditation** (`admin/`): volunteers scan each QR pass; each pass is accepted once. |
| Throughout | Spreadsheets. | **Admin dashboard**: analytics, search, each person's details, CSV exports. |
| Throughout | — | **Privacy** (NDPA 2023): a privacy notice on both public sites, recorded consent on both forms, a parent/guardian's agreement for under-18s, and the admin's **Privacy** page for people's requests and deleting everything after the retention date. See [DATA-PROTECTION.md](DATA-PROTECTION.md). |
| After TLC | — | **Admin → Privacy**: an owner deletes all registrations and attendees after `DATA_RETENTION_UNTIL` (default 30 June 2027). |

```
 Registration site      Orientation site          Admin (Confirm)           Admin (Accreditation)
 ─────────────────      ────────────────          ───────────────           ─────────────────────
 register online  ──►  fill in form at venue ──►  staff confirm present ──►  scan QR on outreach day
 (TLC26-XXXXXX ref)     ("Waiting…" screen)        (QR pass appears)          ("Accredited ✓")
                         └──────────── Admin dashboard: analytics · search · export ───────────┘
```

---

## 2. The three apps

| Folder | Repository | Who uses it | Local URL | What it does |
|---|---|---|---|---|
| `registration/` | [`tlc_user`](https://github.com/Deyems/tlc_user) | The public | http://localhost:3000 | Landing page and a 4-step registration form: personal details (with a parent/guardian for under-18s), faith and how they will serve, centre and location, then review and **consent**. One registration per email. Issues a reference such as `TLC26-7XC25V`. Privacy notice at `/privacy`. |
| `orientation/` | [`tlc_orientation`](https://github.com/Deyems/tlc_orientation) | People at orientation | http://localhost:3002 | One short form (name, phone, email, optional unit, **consent**). After it, a "Waiting for confirmation" screen; once staff confirm the person in the admin, the same page turns into their **QR pass**. Lost passes are recovered with email + phone. Privacy notice at `/privacy`. |
| `admin/` | [`tlc_admin`](https://github.com/Deyems/tlc_admin) | TLC team (admins), outreach-day volunteers (scanners) | http://localhost:3001 | Sign-in, an overview dashboard, the registration list and detail pages, the orientation list, stats and detail pages, the **Confirm attendance** queue for orientation staff, CSV exports, the **QR accreditation scanner**, the **Privacy** page (people's data requests, retention), and Team / Account pages. |

All three are Next.js 16 apps, deployed as three separate Vercel projects on the free tier. They share **one SQLite database**: `tlc.db` in the workspace folder locally, and Turso in production.

---

## 3. How the data fits together

| Table | Written by | Read by | One row = |
|---|---|---|---|
| `registrations` | registration site; admin (deletes) | admin | one registered person (unique email); `consented_at` + `privacy_notice_version` = when they agreed to which privacy notice; `is_minor` + guardian fields for under-18s |
| `participants` | orientation site; admin (confirmation, accreditation, deletes) | admin; orientation (pass page) | one person who filled in the orientation form (unique email); `confirmed_at` set = staff confirmed they were there; `consented_at` + `privacy_notice_version` as above |
| `admin_users`, `admin_sessions` | admin | admin | a team account (admin or scanner) / one signed-in browser |
| `rate_limits` | all three | all three | an abuse-protection counter (hashed, deleted after about a day) |

- **Consent records:** rows created before the privacy notice (12 Dec 2026) have no `consented_at`. The admin shows them as *"No record: submitted before the privacy notice"*. The full list of personal data, why it's held and for how long is in [DATA-PROTECTION.md §2](DATA-PROTECTION.md#2-what-personal-data-tlc-holds).

- **The link between the two is the email address.**
  - The admin's attendee page shows the matching registration, if the same email was used.
  - Nothing *requires* an orientation attendee to have registered first (see the [roadmap](#8-roadmap)).
- **Identifiers people will see:**

  | Identifier | Example | Where it comes from |
  |---|---|---|
  | Registration reference | `TLC26-7XC25V` | Shown after registering |
  | Pass code | `TLC-7KQ4-M2XP` | Under the QR on the pass; this is what the QR encodes. Shown only once staff have confirmed the person |
  | Pass link | `/pass/<22 random characters>` | The participant's private link to their pass |

---

## 4. Public side: user flows and actions

### 4.1 Register for TLC (registration site)

1. Open `/`. The landing page shows the closing date, the three packages (Macro, Midi, Mini) and "How registration works". Press **Register now**.
2. **Step 1 – About you:** title, full name ★ (first and last name), email ★, phone ★, gender ★, age bracket ★ and profession.
   - When you leave the email field, it is checked. A ✓ means the email is free; *"This email is already registered for TLC 2026."* means it is taken.
   - **Under 18:** choosing *16 – 21* asks **"Are you under 18?"** ★. *Below 16*, or *Yes*, shows a **Parent or guardian** box: their full name ★ and phone ★ (*"Because you're under 18, a parent or guardian must agree to this registration. We may call them to confirm."*).
3. **Step 2 – Faith & service:** born again ★ (*Yes*, *No*, *Not sure* or **Prefer not to say**; "When?" appears only for Yes), then any of six involvement options:
   - going on the outreach, offering a vehicle, counselling, follow-up, TKP updates (the **only** way someone agrees to receive TKP news);
   - financial support, which asks for a currency ★ and an amount ★.
4. **Step 3 – Centre & location:**
   - Package ★.
   - TLC centre ★: a searchable list. Choosing *"My center not found"* asks you to name your centre.
   - City ★, state/region ★, country ★ (searchable), contact address ★, church ★ and additional information.
5. **Step 4 – Review:** every answer, with **Edit** for each section, then the agreement boxes. Neither is ticked to begin with.
   - **Consent ★:** *"I confirm these details are correct, and I agree to The Kingdom Projects using them, including my answers about my faith, to organise TLC 2026 and storing them with its providers outside Nigeria, as explained in the privacy notice. If I'm registering someone else, they have agreed to this."* The **privacy notice** link opens in a new tab.
   - **Under-18s also ★:** *"I am the parent or guardian named above (or they have given permission), and I agree…"*.
   - Press **Submit registration**. Missing boxes show *"Please tick this box to agree and continue"* / *"A parent or guardian must agree before someone under 18 can register"*.
6. **Success:** *"You're registered, <name>!"* with the reference, plus **Copy**, **Register someone else** and **Back to home**.

**Rules people will notice:**
- **When errors appear:** only on **Continue**, not when you leave a field. Once shown, an error clears as soon as you fix it.
- **Draft saving:** answers are saved on the device as you type. Reloading restores them (*"We restored the answers you started earlier on this device."*, with **Start over**). The draft expires after 12 hours and is deleted on submit. The agreement boxes are never saved: they must be ticked again.
- **What is stored with the registration:** when the boxes were ticked and the privacy-notice version (`2026-12-12`), plus `is_minor` and the guardian's details for under-18s.
- **Deadline:** after `REGISTRATION_CLOSES_AT` (default 18 Dec 2026, 23:59 WAT), `/register` shows *"Registration has closed"* and submissions are refused.

### 4.2 Mark orientation attendance (orientation site)

1. At the venue, open the orientation site on your phone (share its link or a QR poster of it).
2. Fill in full name ★, phone ★ and email ★. Optionally pick a **unit**: Welfare, Children, Medical, Prayer, Counselling or *No preference*. If the team set a **venue code**, enter it ★.
   - Tick the **consent** box ★ (unticked to begin with): *"I agree to The Kingdom Projects using these details to confirm my attendance, issue my QR pass and accredit me on outreach day, and storing them with its providers outside Nigeria, as explained in the privacy notice. If I'm under 18, my parent or guardian has agreed too."*
3. Press **Mark my attendance**. You land on a **waiting screen**:
   - the banner *"Thanks, <name>! Your details are in."*;
   - your name and unit, and **Waiting for confirmation**: *"Show this screen to an orientation staff member…"*;
   - no QR and no pass code yet. The page checks for confirmation every 5 seconds (*"Checking for confirmation…"*), pauses while the screen is off, and after 30 minutes shows a **Check now** button instead.
4. Show the screen to a staff member. They find you in the admin's **Confirm attendance** queue and press **Confirm**.
5. Within a few seconds the same page turns into your **pass**:
   - the banner *"You're confirmed, <name>!"*;
   - the **QR code**, and the **pass code** printed under it.
6. Save it with **Save pass image** (on phones this opens the share sheet: Save to Photos or WhatsApp), **Save link**, or a screenshot.

**Rules:**
- **One attendance per email.**
- **Submitting again** with the same email **and** the same phone (in any format: `0803…` = `+234 803…`) reopens your original page, with *"Welcome back"*: the pass if you're confirmed, or *"…You're still waiting for a staff member to confirm you"*.
- **Closing the waiting screen** is fine: **Find my pass** (or submitting again) brings it back.
- **Same email, different phone:** refused, with *"This email has already been used to mark attendance with a different phone number…"*.
- **Someone who marked attendance before the privacy notice existed** and submits again (ticking the box) gets their consent recorded.

### 4.3 Find my pass (orientation site)

1. **Find my pass** (top-right of the home page, or `/find`).
2. Enter the email and phone used at orientation, then press **Show my pass**.
3. The result is your pass (or the waiting screen, if staff haven't confirmed you yet), or *"We couldn't find a pass with that email and phone number…"*. The same message is used whether the email or the phone is wrong.

### 4.4 Outreach day (participant)

Show the QR pass (image, link or screenshot) at the accreditation point. If the QR won't scan, read out the **pass code**. If you've lost everything, the volunteer can find you by name or phone. After accreditation, your pass page shows *"Accredited <time>"*.

### 4.5 Privacy notice (both public sites)

- `/privacy`, linked from every page's footer and from the consent text on both forms. One notice covers registration, orientation and accreditation.
- **What it says:**
  - who TKP is and the privacy contact (`PRIVACY_CONTACT_EMAIL`);
  - what is collected, why and on what basis (consent; explicit consent for faith answers);
  - children, who can see the data, and that it is stored outside Nigeria;
  - the deletion date (`DATA_RETENTION_UNTIL`);
  - people's rights, how to complain to the NDPC, and security;
  - the notice's version and date.
- Wording, settings and how to change it: [DATA-PROTECTION.md](DATA-PROTECTION.md#7-changing-the-privacy-notice).

### 4.6 Every public action at a glance

| # | Action | Where | What happens |
|---|---|---|---|
| P1 | Start registration | Registration `/` → Register now | Opens the 4-step form |
| P2 | Check email availability | Registration step 1, leaving the email field | ✓, or "already registered" |
| P3 | Move between steps | Continue / Back / Edit | Validates the current step before moving on |
| P4 | Pledge support | Step 2 → financial support | Currency and amount become required |
| P5 | Centre not in list | Step 3 → "My center not found" | Asks which centre/city |
| P6 | Submit registration | Step 4 | Reference issued; the email can't be used again |
| P7 | Resume a draft | Reopen `/register` within 12 hours | Answers restored; **Start over** clears them |
| P8 | Mark attendance | Orientation `/` | Waiting screen; no QR until staff confirm |
| P8a | Wait for confirmation | Waiting screen, shown to staff | Turns into the QR pass on its own after **Confirm** |
| P9 | Re-open own pass | Orientation `/` again (same email + phone) or `/find` | The same pass (or waiting screen), not a new one |
| P10 | Save the pass | Pass page → Save pass image / Save link | PNG pass card / shareable link |
| P11 | Read the privacy notice | Footer, or the link in either form's consent text | `/privacy` (opens in a new tab from the forms) |
| P12 | Register someone under 18 | Step 1: *Below 16*, or *16 – 21* → under 18 = Yes | Guardian name + phone, and a second agreement box in step 4 |
| P13 | Agree to the privacy notice | Registration step 4 / orientation form | Required; time and notice version stored with the record |

---

## 5. Admin side: user flows and actions

### 5.1 Roles

| Role | Created with | Can do |
|---|---|---|
| **Owner** | `ADMIN_USERS` env var in Vercel (hash with `npm run hash-password`) | Everything below, plus the **Team** page (add, reset, remove accounts) and the **end-of-retention deletion** on the Privacy page. Keep to 1–3 trusted people. |
| **Admin** | An owner, on the **Team** page | Everything below except Team and the end-of-retention deletion, including **confirming orientation attendance** and **privacy requests** (copy or delete one person's data) |
| **Scanner** (outreach-day volunteer) | An owner, on the **Team** page (or `SCANNER_USERS` env var) | **Only** the Accreditation page. Sees name, unit and pass code; never emails, phones or registration data. Can't confirm orientation attendance. |

There is no sign-up page. Owners are set in Vercel; everyone else is added by an owner in the app, with no redeploy and no fixed limit (20+ accounts is fine). Passwords are only ever stored as scrypt hashes.

### 5.2 Sign in / sign out

- Open the admin. You are sent to `/login`. Enter your email and password; the **eye** button shows what you typed.
  - **Admins** land on the Overview.
  - **Scanners** land on Accreditation.
- A wrong password shows *"Incorrect email or password."*
- After 10 attempts in 15 minutes (per network or per account), sign-in is blocked with *"Too many sign-in attempts…"*, even if the password is right.
- A session lasts **4 hours** from sign-in, then you sign in again.
- One account can be signed in on at most **7 browsers**. Signing in on an 8th signs out the oldest, which then sees *"Your session ended. Please sign in again."*
- **Sign out** is at the bottom of the sidebar (top bar on phones).

### 5.3 Overview (`/`) — registrations analytics

- **Tiles:**
  - registrations, with the change vs the previous period;
  - going on outreach, vehicles offered, counsellors, follow-up volunteers and financial pledges, each with its % of registrants.
- **Charts:**
  - registrations per day (hover for values; *View as table*);
  - pledged support per currency, plus the number of centres and countries;
  - top centres and countries;
  - age bracket, package, gender and born again.
- **Filters:** period (7 days / 30 days / all time), centre and country. **Export CSV** downloads the filtered registrations.
- **Owners only, after the retention date:** a banner pointing to **Privacy** to delete TLC 2026 data.

### 5.4 Registrations (`/registrations`)

- The table is newest first, 25 per page.
- **Search** across name, email, phone and reference.
- **Filters:** centre, country, package, gender, age and involvement.
- **Export filtered / all to CSV.** The CSV includes *Agreed to privacy notice (UTC)*, the notice version, *Under 18* and the parent/guardian columns. Each export is written to the logs as an `[audit]` line with the row count.
- **Click a row** to see everything the person submitted, with **Email**, **Call** and **Delete**.
  - Delete asks for confirmation. Afterwards that email can register again.
  - **Consent & privacy** section:
    - when they agreed and to which notice version (or *"No record: registered before the privacy notice"*);
    - whether they opted in to TKP updates;
    - for under-18s, the parent/guardian and when they agreed;
    - a link to this person's **privacy request** on the Privacy page.

### 5.5 Orientation (`/orientation`) — the "expected on outreach day" list

- **Tiles:** awaiting confirmation (and how many submitted the form), confirmed at orientation (= have a QR pass, expected on outreach day), accredited (% of confirmed), chose a unit.
- **Charts:** preferred unit (confirmed attendees), forms submitted by day, accreditation by hour.
- **Buttons:** **Confirm attendance** (with the number waiting) and **Open scanner**.
- **Table:** search by name, email, phone or pass code; filters for unit, **status** (awaiting confirmation / confirmed, not yet accredited / accredited) and day; **Export to CSV** (adds *Confirmed at*, *Confirmed by* and *Agreed to privacy notice*; no pass code for people still waiting).
- **Click a row** to open the attendee's page:
  - their details, the pass code once confirmed, and when they agreed to the privacy notice (with a link to their **privacy request**);
  - **Status**: awaiting confirmation, or confirmed (when and by whom), then outreach-day accreditation;
  - **Confirm attendance** (while waiting), **Accredit now** and **Undo confirmation** (confirmed, not accredited), **Undo accreditation** (accredited), and **Delete** (their QR stops working and their email is freed);
  - their **TLC 2026 registration** (reference, centre and package, linked), if the same email registered.

### 5.6 Confirm attendance (`/orientation/confirm`) — at the orientation venue

The step that turns a submitted form into a QR pass. Admins only (scanner accounts can't open it).

1. Open **Confirm attendance** in the sidebar, on a phone or laptop at the venue.
2. **Waiting** lists everyone who submitted the form and isn't confirmed yet, newest first: name, phone, email, unit and *"sent 2 min ago"*. New submissions appear on their own (the list re-checks every 5 seconds).
3. The participant shows you their *"Waiting for confirmation"* screen. Find them (usually at the top, or **Search** by name, email or phone) and press **Confirm** only when you can see they're there.
4. Their phone turns into the QR pass within a few seconds. They move to **Recently confirmed**, with who confirmed them and their pass code.
5. Tapped the wrong person? **Undo** in Recently confirmed (or on their attendee page). Their pass stops working until they're confirmed again. Not possible once they've been accredited.

### 5.7 Accreditation (`/accredit`) — outreach-day scanner

1. Press **Start camera** and allow camera access. Use the back camera; **Switch** changes cameras and **Stop** turns the camera off.
2. Hold a QR pass inside the frame. The result appears at once, with a beep and vibration:

   | Result | Colour | What it shows |
   |---|---|---|
   | **Accredited** | green | name, unit, code, and **Undo** |
   | **Already accredited** | amber | when and by whom (possible pass sharing: check the name) |
   | **Not confirmed at orientation** | red | name and unit: they filled in the form but no staff member confirmed them, so the pass isn't valid. Refer them to the planning team |
   | **Pass not found** | red | the code that didn't match |

3. Holding the same QR in view doesn't count twice. The **Accredited so far: N of M** counter updates live (M = everyone confirmed at orientation).
4. No QR?
   - **Enter pass code**: forgiving of case, missing dashes, and O/0 or I/L/1 mix-ups.
   - **No QR? Search**: by name, phone or email, then **Accredit** on the right person. People never confirmed at orientation are marked *Not confirmed*, with no Accredit button.

### 5.8 Your account (`/account`) — admins and owners

- **Signed-in browsers**: each browser you're signed in on ("Chrome on macOS"), when it signed in and when it ends; "This browser" marks the current one.
  - **Sign out** a single other browser, or **Sign out all other browsers** (e.g. after using a shared computer).
- **Password**:
  - Team accounts change their own: current password, new (12+ characters), repeat. Your other browsers are signed out.
  - Owners are told their password lives in `ADMIN_USERS` in Vercel.

### 5.9 Team (`/team`) — owners only

1. **Add an account**: name, email, role (**Admin** or **Scanner**) and a password. Type one or press **Generate** (e.g. `hT7k-Xm3p-…`); the eye button shows it.
2. The sign-in details are shown **once** with **Copy details**. Pass them on privately; they can change the password on their Account page.
3. The **Accounts** table lists everyone: Owner / Admin / Scanner, who added them, last sign-in, and signed-in browsers (n / 7).
4. Per account:
   - **Reset password**: sets a new one (shown once) and signs them out everywhere.
   - **Sign out everywhere**: ends all their sessions (for a lost phone).
   - **Remove**: deletes the account and signs them out at once.
   - Accounts set in Vercel (owners, `SCANNER_USERS`) can only be signed out here; change them in Vercel.

### 5.10 Privacy (`/privacy`) — people's data requests and retention

For admins; the end-of-retention deletion is for owners only. The full procedures are in [DATA-PROTECTION.md §5](DATA-PROTECTION.md#5-procedures).

1. **A person asks about their data:**
   - Search the email they used. You see their registration and/or orientation record, whether and when they agreed to the privacy notice, and their under-18 status.
   - Check it's really them first (reply to that email or call that phone), and answer within one month.
   - **Download (JSON)**: every stored field (except the pass-link secret), to send to them. This covers access and portability.
   - **Delete all their data**: removes the registration and the attendance record (asks first; a QR pass stops working). This covers erasure and withdrawn consent.
   - **Correct something**: no edit screen yet; delete and ask them to submit again.
2. **Retention:**
   - the deletion date (`DATA_RETENTION_UNTIL`, default 30 June 2027) and the days left;
   - counts of registrations, attendees and records with no consent record;
   - **under-18s with no parent/guardian agreement**, highlighted.
3. **After the retention date**
   - Owners see a banner on the Overview.
   - On this page they type `DELETE TLC 2026 DATA` and press **Delete all registrations and attendees**. Admin accounts are kept; remove them on the Team page.
   - Before the date, the button isn't offered.

### 5.11 Every admin action at a glance

| # | Action | Where | Role | Result |
|---|---|---|---|---|
| A1 | Sign in / out | `/login`, sidebar | all | Session for 4 h (max 7 browsers) / signed out |
| A2 | View registration analytics | `/` | admin | Tiles and charts, filterable |
| A3 | Search / filter registrations | `/registrations` | admin | Matching rows |
| A4 | View one registration | `/registrations/[id]` | admin | All answers |
| A5 | Email / call a registrant | detail page | admin | Opens the mail app / dialler |
| A6 | Delete a registration | detail page | admin | Row removed; email freed; audit log line |
| A7 | Export registrations CSV | `/`, `/registrations` | admin | UTF-8 CSV (opens in Excel) |
| A8 | View orientation stats and attendees | `/orientation` | admin | Tiles, charts, table |
| A9 | View an attendee + linked registration | `/orientation/[id]` | admin | Details, status, registration |
| A10 | Accredit / undo from the attendee page | `/orientation/[id]` | admin | Status changes; audit log line |
| A11 | Delete an attendee | `/orientation/[id]` | admin | Row removed; QR void; email freed |
| A12 | Export attendees CSV | `/orientation` | admin | CSV including confirmation and accreditation, with times and by whom |
| A13 | Scan a QR pass | `/accredit` | both | Accredited / already / not confirmed / not found |
| A14 | Accredit by typed code | `/accredit` | both | Same as scanning |
| A15 | Find and accredit someone without a QR | `/accredit` search | both | Same as scanning |
| A16 | Undo a scan | `/accredit` result panel | both | Accreditation removed |
| A17 | See and sign out your other browsers | `/account` | admin, owner | Those browsers go to sign-in |
| A18 | Change your password | `/account` | team admins | New password; other browsers signed out |
| A19 | Add an admin or scanner | `/team` | owner | Account created; details shown once |
| A20 | Reset someone's password | `/team` | owner | New password shown once; they're signed out |
| A21 | Sign someone out everywhere | `/team` | owner | All their sessions end |
| A22 | Remove an account | `/team` | owner | Can't sign in; signed out at once |
| A23 | Confirm someone is at orientation | `/orientation/confirm`, or the attendee page | admin | Their QR pass appears on their phone; audit log line |
| A24 | Undo a confirmation | Recently confirmed, or the attendee page | admin | Pass stops working until confirmed again (not after accreditation) |
| A25 | Find everything held for one email | `/privacy`, or "Privacy request" on a person's page | admin | Their registration and attendance, with consent status |
| A26 | Give someone a copy of their data | `/privacy` → Download (JSON) | admin | JSON file of every stored field; audit log line |
| A27 | Delete someone's data on request | `/privacy` → Delete all their data | admin | Registration and attendance removed; audit log line (no personal data) |
| A28 | Delete all TLC 2026 data after the retention date | `/privacy` → typed phrase | owner | Every registration and attendee removed; audit log line |

---

## 6. Setting up for testing

**Locally**, run each app in its own terminal:

```bash
cd registration && npm run dev     # http://localhost:3000
cd orientation  && npm run dev     # http://localhost:3002
cd admin        && npm run dev     # http://localhost:3001
```

- **Database:** all three use `tlc.db` in the workspace folder. It already holds about 300 sample registrations and about 120 sample attendees (emails ending `@example.test`), plus your real registration. Add more with `npm run db:seed` in `registration/` or `orientation/`.
- **Accounts:** local test accounts are in `admin/.env.local`. `ADMIN_USERS` is an **owner** (sees Team) and `SCANNER_USERS` is a scanner. Locally the password is the text after the email and colon. Add team admins and scanners on the Team page.
- **Admin tables:** run `npm run db:migrate` once in `admin/` to create `admin_users` and `admin_sessions` in `tlc.db`.
- **Phones:** to open the public sites on a phone on the same Wi-Fi, use the "Network" URL that `npm run dev` prints, e.g. `http://192.168.x.x:3002`.
- **Scanner camera:** browsers only allow the camera on HTTPS or `localhost`. Two ways to test:
  - Show the pass on your phone to the **laptop's webcam** at `http://localhost:3001/accredit`.
  - Deploy a Vercel preview and open the admin on the phone.
- **Closed registration:** set `REGISTRATION_CLOSES_AT=2020-01-01T00:00:00+01:00` in `registration/.env.local`, then restart.
- **Venue code:** set `ATTENDANCE_CODE=GRACE26` in `orientation/.env.local`, then restart.
- **Fresh test emails:** use a new email each time (e.g. `you+test1@gmail.com`), because each email works only once per app.
- **Privacy settings locally:**
  - Without `PRIVACY_CONTACT_EMAIL`, the notice says to contact *"the TLC team through your centre coordinator"*. Set `PRIVACY_CONTACT_EMAIL=privacy@example.org` in `registration/.env.local` and `orientation/.env.local` to see the real wording.
  - To try the end-of-retention deletion, set `DATA_RETENTION_UNTIL=2020-01-01` in `admin/.env.local` and restart. **It really deletes** everything in the database it points at, so only do this on a copy of `tlc.db`.
- **New columns after pulling:** run `npm run db:migrate` in `registration/` and `orientation/`, which adds the consent and guardian columns to `tlc.db`.

**On Vercel:** the same checks apply. Bot protection (BotID) is active only there.

---

## 7. Test checklist

Tick each row. Write anything unexpected in **Notes**; that becomes your change list. ★ marks the critical path.

### Registration site

| ID | Steps | Expected | ✓ | Notes |
|---|---|---|---|---|
| R1 ★ | Open `/` | Landing page with closing date, 3 packages, Register now | ☐ | |
| R2 | On step 1, press Continue with nothing filled | Errors under each required field; focus jumps to the first | ☐ | |
| R3 | Type a one-word name, continue | "Please enter your full name (first and last name)" | ☐ | |
| R4 | Enter an already-registered email, leave the field | "This email is already registered for TLC 2026."; Continue is blocked | ☐ | |
| R5 | Enter a new email, leave the field | ✓ shown | ☐ | |
| R6 | Step 2: tick financial support, continue | "Choose a currency" + "Enter an amount greater than 0" | ☐ | |
| R7 | Born again = Yes | "When?" field appears (hidden for No / Not sure) | ☐ | |
| R8 | Step 3: search a centre by typing; use ↑/↓/Enter | List filters; keyboard selection works | ☐ | |
| R9 | Choose "My center not found" | Extra required field for your centre | ☐ | |
| R10 | Step 4: press Submit without ticking the checkbox | "Please confirm to continue" | ☐ | |
| R11 | Use **Edit** on a review section, change something, return | Change shown on review | ☐ | |
| R12 ★ | Submit | Success screen with reference `TLC26-…`; Copy works | ☐ | |
| R13 ★ | Register again with the same email in CAPITALS | Blocked as already registered | ☐ | |
| R14 | Half-fill the form, reload the page | Answers restored + "Start over" | ☐ | |
| R15 | Do the whole flow on a phone | Readable, nothing cut off, keyboard types fit (email/phone) | ☐ | |
| R16 | Set a past closing date | "Registration has closed" | ☐ | |
| R17 ★ | Open `/privacy` (footer link) | Notice with TKP as controller, the privacy contact, the deletion date and the version | ☐ | |
| R18 ★ | Step 4: press Submit without ticking the consent box | "Please tick this box to agree and continue"; the privacy notice link opens in a new tab | ☐ | |
| R19 ★ | Age *16 – 21* → under 18 = Yes; continue with the guardian fields empty | Guardian name and phone required; step 4 has a second (guardian) box, also required | ☐ | |
| R20 | Age *Below 16* | Guardian box shown without the "under 18?" question | ☐ | |
| R21 | Born again = *Prefer not to say* | Accepted; shown on review and in the admin | ☐ | |

### Orientation site

| ID | Steps | Expected | ✓ | Notes |
|---|---|---|---|---|
| O1 ★ | Open `/` on a phone | Welcome page, form, "How it works" | ☐ | |
| O2 | Press Mark my attendance with nothing filled | Errors on name, phone, email; focus on the first | ☐ | |
| O3 | Pick a unit, then tap it again | Selected, then cleared back to "No preference" | ☐ | |
| O4 ★ | Submit valid details | "Thanks… Your details are in", **Waiting for confirmation**, *Checking for confirmation…*; **no** QR or pass code | ☐ | |
| O4a ★ | Keep the waiting screen open; an admin confirms you (A15a) | Within ~5 seconds, without reloading: "You're confirmed", QR and pass code | ☐ | |
| O5 ★ | Save pass image | Phone: share sheet / save; laptop: PNG downloads, shows name + QR + code | ☐ | |
| O6 | Save link | Share sheet, or "Link copied" | ☐ | |
| O7 ★ | Submit again: same email, phone written differently (`+234…`) | Same page (waiting screen or pass), "Welcome back" banner | ☐ | |
| O8 | Same email, different phone | Refused with explanation | ☐ | |
| O9 | `/find` with the right email + phone | Your pass | ☐ | |
| O10 | `/find` with a wrong phone | "We couldn't find a pass…" | ☐ | |
| O11 | Open `/pass/abc` (made-up link) | "Page not found" | ☐ | |
| O12 | With `ATTENDANCE_CODE` set: no code / wrong code / right code in lowercase | Required / "That code isn't right" / accepted | ☐ | |
| O13 ★ | Submit without ticking the consent box | "Please tick this box to agree and continue" | ☐ | |
| O14 | Open `/privacy` from the footer of the home, waiting or pass page | The same notice as on the registration site | ☐ | |

### Admin: sign-in and roles

| ID | Steps | Expected | ✓ | Notes |
|---|---|---|---|---|
| A1 ★ | Open the admin signed out | Redirected to sign-in | ☐ | |
| A2 | Wrong password | "Incorrect email or password." | ☐ | |
| A3 ★ | Sign in as owner | Overview; sidebar: Overview, Registrations, Orientation, Confirm attendance, Accreditation, Privacy, Team, Account; "Owner" under TLC 2026 | ☐ | |
| A4 ★ | Sign in as scanner | Accreditation page; only that link in the sidebar | ☐ | |
| A5 ★ | As scanner, type `/registrations` or `/orientation` in the address bar | Sent back to Accreditation | ☐ | |
| A6 | Sign out | Back to sign-in; pages need signing in again | ☐ | |

### Admin: accounts, team and sessions

| ID | Steps | Expected | ✓ | Notes |
|---|---|---|---|---|
| T1 ★ | On sign-in, type a password and press the eye; press again | Password shown, then hidden | ☐ | |
| T2 ★ | As owner, Team → add an admin with **Generate** | Details shown once with Copy; account in the table | ☐ | |
| T3 | Add with an empty form; then with an email that already exists | Field errors; "There is already an account with this email."; typed password kept | ☐ | |
| T4 ★ | Sign in as the new admin (another browser) | Overview; sidebar has Account but **not** Team; `/team` sends you to Overview | ☐ | |
| T5 | New admin: Account → change password (try a wrong current password first) | Wrong one refused; then "Password changed" | ☐ | |
| T6 ★ | Sign the same account in on 8 browsers/profiles (or private windows) | Account page shows 7 of 7; the first browser shows "Your session ended" on its next click | ☐ | |
| T7 | Account → Sign out all other browsers | Only "This browser" left; others go to sign-in | ☐ | |
| T8 ★ | Owner: Reset password for the new admin | New details shown once; the admin's open browser is signed out | ☐ | |
| T9 ★ | Owner: Remove the admin | Gone from the table; their open browser is signed out; they can't sign in | ☐ | |
| T10 | Owner: add a **Scanner**, sign in as it | Lands on Accreditation; `/account` and `/registrations` send it back | ☐ | |
| T11 | Stay signed in for 4 hours (or come back later) | Next click shows "Your session ended" | ☐ | |

### Admin: registrations

| ID | Steps | Expected | ✓ | Notes |
|---|---|---|---|---|
| A7 ★ | Overview after registering in R12 | Your registration counted; today's point in the chart | ☐ | |
| A8 | Change Period / Centre / Country | Tiles and charts update; subtitle shows the filter | ☐ | |
| A9 | Hover a bar or the line chart | Tooltip with the value | ☐ | |
| A10 ★ | Registrations: search your name / email / reference | Found | ☐ | |
| A11 | Combine filters (e.g. centre + counsellor) | Matching count shown | ☐ | |
| A12 ★ | Open your registration | All answers correct, including pledge | ☐ | |
| A13 | Export CSV, open in Excel/Sheets | Columns readable, accents fine, matches the filtered count | ☐ | |
| A14 | Delete a test registration, then re-register with that email | Delete asks first; re-registration works | ☐ | |

### Admin: orientation

| ID | Steps | Expected | ✓ | Notes |
|---|---|---|---|---|
| A15 ★ | Orientation page after O4 | "Awaiting confirmation" tile counts you; you're in the table as *Awaiting confirmation*, with no pass code | ☐ | |
| A15a ★ | Confirm attendance (sidebar) → find yourself → **Confirm** | You move to Recently confirmed ("by you", pass code); O4a happens on the phone | ☐ | |
| A15b | Before confirming someone, search their name on the Accreditation page (No QR? Search) | Listed as *Not confirmed*, with no Accredit button | ☐ | |
| A15c | Recently confirmed → **Undo**, then reload the participant's pass page | Back to the waiting screen; confirm again to restore the same pass | ☐ | |
| A15d | Sign in as a scanner and open `/orientation/confirm` | Sent back to Accreditation | ☐ | |
| A16 | Filter by unit / status (awaiting, confirmed, accredited) / day; search by pass code | Correct rows | ☐ | |
| A17 ★ | Open an attendee who also registered (same email) | "TLC 2026 registration" section with reference and link | ☐ | |
| A18 | Accredit now → Undo accreditation | Status flips both ways | ☐ | |
| A19 | Export attendees CSV | Includes confirmed and accredited times and by whom; blank pass code for anyone still waiting | ☐ | |
| A20 | Delete an attendee, then open their pass link | Pass link → Page not found; email can mark attendance again | ☐ | |

### Admin: privacy

| ID | Steps | Expected | ✓ | Notes |
|---|---|---|---|---|
| PR1 ★ | Open your registration from R19 | **Consent & privacy**: agreed time + version 2026-12-12, Under 18, the guardian and when they agreed | ☐ | |
| PR2 | Open an older (sample) registration | "No record: registered before the privacy notice" | ☐ | |
| PR3 ★ | Privacy → search an email in CAPITALS | Finds the registration and/or attendance, with consent status | ☐ | |
| PR4 ★ | Download (JSON) | File with all the person's fields; no `token` | ☐ | |
| PR5 ★ | Delete all their data (on a test person) | Asks first; "Deleted N record(s)"; searching again finds nothing; their pass link → Page not found | ☐ | |
| PR6 | Retention box | Shows 30 June 2027 (or `DATA_RETENTION_UNTIL`), days left and counts; no delete button before the date | ☐ | |
| PR7 | **On a copy of the database only:** `DATA_RETENTION_UNTIL=2020-01-01`, sign in as owner | Overview banner; Privacy offers the typed-phrase delete; wrong phrase refused; right phrase deletes all registrations and attendees | ☐ | |
| PR8 | Same as PR7 but as a non-owner admin | "Ask an owner…", no delete form | ☐ | |

### Admin: accreditation (outreach day)

| ID | Steps | Expected | ✓ | Notes |
|---|---|---|---|---|
| S1 ★ | Start camera | Permission prompt; live video with a frame | ☐ | |
| S2 ★ | Scan a fresh pass | Green **Accredited**, beep, counter +1 | ☐ | |
| S3 | Keep the same QR in view for 10 seconds | Still one accreditation (no double count) | ☐ | |
| S4 ★ | Scan it again a bit later | Amber **Already accredited** with time and who | ☐ | |
| S5 | Undo, then rescan | Accredited again | ☐ | |
| S6 | Type the code in lowercase without dashes | Accredited / already | ☐ | |
| S7 | Type `TLC-ZZZZ-ZZZZ` | Red **Pass not found** | ☐ | |
| S8 | Search by name, press Accredit | Accredited | ☐ | |
| S9 | On the participant's phone, reload their pass | Shows "Accredited <time>" | ☐ | |
| S10 | Scan on an iPhone and an Android phone | Both decode | ☐ | |
| S11 | Deny camera permission | Clear message + Try again; code entry still works | ☐ | |

### Security and robustness (on Vercel)

| ID | Steps | Expected | ✓ | Notes |
|---|---|---|---|---|
| X1 | `curl -I` each domain | HSTS, `x-frame-options: DENY`, CSP present | ☐ | |
| X2 | 11+ wrong admin passwords quickly | Locked for 15 minutes | ☐ | |
| X3 | Submit a public form many times rapidly | "Too many attempts…" eventually | ☐ | |
| X4 | Visit a preview deployment URL | Uses a separate database, not production data | ☐ | |
| X5 | Production deploy of registration or orientation **without** `PRIVACY_CONTACT_EMAIL` | Build fails with "[migrate] PRIVACY_CONTACT_EMAIL is not set…"; the previous deployment stays live | ☐ | |
| X6 | Vercel logs after a failed form submission | No names, emails, phones or faith answers in the error line | ☐ | |

---

## 8. Roadmap

**Status:** all three apps are built (v1) and tested locally. The items below are **suggestions**, ordered by how much they help the TLC process; confirm priorities with the stakeholders.

### Before going live (now)

| Item | App | Why |
|---|---|---|
| Deploy the three projects + one Turso database | all | See DEPLOYMENT.md |
| **Data-protection tasks D1–D14**: privacy inbox (`PRIVACY_CONTACT_EMAIL`), NDPC registration check, DPIA, processor agreements, export rules, team briefing, a message to people who registered before the notice, guardian calls | all (organisation) | NDPA 2023: [DATA-PROTECTION.md §4](DATA-PROTECTION.md#4-what-tkp-must-do-not-code). The app side (notice, consent, under-18s, requests, retention) is built |
| Real owner accounts (hashed, in `ADMIN_USERS`), then add admins and scanners on the Team page | admin | Local test accounts must not be used in production |
| Run the [test checklist](#7-test-checklist) on real phones | all | Especially O5 (save pass) and S10 (iPhone + Android scanning) |
| Give orientation staff admin accounts (Team page) and try the confirm queue on their phones | admin | Every attendee now needs a staff **Confirm** before getting a QR pass |
| Decide whether to also use `ATTENDANCE_CODE` | orientation | Staff confirmation already stops passes for people who weren't there; the code just keeps the queue free of submissions from home |

### Next: close the gaps in the TLC journey

| Item | App | Why |
|---|---|---|
| **Orientation invitations**: schedule orientation sessions (date, venue) and send the invite to registrants by SMS/email | admin (+ an SMS provider such as Termii or Africa's Talking, paid per message) | Stage 2 of the manual process is not yet digital. Until then, export registrants' phone numbers as CSV for your existing SMS tool. |
| **Funnel view**: registered → attended orientation → accredited, by centre/axis | admin | Shows who registered but skipped orientation (to follow up), and per-axis numbers for planning |
| **Axis/centre on attendance**: take it from the matching registration, or ask at orientation | orientation, admin | "Plans can be made for them and their axis" needs the axis |
| **Orientation session tracking**: which session/venue each attendee came to | orientation, admin | Different venues and dates; the venue code could identify the session |
| **Orientation staff role**: an account that can only open Confirm attendance, like scanners can only open Accreditation | admin | Venue volunteers can confirm people without seeing registration data |
| Confirmation email after registering and after orientation (with the pass link) | registration, orientation | People lose references and passes; email providers like Resend have free tiers |
| Edit a registration or attendee (fix typos) instead of delete + redo | admin | Common support request, and the NDPA right to correction |
| "Privacy" email from the app to people who registered before the notice (link to `/privacy`, offer deletion) | admin (+ an email provider) | DATA-PROTECTION.md task D8, today done by hand |

### Later

| Item | App | Why |
|---|---|---|
| Per-gate / per-volunteer accreditation stats, and an axis board on outreach day | admin | Live view of who has arrived where |
| Offline-tolerant scanner (queue scans without signal, sync later) | admin | Patchy mobile data at venues |
| Two-factor sign-in (authenticator app) and "forgot password" by email | admin | Today an owner resets passwords; 2FA protects accounts if a password leaks |
| Instant QR after Confirm over WebSockets (e.g. Ably's free tier) instead of the 5-second check | orientation, admin | Saves a few seconds per person; adds an outside service and key. Only worth it if the wait bothers staff |
| Stored audit log (who deleted/accredited/exported what) and a privacy-request log, visible in the admin | admin | Today audit lines go to Vercel logs only (kept briefly); the request log is a spreadsheet (DATA-PROTECTION.md D10) |
| Registrant self-service: view or update my registration via an emailed link | registration | Fewer admin edits |
| Reuse for TLC 2027 (year/edition setting, archive 2026) | all | Avoid rebuilding each year |

### Known limitations today

- No emails or SMS are sent by any app.
- Orientation attendance doesn't require a prior registration, and doesn't record centre/axis (the admin shows the registration when emails match).
- The scanner needs a data connection.
- Only admins can confirm orientation attendance, so orientation-day staff get full admin access (registrations included). A narrower "orientation staff" role is a possible next step.
- After a confirmation is undone, a participant who already had the pass open keeps seeing the QR until they reload; the scanner refuses it until they're confirmed again.
- Admin accounts have no 2FA and no self-service "forgot password"; an owner resets it on the Team page (owners change theirs in Vercel).
- Sessions end after 4 hours, so outreach-day volunteers may need to sign in again during a long day.
- A QR pass can be shown by someone else; the scanner shows the holder's name so the gate can check.
- Records from before the privacy notice (12 Dec 2026) have no consent record; TKP should contact those people (DATA-PROTECTION.md D8).
- A parent/guardian's agreement is recorded, not verified: coordinators call the guardian (DATA-PROTECTION.md D9).
- Corrections are delete-and-resubmit; there's no "restrict processing" state (deletion is the option offered).
