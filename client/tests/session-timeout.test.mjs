import { test } from "node:test";
import assert from "node:assert/strict";
import { AUTH_IDLE_TIMEOUT_MS, isLiveSessionPath, isSessionExpired } from "../src/lib/session-timeout.js";

test("expires an authenticated session after ten minutes without activity", () => {
  const lastActivity = 1_000_000;
  assert.equal(AUTH_IDLE_TIMEOUT_MS, 600_000);
  assert.equal(isSessionExpired(lastActivity, lastActivity + AUTH_IDLE_TIMEOUT_MS - 1), false);
  assert.equal(isSessionExpired(lastActivity, lastActivity + AUTH_IDLE_TIMEOUT_MS), true);
});

test("does not treat a missing or invalid activity timestamp as expired", () => {
  assert.equal(isSessionExpired(null, 1_000_000), false);
  assert.equal(isSessionExpired("not-a-timestamp", 1_000_000), false);
});

test("identifies LiveKit session routes for inactivity exemption", () => {
  assert.equal(isLiveSessionPath("/live-session/abc"), true);
  assert.equal(isLiveSessionPath("/patient/appointments"), false);
});
