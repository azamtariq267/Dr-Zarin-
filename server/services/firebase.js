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

export async function verifyFirebasePhoneToken(token) {
  if (typeof token !== "string" || !token) throw new ApiError(400, "Verify your phone number by SMS first.");
  try {
    const claims = await firebaseAuth().verifyIdToken(token, true);
    if (typeof claims.phone_number !== "string") throw new ApiError(400, "The SMS verification did not include a phone number.");
    return claims.phone_number;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (["auth/argument-error", "auth/id-token-expired", "auth/id-token-revoked", "auth/invalid-id-token"].includes(error?.code)) {
      throw new ApiError(400, "The SMS code is invalid or expired. Request a new code.");
    }
    console.error("Firebase phone verification is unavailable:", error?.code || error?.message || "unknown error");
    throw new ApiError(503, "Phone verification is temporarily unavailable. Please try again later.");
  }
}
