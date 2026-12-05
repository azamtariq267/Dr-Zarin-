export const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseConfigured = Object.values(config).every(Boolean);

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
