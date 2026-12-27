import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const keys = ["ZOOM_ACCOUNT_ID", "ZOOM_CLIENT_ID", "ZOOM_CLIENT_SECRET", "ZOOM_HOST_USER", "ZOOM_OAUTH_BASE", "ZOOM_API_BASE"];
const originalEnv = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;
const { createZoom, meetingView, zoomConfigured } = await import("../services/meetings.js");

afterEach(() => {
  for (const key of keys) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
  globalThis.fetch = originalFetch;
});

test("creates Zoom meetings with server-to-server OAuth and Pakistan time", async () => {
  Object.assign(process.env, {
    ZOOM_ACCOUNT_ID: "account-test",
    ZOOM_CLIENT_ID: "client-test",
    ZOOM_CLIENT_SECRET: "secret-test",
    ZOOM_HOST_USER: "doctor@example.com",
  });
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).startsWith("https://zoom.us/oauth/token?")) {
      return Response.json({ access_token: "access-test", expires_in: 3600 });
    }
    return Response.json({
      id: 12345,
      join_url: "https://zoom.us/j/12345",
      start_url: "https://zoom.us/s/12345",
      password: "meeting-pass",
    }, { status: 201 });
  };

  assert.equal(zoomConfigured(), true);
  const meeting = await createZoom({
    topic: "Online consultation",
    startAt: "2026-12-30 14:30:00",
    durationMin: 30,
    agenda: "Consultation",
  });

  assert.deepEqual(meeting, {
    provider: "zoom",
    providerMeetingId: "12345",
    joinUrl: "https://zoom.us/j/12345",
    startUrl: "https://zoom.us/s/12345",
    passcode: "meeting-pass",
  });
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /grant_type=account_credentials/);
  assert.match(calls[0].url, /account_id=account-test/);
  assert.equal(calls[0].options.headers.Authorization, `Basic ${Buffer.from("client-test:secret-test").toString("base64")}`);
  assert.equal(calls[1].url, "https://api.zoom.us/v2/users/doctor%40example.com/meetings");
  assert.equal(calls[1].options.headers.Authorization, "Bearer access-test");
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    topic: "Online consultation",
    type: 2,
    start_time: "2026-12-30T14:30:00",
    duration: 30,
    timezone: "Asia/Karachi",
    agenda: "Consultation",
    settings: {
      host_video: true,
      participant_video: true,
      join_before_host: false,
      waiting_room: true,
      mute_upon_entry: true,
      approval_type: 2,
      auto_recording: "none",
    },
  });

  const participantView = meetingView({
    id: "mt_test",
    provider: "zoom",
    status: "scheduled",
    start_at: "2026-12-30 14:30:00",
    duration_min: 30,
    join_url: meeting.joinUrl,
    start_url: meeting.startUrl,
    passcode: meeting.passcode,
  });
  const doctorView = meetingView({
    id: "mt_test",
    provider: "zoom",
    status: "scheduled",
    start_at: "2026-12-30 14:30:00",
    duration_min: 30,
    join_url: meeting.joinUrl,
    start_url: meeting.startUrl,
    passcode: meeting.passcode,
  }, { host: true });
  assert.equal(participantView.hostUrl, undefined);
  assert.equal(participantView.joinUrl, meeting.joinUrl);
  assert.equal(doctorView.hostUrl, meeting.startUrl);

  await createZoom({ topic: "Second consultation", startAt: "2026-12-31 10:00:00", durationMin: 45 });
  assert.equal(calls.filter(({ url }) => url.includes("/oauth/token?")).length, 1, "OAuth access token is reused");
});

test("does not expose meeting join links before the participant can join", () => {
  const meeting = {
    id: "mt_test",
    provider: "zoom",
    status: "scheduled",
    start_at: "2026-12-30 14:30:00",
    duration_min: 30,
    join_url: "https://zoom.us/j/12345",
    start_url: "https://zoom.us/s/12345",
    passcode: "meeting-pass",
  };

  assert.equal(meetingView(meeting, { joinable: false }).joinUrl, undefined);
  assert.equal(meetingView({ ...meeting, status: "cancelled" }).joinUrl, undefined);
  assert.equal(meetingView(meeting, { host: true }).hostUrl, meeting.start_url);
});
