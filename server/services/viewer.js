import jwt from "jsonwebtoken";
import { SECRET } from "../util.js";
import { getUser } from "./users.js";

// Optional sign-in: public endpoints serve more to signed-in users but never require a token.
export async function viewer(req) {
  try {
    const p = jwt.verify((req.headers.authorization || "").replace("Bearer ", ""), SECRET);
    const u = await getUser(p.id);
    return u && (["doctor", "admin"].includes(u.role) || u.status === "approved") ? u : null;
  } catch { return null; }
}
export const isStaff = (u) => !!u && ["doctor", "admin"].includes(u.role);
