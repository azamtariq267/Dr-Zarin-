import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { firebaseConfigured, getFirebaseAuth } from "../lib/firebase";
import { isLiveSessionPath, isSessionExpired } from "../lib/session-timeout";

const Ctx = createContext(null);
const ACTIVITY_KEY = "zc_last_activity";
const EXPIRED_MESSAGE = "Session expired. Please log in again.";
const reportExpiredSession = () => window.setTimeout(() => {
  window.dispatchEvent(new CustomEvent("zarincare:api-message", { detail: { type: "error", message: EXPIRED_MESSAGE } }));
}, 0);

export function AuthProvider({ children }) {
  const { pathname } = useLocation();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const signOut = useCallback(() => {
    localStorage.removeItem("zc_token");
    localStorage.removeItem(ACTIVITY_KEY);
    setUser(null);
    if (firebaseConfigured) {
      getFirebaseAuth().then((sdk) => sdk.signOut(sdk.auth)).catch((error) => console.error("Firebase sign-out failed:", error?.code || error?.message || "unknown error"));
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem("zc_token")) { setReady(true); return; }
    let lastActivity = localStorage.getItem(ACTIVITY_KEY);
    if (!lastActivity) {
      lastActivity = String(Date.now());
      localStorage.setItem(ACTIVITY_KEY, lastActivity);
    }
    if (isSessionExpired(lastActivity)) {
      signOut();
      reportExpiredSession();
      setReady(true);
      return;
    }
    api("/me").then(setUser).catch((error) => {
      if (error.sessionExpired) {
        signOut();
        reportExpiredSession();
      } else localStorage.removeItem("zc_token");
    }).finally(() => setReady(true));
  }, [signOut]);

  const signIn = useCallback((token, nextUser) => {
    localStorage.setItem("zc_token", token);
    localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    setUser(nextUser);
  }, []);

  useEffect(() => {
    if (!ready || !user) return undefined;
    let expired = false;
    let lastWrite = 0;
    const recordActivity = () => {
      const now = Date.now();
      if (now - lastWrite < 5000) return;
      lastWrite = now;
      localStorage.setItem(ACTIVITY_KEY, String(now));
    };
    const activeMediaPlaying = () => [...document.querySelectorAll("video, audio")]
      .some((media) => !media.paused && !media.ended);
    const checkIdle = () => {
      if (expired || document.hidden || isLiveSessionPath(pathname)) {
        if (isLiveSessionPath(pathname)) recordActivity();
        return;
      }
      if (activeMediaPlaying()) {
        recordActivity();
        return;
      }
      if (!isSessionExpired(localStorage.getItem(ACTIVITY_KEY))) return;
      expired = true;
      signOut();
      reportExpiredSession();
    };
    const onVisibilityChange = () => {
      if (!document.hidden) recordActivity();
    };
    const activityEvents = ["pointerdown", "keydown", "touchstart", "wheel"];
    activityEvents.forEach((event) => window.addEventListener(event, recordActivity, { passive: true }));
    document.addEventListener("visibilitychange", onVisibilityChange);
    const timer = window.setInterval(checkIdle, 15_000);
    const sessionExpired = () => {
      if (expired) return;
      expired = true;
      signOut();
      window.dispatchEvent(new CustomEvent("zarincare:api-message", { detail: { type: "error", message: EXPIRED_MESSAGE } }));
    };
    window.addEventListener("zarincare:session-expired", sessionExpired);
    return () => {
      window.clearInterval(timer);
      activityEvents.forEach((event) => window.removeEventListener(event, recordActivity));
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("zarincare:session-expired", sessionExpired);
    };
  }, [pathname, ready, signOut, user]);

  return <Ctx.Provider value={{ user, setUser, ready, signIn, signOut }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
