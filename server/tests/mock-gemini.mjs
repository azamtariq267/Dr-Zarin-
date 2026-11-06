// Stand-in for the Gemini generateContent API used by the tests (NOT the real service).
// Normal text -> "Improved: <text>". Put a marker in the text to simulate a failure:
//   [[503]] always busy, [[503-once]] busy on the first call only, [[429]] quota, [[404]] unknown model,
//   [[400key]] invalid key, [[slow]] never answers in time, [[empty]] empty answer, [[block]] safety block.
import http from "node:http";
const seen = new Map();
http.createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    const send = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
    const err = (code, status, message) => send(code, { error: { code, status, message } });
    if (req.method !== "POST" || !/^\/v1beta\/models\/[^/]+:generateContent$/.test(req.url)) return err(404, "NOT_FOUND", "models/x is not found for API version v1beta");
    if (req.headers["x-goog-api-key"] !== "testkey") return err(400, "INVALID_ARGUMENT", "API key not valid. Please pass a valid API key.");
    const b = JSON.parse(body);
    const text = b.contents?.[0]?.parts?.[0]?.text ?? "";
    const n = (seen.set(text, (seen.get(text) || 0) + 1), seen.get(text));
    if (text.includes("[[slow]]")) return; // never answers
    if (text.includes("[[503-once]]") && n === 1) return err(503, "UNAVAILABLE", "The model is overloaded.");
    if (text.includes("[[503]]")) return err(503, "UNAVAILABLE", "The model is overloaded.");
    if (text.includes("[[429]]")) return err(429, "RESOURCE_EXHAUSTED", "Quota exceeded.");
    if (text.includes("[[404]]")) return err(404, "NOT_FOUND", "models/nope is not found for API version v1beta");
    if (text.includes("[[400key]]")) return err(400, "INVALID_ARGUMENT", "API key not valid. Please pass a valid API key.");
    if (text.includes("[[empty]]")) return send(200, { candidates: [{ content: { parts: [] }, finishReason: "STOP" }] });
    if (text.includes("[[block]]")) return send(200, { promptFeedback: { blockReason: "SAFETY" } });
    send(200, { candidates: [{ content: { role: "model", parts: [{ text: "Improved: " + text }] }, finishReason: "STOP" }], echoSystem: String(b.systemInstruction?.parts?.[0]?.text || "").slice(0, 40) });
  });
}).listen(9998, () => console.log("mock gemini on 9998"));
