// Unit tests for services/ai.js against a LOCAL stand-in (tests/mock-gemini.mjs). They prove our error handling,
// retry and mapping logic - they do NOT prove the real Gemini service works. Use `npm run ai:check` for that.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";

process.env.GEMINI_API_KEY = "testkey";
process.env.GEMINI_MODEL = "gemini-test";
process.env.GEMINI_API_BASE = "http://localhost:9998";
process.env.AI_RETRY_BASE_MS = "5";
process.env.AI_TIMEOUT_MS = "400";
const { chatWithGemini, enhanceText, classify } = await import("../services/ai.js");

let mock;
before(async () => { mock = spawn("node", ["tests/mock-gemini.mjs"], { stdio: "ignore" }); await wait(500); });
after(() => mock.kill());

const run = (text) => enhanceText({ text, system: "Polish the text." });
const fails = async (text, status, code) => {
  await assert.rejects(run(text), (e) => { assert.equal(e.status, status); assert.equal(e.extra.code, code); assert.ok(!/testkey|models\//.test(e.message)); return true; });
};

test("normal text returns a suggestion", async () => assert.equal(await run("our surgeon do many operation"), "Improved: our surgeon do many operation"));
test("website chat returns a Gemini reply", async () => assert.equal(await chatWithGemini([{ role: "user", content: "Where do I book an appointment?" }]), "Improved: Where do I book an appointment?"));
test("a temporary 503 is retried and then succeeds", async () => assert.match(await run("hello [[503-once]]"), /^Improved:/));
test("a permanent 503 gives up after bounded retries", () => fails("hello [[503]]", 503, "AI_TEMPORARILY_UNAVAILABLE"));
test("quota (429) is reported and not retried", () => fails("hello [[429]]", 429, "AI_QUOTA_REACHED"));
test("unknown model is reported separately", () => fails("hello [[404]]", 502, "AI_MODEL_UNAVAILABLE"));
test("invalid key is reported separately", () => fails("hello [[400key]]", 502, "AI_KEY_REJECTED"));
test("a slow service times out", () => fails("hello [[slow]]", 504, "AI_TIMEOUT"));
test("an empty answer is an error, not a blank suggestion", () => fails("hello [[empty]]", 502, "AI_EMPTY_RESPONSE"));
test("a safety block is reported", () => fails("hello [[block]]", 422, "AI_BLOCKED"));
test("missing key is reported as not configured", async () => {
  const key = process.env.GEMINI_API_KEY; delete process.env.GEMINI_API_KEY;
  await fails("hello world", 503, "AI_NOT_CONFIGURED"); process.env.GEMINI_API_KEY = key;
});
test("classifier separates credential, model, quota and transient errors", () => {
  assert.equal(classify({ status: 403, message: "x" }).kind, "key");
  assert.equal(classify({ status: 404, message: "x" }).kind, "model");
  assert.equal(classify({ status: 429, message: "x" }).kind, "quota");
  assert.equal(classify({ status: 503, message: "x" }).kind, "transient");
  assert.equal(classify({ status: 400, message: "bad schema" }).kind, "bad_request");
  assert.equal(classify({ message: "fetch failed", cause: { code: "ECONNREFUSED" } }).kind, "network");
});
