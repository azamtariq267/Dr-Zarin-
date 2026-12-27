import { test } from "node:test";
import assert from "node:assert/strict";
process.env.FIREBASE_PROJECT_ID ||= "zarincare-auth-test";
const { isSupportedFirebaseProvider, isVerifiedFirebaseIdentity, isVerifiedSocialFirebaseIdentity, verifyFirebaseIdToken } = await import("../services/firebase.js");

const user = { firebaseUid: "firebase-uid", email: "person@example.com", verified: true };
const claims = {
  uid: user.firebaseUid,
  email: user.email,
  email_verified: true,
  firebase: { sign_in_provider: "password" },
};

test("accepts verified email/password, Google, and Facebook identities", () => {
  assert.equal(isSupportedFirebaseProvider(claims), true);
  assert.equal(isVerifiedFirebaseIdentity(claims, user), true);
  assert.equal(isVerifiedFirebaseIdentity({ ...claims, firebase: { sign_in_provider: "google.com" } }, user), true);
  assert.equal(isVerifiedFirebaseIdentity({ ...claims, firebase: { sign_in_provider: "facebook.com" } }, user), true);
  assert.equal(isVerifiedSocialFirebaseIdentity({ ...claims, firebase: { sign_in_provider: "google.com" } }), true);
  assert.equal(isVerifiedSocialFirebaseIdentity({ ...claims, firebase: { sign_in_provider: "facebook.com" } }), true);
});

test("rejects unverified and unsupported Firebase identities", () => {
  assert.equal(isVerifiedFirebaseIdentity({ ...claims, email_verified: false }, user), false);
  assert.equal(isVerifiedFirebaseIdentity({ ...claims, firebase: { sign_in_provider: "phone" } }, user), false);
  assert.equal(isSupportedFirebaseProvider({ firebase: { sign_in_provider: "phone" } }), false);
  assert.equal(isVerifiedSocialFirebaseIdentity({ ...claims, email_verified: false, firebase: { sign_in_provider: "google.com" } }), false);
  assert.equal(isVerifiedSocialFirebaseIdentity({ ...claims, firebase: { sign_in_provider: "password" } }), false);
});

test("rejects a token that does not match the stored account", () => {
  assert.equal(isVerifiedFirebaseIdentity({ ...claims, uid: "another-user" }, user), false);
  assert.equal(isVerifiedFirebaseIdentity({ ...claims, email: "another@example.com" }, user), false);
  assert.equal(isVerifiedFirebaseIdentity(claims, { ...user, verified: false }), false);
});

test("Firebase ID-token verification initializes without service-account credentials", async () => {
  await assert.rejects(verifyFirebaseIdToken("not-a-firebase-token"), (error) => {
    assert.equal(error.status, 401);
    assert.match(error.message, /session expired/i);
    return true;
  });
});
