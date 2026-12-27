import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { ApiError } from "../util.js";

const projectId = process.env.FIREBASE_PROJECT_ID;
const SUPPORTED_PROVIDERS = new Set(["password", "google.com", "facebook.com"]);

export function isSupportedFirebaseProvider(claims) {
  return SUPPORTED_PROVIDERS.has(claims?.firebase?.sign_in_provider);
}

export function isVerifiedSocialFirebaseIdentity(claims) {
  return ["google.com", "facebook.com"].includes(claims?.firebase?.sign_in_provider)
    && Boolean(claims?.uid && claims?.email && claims.email_verified === true);
}

export function isVerifiedFirebaseIdentity(claims, user) {
  return Boolean(
    user?.verified === true
    && user.firebaseUid
    && claims?.email_verified === true
    && claims.uid === user.firebaseUid
    && String(claims.email || "").toLowerCase() === String(user.email || "").toLowerCase()
    && isSupportedFirebaseProvider(claims),
  );
}

function firebaseAuth() {
  if (!projectId) throw new ApiError(503, "Firebase Authentication is not configured on this server.");
  const app = getApps().find((item) => item.name === "zarincare-auth")
    || initializeApp({ projectId }, "zarincare-auth");
  return getAuth(app);
}

export async function verifyFirebaseIdToken(token) {
  if (typeof token !== "string" || !token) throw new ApiError(400, "Sign in with Firebase first.");
  try {
    return await firebaseAuth().verifyIdToken(token, process.env.FIREBASE_CHECK_REVOKED === "true");
  } catch (error) {
    if (["auth/argument-error", "auth/id-token-expired", "auth/id-token-revoked", "auth/invalid-id-token"].includes(error?.code)) {
      throw new ApiError(401, "Your Firebase session expired. Sign in again.");
    }
    console.error("Firebase authentication is unavailable:", error?.code || error?.message || "unknown error");
    throw new ApiError(503, "Firebase authentication is temporarily unavailable. Please try again later.");
  }
}
