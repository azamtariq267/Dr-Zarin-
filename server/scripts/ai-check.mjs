// Live check of the Gemini key and model from server/.env:  npm run ai:check
// Sends one tiny request to the real Gemini API. It never prints the key.
import "dotenv/config";
import { enhanceText, aiConfigured } from "../services/ai.js";

if (!aiConfigured()) { console.error("GEMINI_API_KEY is empty in server/.env. Add your key and run this again."); process.exit(1); }
const model = process.env.GEMINI_MODEL || "gemini-flash-latest";
try {
  const out = await enhanceText({ text: "this is a test sentence for checking the connection", system: "Fix grammar. Reply with only the corrected sentence." });
  console.log(`OK - Gemini answered using model "${model}":\n  ${out}`);
} catch (e) {
  console.error(`FAILED (${e.extra?.code || "error"}): ${e.message}`);
  process.exit(1);
}
