import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { ApiError } from "../util.js";

const projectId = process.env.FIREBASE_PROJECT_ID;

export const firebasePhoneAuthEnabled = () => Boolean(projectId);

function firebaseAuth() {
  if (!projectId) throw new ApiError(503, "Firebase phone verification is not configured on this server.");
  const app = getApps().find((item) => item.name === "zarincare-auth")
    || initializeApp({ credential: applicationDefault(), projectId }, "zarincare-auth");
  return getAuth(app);
}

export async function verifyFirebaseIdToken(token) {
  if (typeof token !== "string" || !token) throw new ApiError(400, "Sign in with Firebase first.");
  try {
    return await firebaseAuth().verifyIdToken(token, true);
  } catch (error) {
    if (["auth/argument-error", "auth/id-token-expired", "auth/id-token-revoked", "auth/invalid-id-token"].includes(error?.code)) {
      throw new ApiError(401, "Your Firebase session expired. Sign in again.");
    }
    console.error("Firebase authentication is unavailable:", error?.code || error?.message || "unknown error");
    throw new ApiError(503, "Firebase authentication is temporarily unavailable. Please try again later.");
  }
}

export async function setFirebasePassword(uid, password) {
  try {
    await firebaseAuth().updateUser(uid, { password });
  } catch (error) {
    console.error("Firebase password update failed:", error?.code || error?.message || "unknown error");
    throw new ApiError(503, "Password update is temporarily unavailable. Please try again later.");
  }
}

export async function verifyFirebasePhoneToken(token) {
  const claims = await verifyFirebaseIdToken(token);
  if (typeof claims.phone_number !== "string") throw new ApiError(400, "The SMS verification did not include a phone number.");
  return claims.phone_number;
}
