import { getCurrentFirebaseIdToken } from "./firebase";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
export const getToken = () => localStorage.getItem("zc_token");

function notify(type, message) {
  window.dispatchEvent(new CustomEvent("zarincare:api-message", { detail: { type, message } }));
}

function successMessage(method, path, data) {
  if (typeof data?.message === "string" && data.message.trim()) return data.message;
  if (method === "POST" && path === "/patient/appointments") return "Appointment request submitted successfully.";
  if (path.includes("/sessions")) return "Session action completed successfully.";
  if (path.includes("/password")) return "Password changed successfully.";
  return {
    POST: "Operation completed successfully.",
    PUT: "Changes saved successfully.",
    PATCH: "Changes saved successfully.",
    DELETE: "Deleted successfully.",
  }[method] || "Operation completed successfully.";
}

function shouldNotifySuccess(method, path) {
  return method !== "GET" && !path.startsWith("/auth/") && !path.startsWith("/ai/");
}

function reportError(error, enabled) {
  if (enabled) notify("error", error.message || "The request failed. Please try again.");
  return error;
}

async function readResponse(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}
function responseError(data, response, action) {
  const serverMessage = [data?.message, data?.error].find((value) => typeof value === "string" && value.trim());
  const message = serverMessage || response.statusText || `${action} failed (${response.status})`;
  const error = new Error(message);
  error.data = data;
  error.status = response.status;
  return error;
}

function handleUnauthorized(response, token, error, path) {
  if (response.status !== 401 || !token || path.startsWith("/auth/")) return error;
  error.sessionExpired = true;
  window.dispatchEvent(new CustomEvent("zarincare:session-expired"));
  return error;
}

export async function api(path, options = {}) {
  const { notify: notifyResponse = true, ...requestOptions } = options;
  const method = (requestOptions.method || "GET").toUpperCase();
  const showSuccess = notifyResponse && shouldNotifySuccess(method, path);
  const token = getToken();
  try {
    const firebaseIdToken = token ? await getCurrentFirebaseIdToken() : null;
    const res = await fetch(`${API_BASE}${path}`, {
      ...requestOptions,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(firebaseIdToken ? { "X-Firebase-ID-Token": firebaseIdToken } : {}),
        ...(requestOptions.headers || {}),
      },
      body: requestOptions.body && typeof requestOptions.body !== "string" ? JSON.stringify(requestOptions.body) : requestOptions.body,
    });
    const data = await readResponse(res);
    if (!res.ok) throw handleUnauthorized(res, token, responseError(data, res, "Request"), path);
    if (showSuccess) notify("success", successMessage(method, path, data));
    return data;
  } catch (error) {
    throw reportError(error, notifyResponse && !error.sessionExpired);
  }
}

// Multipart upload (files). Do not set Content-Type: the browser adds the multipart boundary.
export async function upload(path, formData, method = "POST", { notify: notifyResponse = true } = {}) {
  const token = getToken();
  try {
    const firebaseIdToken = token ? await getCurrentFirebaseIdToken() : null;
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(firebaseIdToken ? { "X-Firebase-ID-Token": firebaseIdToken } : {}),
      },
      body: formData,
    });
    const data = await readResponse(res);
    if (!res.ok) throw handleUnauthorized(res, token, responseError(data, res, "Upload"), path);
    if (notifyResponse && shouldNotifySuccess(method.toUpperCase(), path)) notify("success", successMessage(method.toUpperCase(), path, data));
    return data;
  } catch (error) {
    throw reportError(error, notifyResponse && !error.sessionExpired);
  }
}

// Upload with progress (large videos): onProgress(0..100).
export async function uploadProgress(path, formData, onProgress, method = "POST", { notify: notifyResponse = true } = {}) {
  const token = getToken();
  const firebaseIdToken = token ? await getCurrentFirebaseIdToken() : null;
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open(method, `${API_BASE}${path}`);
    if (token) x.setRequestHeader("Authorization", `Bearer ${token}`);
    if (firebaseIdToken) x.setRequestHeader("X-Firebase-ID-Token", firebaseIdToken);
    x.upload.onprogress = (event) => event.lengthComputable && onProgress?.(Math.round((event.loaded / event.total) * 100));
    x.onerror = () => reject(reportError(new Error("The upload failed. Check your connection and try again."), notifyResponse));
    x.onload = () => {
      let data = {};
      try { data = JSON.parse(x.responseText); } catch { if (x.responseText.trim()) data = { message: x.responseText }; }
      if (x.status >= 200 && x.status < 300) {
        if (notifyResponse && shouldNotifySuccess(method.toUpperCase(), path)) notify("success", successMessage(method.toUpperCase(), path, data));
        resolve(data);
        return;
      }
      const response = { status: x.status, statusText: x.statusText };
      const error = handleUnauthorized(response, token, responseError(data, response, "Upload"));
      reject(reportError(error, notifyResponse && !error.sessionExpired));
    };
    x.send(formData);
  });
}

// The API returns file links as /api/files/...; make them absolute so <img>/<video> work from any dev/production origin.
const ORIGIN = API_BASE.replace(/\/api\/?$/, "");
export const assetUrl = (url) => (!url ? null : /^https?:/i.test(url) ? url : `${ORIGIN}${url}`);
export { API_BASE };
