// Tiny stand-in for the Zoom API used by the automated tests (NOT real Zoom).
// Start it, then run the API with ZOOM_OAUTH_BASE=http://localhost:9999 ZOOM_API_BASE=http://localhost:9999/v2
import http from "node:http";
import fs from "node:fs";
const log = []; let n = 1000;
http.createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    const entry = { method: req.method, url: req.url, auth: (req.headers.authorization || "").slice(0, 12), body: body ? JSON.parse(body) : null };
    log.push(entry); fs.writeFileSync("/tmp/zoomlog.json", JSON.stringify(log));
    const send = (code, o) => { res.writeHead(code, { "content-type": "application/json" }); res.end(o ? JSON.stringify(o) : ""); };
    if (req.url.startsWith("/oauth/token")) return req.headers.authorization?.startsWith("Basic ") ? send(200, { access_token: "tok_" + Date.now(), expires_in: 3600 }) : send(401, { reason: "bad creds" });
    if (!(req.headers.authorization || "").startsWith("Bearer tok_")) return send(401, { message: "Invalid access token" });
    if (req.method === "POST" && req.url === "/v2/users/me/meetings") { const id = ++n; if (entry.body.topic.includes("FAIL")) return send(400, { message: "Zoom said no" }); return send(201, { id, join_url: `https://zoom.us/j/${id}?pwd=abc`, start_url: `https://zoom.us/s/${id}?zak=SECRETHOST`, password: "abc123" }); }
    if (req.method === "PATCH" && req.url.startsWith("/v2/meetings/")) return send(204);
    if (req.method === "DELETE" && req.url.startsWith("/v2/meetings/")) return send(204);
    send(404, { message: "nope" });
  });
}).listen(9999, () => console.log("mock zoom on 9999"));
