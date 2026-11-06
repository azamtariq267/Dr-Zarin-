# ZarinCare

Doctor website, patient portal, trainee portal and doctor/admin dashboard for **Prof. Dr. Muhammad Zarin**.

**Stack:** React 19 + Vite + Tailwind 4 (client) · Node.js + Express 5 (server) · **MySQL 8** (`mysql2`) · JWT auth · Zoom meetings (server-to-server OAuth).

## Quick start

Requirements: Node.js 20+, MySQL 8 (MySQL Workbench is fine for browsing).

```bash
# 1. Database: in MySQL Workbench run   CREATE DATABASE zarincare CHARACTER SET utf8mb4;
#    (or let the server create it if your MySQL user is allowed to)

# 2. Server
cd server
cp .env.example .env        # set DB_USER / DB_PASSWORD, JWT_SECRET, ADMIN_KEY
npm install
npm run dev                 # creates the tables, seeds demo accounts, starts on :5000

# 3. Client (second terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

Demo accounts (created only into an empty database, disable with `SEED_DEMO=false`):

| Role | Login | Password |
|---|---|---|
| Doctor | doctor@zarincare.pk (Doctor tab) | Doctor@123 |
| Administrator | admin@zarincare.pk at /admin-login | Admin@12345 |
| Patient | patient@zarincare.pk | Patient@123 |
| Trainee | trainee@zarincare.pk (Trainee tab) | Trainee@123 |

Verification codes (OTP) and password-reset links are printed in the server console until SMTP/WhatsApp credentials are set.

### Database commands
```bash
npm run migrate          # create / upgrade tables (sql/schema.sql, idempotent)
npm run seed             # demo data into an empty database
npm run import-legacy    # import accounts/appointments/payments from the old data/app.json + data/db.json
node migrate.js --create-admin admin@example.com +923001234567 "Admin Name" "Str0ng#Password"   # extra administrator
```
The schema is in `server/sql/schema.sql` and can also be run directly in MySQL Workbench.

## Environment variables (server/.env)

| Variable | Purpose |
|---|---|
| `PORT`, `CLIENT_URL` | API port; allowed browser origin(s), comma separated |
| `JWT_SECRET`, `ADMIN_KEY` | **Required in production.** Token signing; header key for PMDC approvals at `/admin` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `STORAGE_DIR`, `MAX_UPLOAD_MB` | Private upload folder (default `server/storage`, never web-served) and the largest upload (default 200 MB) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional "Enhance with AI" writing help using the Google Gemini API. The key stays on the server. Without a key the button explains that AI is not configured and manual editing still works. Run `npm run ai:check` in `server/` to test your key and model against the real service |
| `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`, `ZOOM_HOST_USER` | Zoom (optional, see below) |
| `SMTP_*`, `TWILIO_*` or `WA_*` | Email and WhatsApp delivery (optional) |
| `RATE_LIMIT_MAX` | Auth attempts per 15 minutes per IP (default 40) |

Client: `VITE_API_URL` (default `http://localhost:5000/api`).

## Zoom setup

1. Go to marketplace.zoom.us → **Develop → Build App → Server-to-Server OAuth**.
2. Add scopes: create, update and delete meetings (`meeting:write:meeting:admin`, `meeting:update:meeting:admin`, `meeting:delete:meeting:admin`, or the classic `meeting:write:admin`).
3. Copy Account ID, Client ID and Client Secret into `server/.env`, restart the server.
4. The Appointments and Live sessions pages show **"Zoom is connected"**.

Without credentials the system still works: the doctor pastes a Zoom/Meet link for each appointment or session.
The host (`start_url`) link is stored server-side and returned only to the doctor; patients and trainees only receive the join link, and only after the appointment is confirmed or the session is open to them.

**Status of the Zoom integration:** the request flow (token, create, reschedule, delete) is implemented and tested against a local stand-in for the Zoom API. It has **not yet been run against a real Zoom account**, so test it once with your credentials.

## Administrator, website content and media (new)

- **Admin portal** (`/admin-login`): website content, media library, trainee approvals, PMDC doctor approvals, profile. The doctor can use the same Website content and Media library pages from the doctor portal.
- **Website content:** website name, logo, favicon, brand colour, browser title and description, hero text/buttons/photograph, doctor profile and photograph, qualifications, positions, statistics, services, About-page sections, footer text and contact details, social links (platform dropdown, URL validation, order, on/off), and the order and visibility of homepage sections. Everything is stored in MySQL (`site_settings`, `social_links`) and shown on the public site immediately. "Restore default text" resets a group.
- **Media library:** one library (`media_items`) feeds both the homepage slider and the public gallery. Upload by drag-and-drop, file picker or camera; categories (create, rename, delete); title, description, alt text; visibility *public / registered trainees / private*; published and featured flags; optional schedule window; reorder; replace file; delete; search and filters. Upload shows uploading / processing / saved / failed and success is shown only after the server confirms.
- **Homepage slider:** only live, public, featured items, right-to-left, pause/play, arrows, dots, swipe and keyboard. Clicking a slide opens `/gallery?item=<id>` and the viewer shows exactly that item. Videos never autoplay.
- **Gallery:** category, type and text filters, load-more pagination, viewer with next/previous, deep links.
- **Profile pictures for all four roles** (patient, doctor, trainee, admin): choose from gallery, take a photo (camera is requested only after you click "Take photo" and always stopped afterwards), crop/zoom preview, replace, delete. Camera access needs HTTPS or localhost. A user can only change their own picture (the id always comes from the login token).
- **Enhance with AI** (media descriptions, site text): shows your original beside the suggestion, lets you edit it, and changes nothing until you accept.

### File security
Uploaded files live in `server/storage`, outside any public folder. The only way to read one is `GET /api/files/:id`, which allows: a short-lived signed link, site branding images, published public media, or a signed-in user who is permitted (owner, staff, or a trainee for trainee-visible media). The real file bytes decide the type (JPEG/PNG/WebP/GIF, MP4/WebM, PDF); renamed executables, SVG and HTML are rejected. A file is deleted from disk only when nothing references it.

## What each role can do

**Patient:** book in-person or online (Zoom) appointments from real availability, free follow-up when eligible, see status, join/copy/share the Zoom invite, cancel or reschedule, view records, prescriptions, tests, pay invoices.

**Trainee:** register (verified by OTP, approved by the doctor), see live/upcoming sessions they are authorised for, invitations, past sessions and recordings, book appointments (if the doctor allows it).

**Doctor (also the administrator of the site):**
- Appointments: **accept**, **postpone** (moves the Zoom meeting and notifies the patient), **cancel/decline**, **delete** (soft delete, audit kept), **schedule** an appointment for any registered patient/trainee, check-in / start / complete / no-show, Zoom start link, history.
- Live sessions: create (draft or published), edit/postpone, start/end (live status is set by the host, never by the clock), cancel, delete, Zoom or pasted link, access mode **public / registered trainees / selected participants**, participant checklist, recording link + who can watch.
- Trainees: approve / reject / revoke.
- Schedule: weekly hours per center and for **Online (Zoom)**, time off with reasons, calendar (month/week/day).
- Centers, testimonials, payments, profile, follow-up policy and settings.

## Security model

- Roles are re-checked in the database on every request (`requireAuth`), not trusted from the token.
- Status changes follow a server-side state machine (`services/appointments.js` `FLOW`).
- Double booking is prevented by a unique database key as well as by checks.
- Session titles, join links and recordings are filtered by access mode on the server; restricted data is never sent to unauthorised users.
- Passwords: bcrypt. Helmet headers, rate limiting on auth routes, parameterised SQL everywhere.
- Doctor registration documents are stored outside the public folder and served only with the admin key.

## Automated tests

`server/tests/api_suite.py` runs **100 API checks** (auth and roles, availability, booking rules, Zoom requests, postpone/cancel/delete, follow-ups, session access, recordings, data isolation). `server/tests/api_suite2.py` runs **131 more** (password policy, admin role, profile pictures for all four roles, upload validation, signed links, media library, slider/gallery visibility rules, scheduling, site content, social links, AI enhance, audit log). Both are Python 3, standard library only.

```bash
node server/tests/mock-zoom.mjs &            # local stand-in for Zoom (NOT real Zoom)
# also: node server/tests/mock-gemini.mjs &   (stand-in for the Gemini service)
# start the API with:  GEMINI_API_KEY=testkey GEMINI_API_BASE=http://localhost:9998 ZOOM_ACCOUNT_ID=a ZOOM_CLIENT_ID=b ZOOM_CLIENT_SECRET=c \
#   ZOOM_OAUTH_BASE=http://localhost:9999 ZOOM_API_BASE=http://localhost:9999/v2 RATE_LIMIT_MAX=1000 node index.js
python3 server/tests/api_suite.py            # needs an empty database (demo seed)
python3 server/tests/api_suite2.py           # run right after suite 1 on the same database
cd server && npm run test:ai                 # 11 unit tests of the Gemini service (errors, retries, timeouts) against the stand-in; no database needed
```

## Not built yet (honest status)

Planned in `docs/ARCHITECTURE.md`, not in this version: private messaging with voice messages, in-session chat (Zoom's own chat is used), consultation completion with prescriptions and investigation orders, patient documents / vouchers / payment proof uploads, two-factor authentication / CAPTCHA / login alerts, configurable fees and disease categories, the patient-facing AI chat assistant, and any decentralised components (see the architecture document: no blockchain is included, by design).

## Known limitations

- Zoom not yet verified against a live account (see above).
- Doctor can mark an appointment "completed" directly; the consultation form that finalises prescriptions in one transaction is a later phase.
- Doctor profile gallery/certificate images from the old version are still stored as data URLs in MySQL; use the media library for new content.
- The About page shows the admin-written introduction and sections above the existing built-in timeline; the timeline itself is not editable yet.
- Large video uploads go to local disk storage; for production use object storage (S3-compatible) behind the same `/api/files` checks.
- "Enhance with AI" was tested against a local stand-in for the AI service, not the live API.
- Times use Pakistan time (Asia/Karachi) for appointments and sessions.
