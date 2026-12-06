# ZarinCare

Doctor website, patient portal, trainee portal and doctor/admin dashboard for **Prof. Dr. Muhammad Zarin**.

**Stack:** React 19 + Vite + Tailwind 4 (client) · Node.js + Express 5 (server) · **MySQL 8** (`mysql2`) · JWT auth · Zoom meetings and LiveKit WebRTC sessions.

## Quick start

Requirements: Node.js 20+, MySQL 8 (MySQL Workbench is fine for browsing).

```bash
# 1. Database: in MySQL Workbench run   CREATE DATABASE zarincare CHARACTER SET utf8mb4;
#    (or let the server create it if your MySQL user is allowed to)

# 2. Server
cd server
cp .env.example .env        # set DB_USER / DB_PASSWORD, JWT_SECRET, ADMIN_KEY
npm install
npm run dev                 # creates the tables, starts on :5000 (demo seeding is off by default)

# 3. Client (second terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

Demo users are not created by default. `SEED_DEMO=true` and `npm run seed` are local-development utilities only; both are blocked in production. Existing seed accounts in the configured database are disabled by migration `005_disable_seeded_demo_accounts.sql`, while their linked history is retained.

In local development without Firebase, verification codes are printed to the server console and optionally sent by WhatsApp. With Firebase configured, email/password accounts and SMS phone verification use Firebase Authentication; the API keeps application profiles, roles, approval checks, and short-lived application sessions. Production requires Firebase Email/Password and Phone sign-in plus Gmail SMTP; both phone and email must be verified before an account is activated.

### Database commands
```bash
npm run migrate          # create / upgrade tables (sql/schema.sql, idempotent)
npm run seed             # demo data into an empty database
npm run import-legacy    # import accounts/appointments/payments from the old data/app.json + data/db.json
node migrate.js --create-admin admin@example.com +923001234567 "Admin Name" "Str0ng#Password"   # extra administrator
```
The base schema is in `server/sql/schema.sql`; numbered updates in `server/sql/migrations/` are applied by `npm run migrate` and are needed when setting up or upgrading the database.

## Environment variables (server/.env)

| Variable | Purpose |
|---|---|
| `PORT`, `CLIENT_URL` | API port; allowed browser origin(s), comma separated |
| `JWT_SECRET`, `ADMIN_KEY` | **Required in production.** Token signing; header key for PMDC approvals at `/admin` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `STORAGE_DIR`, `MAX_UPLOAD_MB` | Private upload folder (default `server/storage`, never web-served) and the largest upload (default 200 MB) |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_TIMEOUT_MS`, `AI_TOTAL_TIMEOUT_MS` | Optional website assistant chat and "Enhance with AI" writing help using Google Gemini. The key stays on the server; requests use low thinking and a bounded deadline (Google requires at least 10 seconds). Run `npm run ai:check` in `server/` to test your key and model against the real service |
| `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`, `ZOOM_HOST_USER` | Zoom (optional, see below) |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Optional LiveKit WebRTC provider for live sessions. The API secret stays on the server |
| `SMTP_USER`, `SMTP_PASS`, `SMTP_HOST`, `SMTP_PORT` | Gmail verification/reset email. Use a Gmail App Password. Required in production |
| `FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS` | Firebase Admin project and server credentials for verifying Firebase Auth ID tokens and managing password resets. Required in production; keep service-account files outside the repository |
| `TWILIO_*` or `WA_*` | Optional WhatsApp delivery for local development |
| `RATE_LIMIT_MAX` | Auth attempts per 15 minutes per IP (default 40) |

Client: copy `client/.env.example` to `client/.env.local`, configure the Firebase web app values, and set `VITE_API_URL` (default `http://localhost:5000/api`). Enable Firebase **Email/Password** and **Phone** providers and add the site hostname to Firebase Authentication's authorized domains. Set the same project ID in `server/.env` and provide Firebase Admin credentials there. The browser sends Firebase ID tokens to the API; the server verifies the token before creating an account or issuing an application session, and checks the phone number before marking an account verified. Pakistani phone numbers are normalized to `+92` E.164 format. For development, Firebase Console's **Phone numbers for testing** can be used instead of real SMS delivery.

Existing accounts keep working during migration: on their first successful sign-in with the previous password, the client creates or signs into the matching Firebase email/password account and links its UID to the existing profile. The legacy password hash is cleared after linking. Future sign-ins and password resets are handled by Firebase. New registrations send the Firebase ID token to the API; passwords are not stored by the application server.

### Production setup

1. Configure a reachable MySQL 8 instance with `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` in `server/.env`. The API uses MySQL as its source of truth; it does not connect to a made-up or bundled database.
2. Create a Firebase project, enable **Authentication → Email/Password** and **Phone**, configure the client values in `client/.env.local`, and set the matching `FIREBASE_PROJECT_ID` on the server. Provide Firebase Admin credentials using `GOOGLE_APPLICATION_CREDENTIALS` or the hosting platform's Application Default Credentials. Do not commit the service-account JSON file or share it in chat.
3. Enable 2-Step Verification for the Gmail sender and create an App Password. Set `SMTP_USER` and `SMTP_PASS` on the server. Registration uses email codes sent through this SMTP account.
4. Put `GEMINI_API_KEY` only in `server/.env` or the server's secret manager. The `/chat` assistant is limited to website help, does not save conversations, and is not for medical advice. "Enhance with AI" remains a separate writing tool.
5. Set `NODE_ENV=production`, `JWT_SECRET`, `ADMIN_KEY`, and `CLIENT_URL`, then run `npm run migrate` in `server/` and start the API. Production startup refuses to run when Firebase or Gmail verification settings are missing. Demo seeding is opt-in for local development and blocked in production.

## Zoom setup

1. Go to marketplace.zoom.us → **Develop → Build App → Server-to-Server OAuth**.
2. Add scopes: create, update and delete meetings (`meeting:write:meeting:admin`, `meeting:update:meeting:admin`, `meeting:delete:meeting:admin`, or the classic `meeting:write:admin`).
3. Copy Account ID, Client ID and Client Secret into `server/.env`, restart the server.
4. The Appointments and Live sessions pages show **"Zoom is connected"**.

Without credentials the system still works: the doctor pastes a Zoom/Meet link for each appointment or session. The Zoom integration is not active until its server credentials are configured.
The host (`start_url`) link is stored server-side and returned only to the doctor; patients and trainees only receive the join link, and only after the appointment is confirmed or the session is open to them.

For live sessions, publishing requires a configured Zoom or LiveKit meeting, or an HTTPS meeting link. A provider setup failure leaves the session saved as an unpublished draft and does not notify invitees. Verified, approved accounts receive in-app notifications when a session is published, rescheduled or cancelled, plus 15-minute and start-time reminders; the scheduler checks every 30 seconds. At the scheduled time the doctor still needs to start the session from the dashboard. For Zoom, the host opens the Zoom host link; for LiveKit, the doctor joins the in-app room. LiveKit tokens are short-lived and issued only after the API checks the session's live status and audience access. LiveKit provides browser audio, video, and in-room chat; production camera/microphone access requires HTTPS. This supports live sessions; online patient appointments continue to use Zoom or pasted meeting links.

### LiveKit setup (optional)

1. Create a LiveKit Cloud project or deploy a LiveKit server with the required public WebSocket endpoint and media/TURN networking.
2. Set `LIVEKIT_URL` (for example `wss://<project>.livekit.cloud`), `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` in the server environment. Never put the API secret in client configuration.
3. Run `npm run migrate` in `server/` to apply the meeting-provider schema update, then restart the API.
4. Create a session and select **LiveKit WebRTC room**. Publishing and the existing notification flow remain the same; when the doctor starts the session, authorized attendees can join from the public, trainee, or invitation-only session page.

Room media is relayed by LiveKit (an SFU), not directly peer-to-peer. Configure the LiveKit deployment's network/firewall/TURN requirements for your hosting environment. This app does not automatically record LiveKit rooms; recording requires separately configured LiveKit Egress and a protected recording-storage workflow.

**Status of the Zoom integration:** the request flow (token, create, reschedule, delete) is implemented and tested against a local stand-in for the Zoom API. It has **not yet been run against a real Zoom account**, so test it once with your credentials.

## Administrator, website content and media (new)

- **Admin portal** (`/admin-login`): website content, media library, trainee approvals, PMDC doctor approvals, profile. The doctor can use the same Website content and Media library pages from the doctor portal.
- **Website content:** website name, logo, favicon, brand colour, browser title and description, hero text/buttons/photograph, doctor profile and photograph, qualifications, positions, statistics, services, About-page sections, footer text and contact details, social links (platform dropdown, URL validation, order, on/off), and the order and visibility of homepage sections. Everything is stored in MySQL (`site_settings`, `social_links`) and shown on the public site immediately. "Restore default text" resets a group.
- **Media library:** one library (`media_items`) feeds both the homepage slider and the public gallery. Upload by drag-and-drop, file picker or camera; categories (create, rename, delete); title, description, alt text; visibility *public / registered trainees / private*; published and featured flags; optional schedule window; reorder; replace file; delete; search and filters. Upload shows uploading / processing / saved / failed and success is shown only after the server confirms.
- **Homepage slider:** only live, public, featured items, right-to-left, pause/play, arrows, dots, swipe and keyboard. Clicking a slide opens `/gallery?item=<id>` and the viewer shows exactly that item. Videos never autoplay.
- **Gallery:** category, type and text filters, load-more pagination, viewer with next/previous, deep links.
- **Profile pictures for all four roles** (patient, doctor, trainee, admin): choose from gallery, take a photo (camera is requested only after you click "Take photo" and always stopped afterwards), crop/zoom preview, replace, delete. Camera access needs HTTPS or localhost. A user can only change their own picture (the id always comes from the login token).
- **Enhance with AI** (media descriptions, site text): shows your original beside the suggestion, lets you edit it, and changes nothing until you accept.

**ZarinCare Assistant** (`/chat`): authenticated users can ask about website navigation and appointments. Conversations stay in browser memory only; users are warned not to include medical or identifying information. The assistant does not provide medical advice.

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

`server/tests/api_suite.py` runs **100 API checks** (auth and roles, availability, booking rules, Zoom requests, postpone/cancel/delete, follow-ups, session access, recordings, data isolation). `server/tests/api_suite2.py` runs **134 more** (password policy, admin role, profile pictures for all four roles, upload validation, signed links, media library, slider/gallery visibility rules, scheduling, site content, social links, AI enhance/chat, audit log). Both are Python 3, standard library only.

```bash
node server/tests/mock-zoom.mjs &            # local stand-in for Zoom (NOT real Zoom)
# also: node server/tests/mock-gemini.mjs &   (stand-in for the Gemini service)
# start the API with:  GEMINI_API_KEY=testkey GEMINI_API_BASE=http://localhost:9998 ZOOM_ACCOUNT_ID=a ZOOM_CLIENT_ID=b ZOOM_CLIENT_SECRET=c \
#   ZOOM_OAUTH_BASE=http://localhost:9999 ZOOM_API_BASE=http://localhost:9999/v2 RATE_LIMIT_MAX=1000 node index.js
python3 server/tests/api_suite.py            # needs an empty database (demo seed)
python3 server/tests/api_suite2.py           # run right after suite 1 on the same database
cd server && npm run test:ai                 # 12 unit tests of the Gemini service (errors, retries, timeouts, chat) against the stand-in; no database needed
```

## Not built yet (honest status)

Planned in `docs/ARCHITECTURE.md`, not in this version: private messaging with voice messages, in-session chat (Zoom's own chat is used), consultation completion with prescriptions and investigation orders, patient documents / vouchers / payment proof uploads, two-factor authentication / login alerts, configurable fees and disease categories, and any decentralised components (see the architecture document: no blockchain is included, by design).

## Known limitations

- Zoom not yet verified against a live account (see above).
- Doctor can mark an appointment "completed" directly; the consultation form that finalises prescriptions in one transaction is a later phase.
- Doctor profile gallery/certificate images from the old version are still stored as data URLs in MySQL; use the media library for new content.
- The About page shows the admin-written introduction and sections above the existing built-in timeline; the timeline itself is not editable yet.
- Large video uploads go to local disk storage; for production use object storage (S3-compatible) behind the same `/api/files` checks.
- Gemini integration can be checked against the configured live key with `npm run ai:check`; automated tests use a local stand-in.
- Times use Pakistan time (Asia/Karachi) for appointments and sessions.
