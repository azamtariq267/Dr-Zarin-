export function firebaseErrorMessage(error, flow = "generic") {
  const code = error?.code;
  if (!code) return error?.message || "The request failed. Please try again.";

  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    if (flow === "password") return "The email and password were not accepted. Check both; if you registered with Google or Facebook, use that sign-in option. Otherwise, use Forgot password to reset your password.";
    if (flow === "google" || flow === "facebook") return `${flow === "google" ? "Google" : "Facebook"} did not accept this sign-in. Close the window and choose the account linked to your ZarinCare profile.`;
    return "Firebase could not verify this request. Check the Firebase web configuration and try again.";
  }
  if (code === "auth/invalid-api-key") return "Firebase rejected the web API key. Check that the client Firebase configuration matches your Firebase project.";
  if (code === "auth/operation-not-allowed") return "This sign-in provider is disabled in Firebase Authentication. Enable the requested provider in Firebase Console.";
  if (code === "auth/unauthorized-domain") return "This website domain is not authorized in Firebase Authentication. Add it under Authorized domains.";
  if (code === "auth/popup-blocked") return "Your browser blocked the sign-in window. Allow pop-ups for this site and try again.";
  if (code === "auth/popup-closed-by-user") return "Social sign-in was canceled.";
  if (code === "auth/account-exists-with-different-credential") return "This email already uses another sign-in method. Sign in with that method first.";
  if (code === "auth/email-already-in-use") return "An account already uses this email. Sign in instead, or reset its password.";
  if (code === "auth/weak-password") return "Choose a stronger password and try again.";
  if (code === "auth/too-many-requests") return "There have been too many attempts. Wait a few minutes, then try again.";
  if (code === "auth/network-request-failed") return "Could not reach Firebase. Check your internet connection and try again.";
  if (code === "auth/user-disabled") return "This Firebase account is disabled. Contact the site administrator.";
  return error?.message || "Firebase Authentication failed. Please try again.";
}
