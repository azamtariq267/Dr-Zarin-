import { hasStrongPassword, PASSWORD_ERROR } from "./validation";

export const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseConfigured = ["apiKey", "authDomain", "projectId", "appId"].every((key) => Boolean(config[key]));

let authPromise;
export function getFirebaseAuth() {
  if (!firebaseConfigured) return Promise.reject(new Error("Firebase is not configured."));
  if (!authPromise) {
    authPromise = Promise.all([import("@firebase/app"), import("@firebase/auth")]).then(([appSdk, authSdk]) => {
      const app = appSdk.getApps().find((item) => item.name === "[DEFAULT]") || appSdk.initializeApp(config);
      return { auth: authSdk.getAuth(app), ...authSdk };
    });
  }
  return authPromise;
}

export async function createFirebaseAccount(email, password) {
  const sdk = await getFirebaseAuth();
  const result = await sdk.createUserWithEmailAndPassword(sdk.auth, email.trim().toLowerCase(), password);
  return { user: result.user, idToken: await result.user.getIdToken(), sdk };
}

export async function createOrSignInFirebaseAccount(email, password) {
  try {
    return await createFirebaseAccount(email, password);
  } catch (error) {
    if (error.code !== "auth/email-already-in-use") throw error;
    return signInFirebaseAccount(email, password);
  }
}

export async function signInFirebaseAccount(email, password) {
  const sdk = await getFirebaseAuth();
  const result = await sdk.signInWithEmailAndPassword(sdk.auth, email.trim().toLowerCase(), password);
  return { user: result.user, idToken: await result.user.getIdToken(), sdk };
}

export async function getCurrentFirebaseUser() {
  const sdk = await getFirebaseAuth();
  if (typeof sdk.auth.authStateReady === "function") await sdk.auth.authStateReady();
  return { sdk, user: sdk.auth.currentUser };
}

export async function getCurrentFirebaseIdToken() {
  const { user } = await getCurrentFirebaseUser();
  return user ? user.getIdToken() : null;
}

export async function sendFirebaseEmailVerification(user, role = "patient") {
  const sdk = await getFirebaseAuth();
  await sdk.sendEmailVerification(user, {
    url: `${window.location.origin}/verify-email?role=${encodeURIComponent(role)}`,
    handleCodeInApp: false,
  });
}

export async function signInWithGoogle() {
  const sdk = await getFirebaseAuth();
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const result = await sdk.signInWithPopup(sdk.auth, provider);
  return { user: result.user, idToken: await result.user.getIdToken(), sdk };
}

export async function signInWithFacebook() {
  const sdk = await getFirebaseAuth();
  const provider = new sdk.FacebookAuthProvider();
  provider.addScope("email");
  const result = await sdk.signInWithPopup(sdk.auth, provider);
  return { user: result.user, idToken: await result.user.getIdToken(), sdk };
}

export async function updateFirebasePassword(password) {
  const sdk = await getFirebaseAuth();
  if (!sdk.auth.currentUser) throw new Error("Please sign in again before changing your password.");
  if (!hasStrongPassword(password)) throw new Error(PASSWORD_ERROR);
  await sdk.updatePassword(sdk.auth.currentUser, password);
}

export async function sendFirebasePasswordReset(email) {
  const sdk = await getFirebaseAuth();
  await sdk.sendPasswordResetEmail(sdk.auth, email.trim().toLowerCase(), {
    url: `${window.location.origin}/reset-password?firebase=1`,
    handleCodeInApp: false,
  });
}
