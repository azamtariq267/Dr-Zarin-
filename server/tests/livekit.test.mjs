import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const keys = ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"];
const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
const originalNodeEnv = process.env.NODE_ENV;
const configure = () => Object.assign(process.env, {
  LIVEKIT_URL: "wss://livekit.example.test",
  LIVEKIT_API_KEY: "unit-test-key",
  LIVEKIT_API_SECRET: "unit-test-secret",
});
const { createLiveKitMeeting, createLiveKitToken, livekitConfigured } = await import("../services/livekit.js");

afterEach(() => {
  for (const key of keys) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
});

test("creates an in-app room link without exposing provider credentials", () => {
  configure();
  const meeting = createLiveKitMeeting({ sessionId: "s_test-session" });
  assert.equal(meeting.provider, "livekit");
  assert.equal(meeting.providerMeetingId, "s_test-session");
  assert.equal(meeting.joinUrl, "/live-session/s_test-session");
  assert.equal(meeting.startUrl, meeting.joinUrl);
  assert.equal(meeting.passcode, null);
});

test("issues a room-scoped token with chat permissions matching the session", async () => {
  configure();
  const { serverUrl, token } = await createLiveKitToken({
    roomName: "s_test-session",
    identity: "user-1",
    name: "Test attendee",
    ttlMinutes: 45,
    chatEnabled: false,
  });
  const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
  assert.equal(serverUrl, "wss://livekit.example.test");
  assert.equal(payload.sub, "user-1");
  assert.equal(payload.name, "Test attendee");
  assert.equal(payload.video.room, "s_test-session");
  assert.equal(payload.video.roomJoin, true);
  assert.equal(payload.video.canPublish, true);
  assert.equal(payload.video.canSubscribe, true);
  assert.equal(payload.video.canPublishData, false);
  assert.ok(payload.exp - payload.nbf <= 45 * 60);
  assert.ok(!token.includes("unit-test-secret"));
});

test("refuses to create LiveKit rooms without server credentials", () => {
  for (const key of keys) delete process.env[key];
  assert.throws(() => createLiveKitMeeting({ sessionId: "s_test-session" }), /LIVEKIT_URL/);
});

test("requires a secure WebSocket endpoint in production", () => {
  configure();
  process.env.NODE_ENV = "production";
  process.env.LIVEKIT_URL = "ws://livekit.example.test";
  assert.equal(livekitConfigured(), false);
  assert.throws(() => createLiveKitMeeting({ sessionId: "s_test-session" }), /wss:\/\/ is required in production/);
});
