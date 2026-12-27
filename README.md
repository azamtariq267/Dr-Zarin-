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
npm run dev                 # creates the tables, starts on :5000

# 3. Client (second terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

Demo accounts are no longer created. Migration `008_remove_seeded_demo_credentials.sql` disables the old seeded accounts and clears their sign-in credentials while retaining linked history.

Authentication uses Firebase Email/Password, Google, and Facebook sign-in. Patients can register with Email/Password or a verified Google/Facebook account; social registration collects the same required name and phone details. Google and Facebook sign-in also work for existing ZarinCare profiles. Firebase sends built-in email verification and password-reset links for Email/Password accounts. Phone Authentication, numeric OTPs, and custom SMTP verification/reset emails are not used; the phone field collected during registration is contact information only. Express verifies Firebase ID tokens and the `email_verified` claim before issuing application JWTs and on protected requests. MySQL remains the source of truth for profile, role, disabled-account, and approval status.

After registration, users must click Firebase's verification link and then sign in themselves through the appropriate portal (patient, doctor, or trainee). Doctors still need administrator approval before the doctor portal grants access. Firebase delivers its own authentication emails; the app cannot force Gmail to place messages in the inbox. Users should check Spam/Promotions and add Firebase's sender to contacts. To improve delivery, customize the Firebase Authentication email templates in the Firebase Console and configure the project's email-action domain and authorized domains. Inbox placement is ultimately controlled by the recipient's mail provider.

### Database commands
```bash
npm run migrate          # create / upgrade tables (sql/schema.sql, idempotent)
npm run import-legacy    # import accounts/appointments/payments from the old data/app.json + data/db.json
node migrate.js --create-admin admin@example.com +923001234567 "Admin Name" "Str0ng#Password"   # extra administrator
```
The base schema is in `server/sql/schema.sql`; numbered updates in `server/sql/migrations/` are applied by `npm run migrate` and are needed when setting up or upgrading the database. Migration `009_normalize_availability_and_indexes.sql` backfills weekly availability into weekday rows and adds composite indexes for common dashboard/history lookups; the existing JSON availability value remains synchronized for compatibility.

## Environment variables (server/.env)

| Variable | Purpose |
|---|---|
| `PORT`, `CLIENT_URL` | API port; allowed browser origin(s), comma separated |
| `JWT_SECRET`, `ADMIN_KEY` | **Required in production.** Token signing; header key for PMDC approvals at `/admin` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection |
| `DB_POOL_SIZE` | Maximum MySQL connections per API process (default 10, capped at 100); tune to the database connection budget |
| `STORAGE_DIR`, `MAX_UPLOAD_MB` | Private upload folder (default `server/storage`, never web-served) and the largest upload (default 200 MB) |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_TIMEOUT_MS`, `AI_TOTAL_TIMEOUT_MS` | Optional website assistant chat and "Enhance with AI" writing help using Google Gemini. The key stays on the server; requests use low thinking and a bounded deadline (Google requires at least 10 seconds). Run `npm run ai:check` in `server/` to test your key and model against the real service |
| `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`, `ZOOM_HOST_USER` | Zoom (optional, see below) |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Optional LiveKit WebRTC provider for live sessions. The API secret stays on the server |
| `IMAGEKIT_URL_ENDPOINT`, `IMAGEKIT_PRIVATE_KEY` | Optional ImageKit CDN for published public website images/videos. The private key stays on the server; private files remain local |
| `SMTP_USER`, `SMTP_PASS`, `SMTP_HOST`, `SMTP_PORT` | Optional Gmail for administrative account-status notifications; not used for authentication emails |
| `FIREBASE_PROJECT_ID` | Firebase project used to verify Firebase Auth ID tokens and email-verification state. Required in production |
| `FIREBASE_CHECK_REVOKED`, `GOOGLE_APPLICATION_CREDENTIALS` | Optional revocation checks; set `FIREBASE_CHECK_REVOKED=true` only when Firebase Admin service-account credentials or hosting ADC are configured |
| `TWILIO_*` or `WA_*` | Optional WhatsApp delivery for local development |
| `RATE_LIMIT_MAX` | Auth attempts per 15 minutes per IP (default 40) |

Client: copy `client/.env.example` to `client/.env.local`; the supplied Firebase web app values are prefilled. Firebase Authentication needs `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID`; storage bucket and messaging sender ID are optional for sign-in. Set `VITE_API_URL` (default `http://localhost:5000/api`). These `VITE_FIREBASE_*` values are public web-app configuration, not Admin credentials; restrict the API key to the APIs this app uses in Google Cloud Console. Enable Firebase **Email/Password**, **Google**, and **Facebook** providers and add the site hostname to Firebase Authentication's authorized domains. Leave **Phone** disabled. For Facebook, set this exact **Facebook Login → Valid OAuth Redirect URI** in Meta for Developers: `https://com-example-myapplicatio-92f83.firebaseapp.com/__/auth/handler`. It is Firebase's callback, derived from `VITE_FIREBASE_AUTH_DOMAIN`; don't substitute the frontend URL. Then enter the Facebook app ID and secret in Firebase's Facebook provider settings. The same Firebase project ID is prefilled in `server/.env.example`. For online deployment, add all six `VITE_FIREBASE_*` variables and the production `VITE_API_URL` to the frontend host's build environment, and add `FIREBASE_PROJECT_ID` plus the server's other required variables to the backend host's environment settings. Do not upload `.env`, `.env.local`, service-account files, or server secrets to GitHub. ID-token signature verification uses Google's public signing keys and does not require a service-account key. If you enable `FIREBASE_CHECK_REVOKED=true`, also configure `GOOGLE_APPLICATION_CREDENTIALS` or hosting ADC. Email/Password registration sends Firebase's verification link; verified Google/Facebook accounts can register directly after providing the required patient name and phone details. Users can resend email-verification links and check verification status. The API verifies Firebase ID tokens, provider, UID, email, and `email_verified` before creating an application JWT; protected API requests also require a currently valid verified Firebase token. Registration phone numbers remain contact details and are not used to authenticate.

Existing MySQL profiles and their application history are preserved. A verified Firebase identity with the same email and requested role is linked to an unlinked existing profile during sign-in or registration, and any legacy password hash is cleared. Users must have an Email/Password, Google, or Facebook identity in the configured Firebase project to sign in; application passwords are not stored by the server.

Signed-in sessions expire after 10 minutes without activity. The idle timer pauses while the app is in a background tab, while audio/video is actively playing, and on the in-app live-session route so a call or video is not interrupted. API responses for public catalog data use short cache lifetimes; private gallery responses are not cached. Video files are streamed with byte-range support rather than loaded into Node.js memory, and video previews avoid preloading full media.

Response compression and cache headers reduce transfer and repeated public-data requests. Weekly doctor availability is stored in indexed weekday rows; composite indexes support common appointment, payment, and patient-history lookups. Indexes add some write and storage cost, and these changes do not establish a 5,000 requests/second capacity guarantee. Capacity depends on the API host, MySQL limits, CDN, traffic mix, and load testing against production-like infrastructure. Do not increase `DB_POOL_SIZE` beyond the database's available connection budget.

### Production setup

1. Configure a reachable MySQL 8 instance with `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` in `server/.env`. The API uses MySQL as its source of truth; it does not connect to a made-up or bundled database.
2. Create a Firebase project, enable **Authentication → Email/Password**, **Google**, and **Facebook**, keep **Phone** disabled, configure the client values in `client/.env.local`, and set the matching `FIREBASE_PROJECT_ID` on the server. In Meta for Developers, set the Facebook Login Valid OAuth Redirect URI to `https://com-example-myapplicatio-92f83.firebaseapp.com/__/auth/handler` and copy the Facebook app ID and secret into Firebase's Facebook provider settings. Add every deployed frontend hostname under Firebase Authentication's authorized domains. Firebase ID-token signature verification needs the project ID but not a service-account key. For optional token-revocation checks, set `FIREBASE_CHECK_REVOKED=true` and provide Admin credentials through `GOOGLE_APPLICATION_CREDENTIALS` or hosting ADC. Never commit or share the service-account JSON file.
3. Configure an optional SMTP sender only if administrative account-status emails are required. Firebase sends registration verification and password-reset emails itself.
4. Put `GEMINI_API_KEY` only in `server/.env` or the server's secret manager. The `/chat` assistant is limited to website help, does not save conversations, and is not for medical advice. "Enhance with AI" remains a separate writing tool.
5. Set `NODE_ENV=production`, `JWT_SECRET`, `ADMIN_KEY`, and `CLIENT_URL`, then run `npm run migrate` in `server/` and start the API. Production startup requires the Firebase project ID.

### Online deployment checklist

- **Netlify frontend:** connect this GitHub repository and deploy branch `main`. The checked-in `netlify.toml` sets the base directory to `client`, runs `npm run build`, publishes `dist`, and rewrites client-side routes to `index.html`. In Netlify's environment-variable settings, define `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, and `VITE_FIREBASE_APP_ID` using `client/.env.example`, plus `VITE_API_URL` set to the Hostinger API's public HTTPS URL ending in `/api`. Trigger a new deployment after saving build variables.
- **Hostinger API:** create a Node.js Web App connected to this repository's `main` branch, with root directory `server`, Node.js 22 or 24, and start command `npm start`. Add the server settings from `server/.env.example` in Hostinger's environment-variable settings: at minimum `NODE_ENV=production`, `FIREBASE_PROJECT_ID`, `JWT_SECRET`, `ADMIN_KEY`, `CLIENT_URL` (the exact Netlify origin), and `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`. Also add any optional services you use. Hostinger injects configured environment variables into the app; do not upload `.env` files.
- Firebase web variables are public browser configuration; never put Firebase Admin service-account material, MySQL credentials, JWT secrets, SMTP credentials, or provider API secrets in `client/`, Netlify build variables, or any other `VITE_*` variable.
- Back up the existing MySQL database before the first production migration. Run `npm run migrate` once the backup is verified; migrations are additive/idempotent and existing account and appointment records should be retained.
- Add the Netlify hostname to Firebase Authentication's authorized domains and use that same site origin in Hostinger's `CLIENT_URL`. Confirm HTTPS, MySQL network access and firewall rules, email delivery, and a production login for each role before directing users to the deployment.
- Verify the Firebase email templates, authorized domains, Email/Password, Google, and Facebook providers, Facebook OAuth redirect URI, and reset/verification links on the deployed HTTPS origin.

## Zoom setup

1. Go to marketplace.zoom.us → **Develop → Build App → Server-to-Server OAuth**.
2. Add scopes: create, update and delete meetings (`meeting:write:meeting:admin`, `meeting:update:meeting:admin`, `meeting:delete:meeting:admin`, or the classic `meeting:write:admin`).
3. Set `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, and `ZOOM_CLIENT_SECRET` in the server's private environment (locally in `server/.env`; in production, in the backend host's environment settings), then restart the API. Set `ZOOM_HOST_USER` to the licensed Zoom user who should host the meetings, or leave it as `me` for the account owner.
4. The doctor dashboard's integration indicator should show **"Zoom is connected"**. Online appointment confirmation creates a Zoom meeting; doctors receive its host link, while patients and trainees receive only the join link after confirmation. Doctor-created sessions can likewise publish Zoom links to their configured public, trainee, or invited audience.

Without credentials the system still works: the doctor can paste a Zoom/Meet link for appointments and sessions. The additional Zoom **Secret Token** is for webhook verification and is not needed for this app's Server-to-Server OAuth meeting create/update/delete flow; no webhook endpoint is currently configured.
The host (`start_url`) link is stored server-side and returned only to the doctor; patients and trainees only receive the join link, and only after the appointment is confirmed or the session is open to them.

For live sessions, publishing requires a configured Zoom or LiveKit meeting, or an HTTPS meeting link. A provider setup failure leaves the session saved as an unpublished draft and does not notify invitees. Verified, approved accounts receive in-app notifications when a session is published, rescheduled or cancelled, plus 15-minute and start-time reminders; the scheduler checks every 30 seconds. At the scheduled time the doctor still needs to start the session from the dashboard. For Zoom, the host opens the Zoom host link; for LiveKit, the doctor joins the in-app room. LiveKit tokens are short-lived and issued only after the API checks the session's live status and audience access. LiveKit provides browser audio, video, and in-room chat; production camera/microphone access requires HTTPS. This supports live sessions; online patient appointments continue to use Zoom or pasted meeting links.

### LiveKit setup (optional)

1. Create a LiveKit Cloud project or deploy a LiveKit server with the required public WebSocket endpoint and media/TURN networking.
2. Set `LIVEKIT_URL` (for example `wss://<project>.livekit.cloud`), `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` in the server environment. Never put the API secret in client configuration.
3. Run `npm run migrate` in `server/` to apply the meeting-provider schema update, then restart the API.
4. Create a session and select **LiveKit WebRTC room**. Publishing and the existing notification flow remain the same; when the doctor starts the session, authorized attendees can join from the public, trainee, or invitation-only session page.

Room media is relayed by LiveKit (an SFU), not directly peer-to-peer. Configure the LiveKit deployment's network/firewall/TURN requirements for your hosting environment. This app does not automatically record LiveKit rooms; recording requires separately configured LiveKit Egress and a protected recording-storage workflow.

### ImageKit public media CDN (optional)

Set `IMAGEKIT_URL_ENDPOINT` and `IMAGEKIT_PRIVATE_KEY` in the server environment to enable server-side CDN uploads for published public images and videos in the website media library. New eligible uploads and items published later are copied to ImageKit; the local file remains available as a fallback. Patient/KYC documents, profile pictures, and trainee/private media are never uploaded to ImageKit. Run `npm run migrate` after deploying to add the CDN metadata columns.

**Status of the Zoom integration:** OAuth token acquisition, meeting creation, rescheduling, cancellation/deletion, role-specific meeting-link visibility, and fallback links are implemented. Unit tests mock Zoom's API; production still requires valid Zoom credentials and the documented meeting scopes to be configured in the backend host and verified against the Zoom account.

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

**Trainee:** register (verified by Firebase email link, approved by the doctor), see live/upcoming sessions they are authorised for, invitations, past sessions and recordings, book appointments (if the doctor allows it).

**Doctor (also the administrator of the site):**
- Appointments: **accept**, **postpone** (moves the Zoom meeting and notifies the patient), **cancel/decline**, **delete** (soft delete, audit kept), **schedule** an appointment for any registered patient/trainee, check-in / start / complete / no-show, Zoom start link, history.
- Live sessions: create (draft or published), edit/postpone, start/end (live status is set by the host, never by the clock), cancel, delete, Zoom or pasted link, access mode **public / registered trainees / selected participants**, participant checklist, recording link + who can watch.
- Trainees: approve / reject / revoke.
- Schedule: weekly hours per center and for **Online (Zoom)**, time off with reasons, calendar (month/week/day).
- Centers, testimonials, payments, profile, follow-up policy and settings.

## Security model

- Roles and account status are re-checked in MySQL on every protected request. Those requests also require a currently valid, email-verified Firebase ID token that matches the user.
- Status changes follow a server-side state machine (`services/appointments.js` `FLOW`).
- Double booking is prevented by a unique database key as well as by checks.
- Session titles, join links and recordings are filtered by access mode on the server; restricted data is never sent to unauthorised users.
- Firebase stores and validates passwords; the application server does not store passwords. Helmet headers, rate limiting on auth routes, parameterised SQL everywhere.
- Doctor registration documents are stored outside the public folder and served only with the admin key.

## Automated tests

Run `cd server && npm test` for the available auth-policy, AI, LiveKit, and ImageKit unit suites. The Firebase auth tests verify supported providers, verified-email enforcement, identity matching, and server initialization without Admin credentials. Full registration/login/reset/API end-to-end testing requires the Firebase client config, matching project ID, enabled providers, and a dedicated MySQL test database. Admin credentials are needed only if revocation checks are enabled.

The older `tests/api_suite.py` and `tests/api_suite2.py` still use the removed password/OTP login and registration endpoints. They are not compatible with Firebase-only authentication and must not be used as evidence that the current authentication flow works.

```bash
cd server && npm test                       # unit suites; no Firebase account or MySQL database required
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
