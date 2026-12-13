import { test } from "node:test";
import assert from "node:assert/strict";
import { firebaseErrorMessage } from "../src/lib/firebase-errors.js";
import { hasStrongPassword, PASSWORD_ERROR } from "../src/lib/validation.js";

test("explains invalid email/password credentials and Google sign-in paths", () => {
  const error = { code: "auth/invalid-credential" };
  assert.match(firebaseErrorMessage(error, "password"), /password were not accepted/i);
  assert.match(firebaseErrorMessage(error, "password"), /Google/i);
  assert.match(firebaseErrorMessage(error, "google"), /Google did not accept/i);
});

test("explains Firebase project, provider, domain, and network errors", () => {
  assert.match(firebaseErrorMessage({ code: "auth/invalid-api-key" }), /web API key/i);
  assert.match(firebaseErrorMessage({ code: "auth/operation-not-allowed" }), /provider is disabled/i);
  assert.match(firebaseErrorMessage({ code: "auth/unauthorized-domain" }), /authorized/i);
  assert.match(firebaseErrorMessage({ code: "auth/network-request-failed" }), /internet connection/i);
});

test("password requirements and displayed validation message agree", () => {
  assert.equal(hasStrongPassword("Str0ng#Pass"), true);
  assert.equal(hasStrongPassword("password"), false);
  assert.match(PASSWORD_ERROR, /uppercase and lowercase.*number.*symbol/i);
});
