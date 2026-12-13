import jwt from "jsonwebtoken";
import { SECRET } from "../util.js";
import { getUser } from "./users.js";
import { isVerifiedFirebaseIdentity, verifyFirebaseIdToken } from "./firebase.js";

// Optional sign-in: public endpoints serve more to signed-in users but never require a token.
export async function viewer(req) {
  try {
    const p = jwt.verify((req.headers.authorization || "").replace("Bearer ", ""), SECRET);
    const u = await getUser(p.id);
    const token = req.headers["x-firebase-id-token"];
    if (!u || typeof token !== "string" || !token) return null;
    const claims = await verifyFirebaseIdToken(token);
    return isVerifiedFirebaseIdentity(claims, u) && (["doctor", "admin"].includes(u.role) || u.status === "approved") ? u : null;
  } catch { return null; }
}
export const isStaff = (u) => !!u && ["doctor", "admin"].includes(u.role);
