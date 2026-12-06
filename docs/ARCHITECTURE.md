# ZarinCare architecture

## Components
```
React (Vite)  --HTTPS/JSON-->  Express API  --mysql2-->  MySQL 8
                                   |
                                   +--> Zoom REST API (server-to-server OAuth)
                                   +--> LiveKit SFU (WebRTC sessions; server-minted access tokens)
                                   +--> Firebase Phone Auth + Gmail SMTP (registration verification)
                                   +--> SMTP / WhatsApp (reset links / local development)
                                   +--> Google Gemini API (website chat and writing enhancement)
```
The browser never talks to Zoom or MySQL. Zoom credentials, LiveKit API secrets, and host-only details stay on the server.

## Server modules (`server/`)
| File | Responsibility |
|---|---|
| `auth.js` | Firebase email/password registration and login, legacy-account linking, email OTP + verified Firebase phone token, password reset, `requireAuth(role)` |
| `services/availability.js` | weekly hours per center + virtual "online" center, time off, slot generation |
| `services/appointments.js` | create, state machine, postpone, delete, follow-up policy, audit events |
| `services/meetings.js` | MeetingProvider: `zoom` (S2S OAuth), `livekit` (WebRTC room), and `manual` link; host/join link separation |
| `services/livekit.js` | LiveKit configuration, room links, and short-lived access-token grants |
| `routes/public.js` · `patient.js` · `doctor.js` · `sessions.js` | HTTP endpoints by audience |
| `migrate.js`, `seed.js`, `sql/schema.sql` | schema, demo data, legacy JSON import |

## Database (MySQL)
```mermaid
erDiagram
  users ||--o| patient_profiles : has
  users ||--o| doctor_profiles : has
  users ||--o| trainee_profiles : has
  users ||--o{ appointments : "doctor / patient"
  centers ||--o{ appointments : at
  appointments ||--o| meetings : "online"
  appointments ||--o{ payments : bills
  appointments ||--o{ appointment_events : audit
  appointments ||--o| appointments : "follow_up_of"
  users ||--o{ sessions : hosts
  sessions ||--o| meetings : "zoom / LiveKit / manual"
  sessions ||--o{ session_participants : invites
  users ||--o{ session_participants : invited
  users ||--o{ availability_weekly : sets
  users ||--o{ time_off : takes
  users ||--o{ notifications : receives
```
Key constraints: unique `slot_key` (generated column) prevents two live appointments for one doctor/date/time; a `CHECK` ensures a meeting belongs to exactly one appointment **or** one session; foreign keys everywhere; sequential codes (`APT-2026-001`) come from a transactional counter table.

## Appointment lifecycle (enforced on the server)
```
pending -> confirmed -> checked-in -> in-consultation -> completed
   |           |             |
   +-> cancelled   +-> no-show / cancelled
```
Accepting an online appointment creates the Zoom meeting; postponing patches it; cancelling or deleting removes it. If Zoom is unreachable the booking change is still saved and a warning is shown.

## Follow-up rule
`type = Follow-up` is free only if the patient has a **completed, non-follow-up** consultation with that doctor within the configured window (default 30 days) and that consultation has fewer than the allowed free follow-ups (default 1). The new appointment stores `follow_up_of` and `fee_waived`; no invoice is created. Otherwise the normal fee applies and the reason is shown.

## Session access
| Mode | Who may see title / join link / recording |
|---|---|
| public | everyone can see the session listing; a LiveKit join link is issued only while the host has the session live |
| trainees | approved, signed-in trainees (and the host) |
| selected | only trainees in `session_participants` (and the host) |
Recording access is a separate setting. "Live" is set only by the host's Start action.

LiveKit room tokens are issued only for a live session after applying the same public/trainee/selected-participant checks. The room name is the session ID; the client receives a short-lived participant token, never the API secret. LiveKit's SFU carries browser audio/video and optional data chat. Online appointments continue to use Zoom or manual links.

## Decentralised technology: what is and is not used
- **Implemented:** none. This version contains no blockchain, wallet, token or smart contract.
- **Meetings:** Zoom is centrally hosted. LiveKit is used as the configured SFU for browser WebRTC live sessions; its server URL and API credentials must be provisioned separately. WebRTC media is not peer-to-peer in this configuration.
- **Identity:** accounts are conventional (JWT + database). They are not decentralised identity. DIDs / verifiable credentials for trainee certificates are a possible future, optional addition.
- **Storage:** IPFS would only be suitable for public educational material. Patient records, prescriptions, messages and private recordings must stay in access-controlled storage.
The platform is therefore a conventional, access-controlled healthcare application; any future decentralised parts would be selected, optional components.

## Verification and Gemini assistant
- In production, the client uses Firebase Email/Password for credentials and Firebase Phone Authentication with reCAPTCHA for SMS verification. The API verifies Firebase ID tokens with Firebase Admin and checks the phone number against the MySQL account.
- Email verification codes are sent through Gmail SMTP. The account is marked verified only after the email code and Firebase phone token both pass. Local development without Firebase retains the legacy email/WhatsApp code path and is not suitable for production.
- Existing password accounts are linked to Firebase after a successful legacy-password login; the one-time link token is short-lived, and the legacy password hash is cleared when linking succeeds. New password accounts are created by the Firebase client SDK, and only the Firebase UID is stored with the application profile. Application JWTs continue to carry role/profile authorization after Firebase login.
- Firebase web configuration is public client configuration; Firebase Admin credentials and Gemini API keys stay on the server. Production startup requires Firebase project and Gmail SMTP settings.
- The `/chat` assistant is an authenticated, non-persistent website-navigation helper. It does not answer clinical questions or have access to account data. The existing AI writing-enhancement endpoint remains a separate feature.

## Files, media and website content (added in v7)
```mermaid
erDiagram
  users ||--o| files : "photo_file_id"
  files ||--o{ media_items : "file_id"
  media_categories ||--o{ media_items : groups
  media_items }o--|| files : stored_as
  site_settings }o--o{ files : "logo, favicon, hero, doctor photo"
  users ||--o{ audit_log : actor
```
- `files` holds metadata only (owner, purpose, MIME from the real bytes, size, SHA-256, random storage name). The bytes live in `server/storage/`, which is never served statically.
- `GET /api/files/:id` is the single read path: signed link, site branding, published public media, or a permitted signed-in user. Everything else returns 404.
- `media_items` is the one source for the homepage slider (`featured` + `public` + live), the public gallery (`public`, plus `trainees` for signed-in trainees) and the admin library (all). `private` items are never served publicly, even when featured.
- `site_settings` stores one JSON document per content group (identity, hero, doctor, qualifications, positions, statistics, services, about, section order/visibility, footer). Built-in defaults apply until a group is edited.
- Significant admin actions (media, site content, profile pictures, categories, social links) write rows to `audit_log`.
- Migrations: `sql/schema.sql` (base) plus numbered files in `sql/migrations/`, recorded in `schema_migrations`.
