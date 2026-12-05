import { AccessToken } from "livekit-server-sdk";
import { ApiError } from "../util.js";

const config = () => ({
  url: process.env.LIVEKIT_URL,
  apiKey: process.env.LIVEKIT_API_KEY,
  apiSecret: process.env.LIVEKIT_API_SECRET,
});

const validUrl = (value) => {
  try {
    const url = new URL(value);
    return ["ws:", "wss:"].includes(url.protocol) && (process.env.NODE_ENV !== "production" || url.protocol === "wss:");
  } catch {
    return false;
  }
};

export const livekitConfigured = () => {
  const { url, apiKey, apiSecret } = config();
  return !!(url && apiKey && apiSecret && validUrl(url));
};

function requiredConfig() {
  const settings = config();
  if (!settings.url || !settings.apiKey || !settings.apiSecret) {
    throw new ApiError(409, "LiveKit is not connected on the server. Add LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.");
  }
  if (!validUrl(settings.url)) throw new ApiError(409, "LIVEKIT_URL must be a ws:// or wss:// endpoint (wss:// is required in production).");
  return settings;
}

export function createLiveKitMeeting({ sessionId }) {
  requiredConfig();
  const roomName = String(sessionId);
  const joinUrl = `/live-session/${encodeURIComponent(roomName)}`;
  return { provider: "livekit", providerMeetingId: roomName, joinUrl, startUrl: joinUrl, passcode: null };
}

export async function createLiveKitToken({ roomName, identity, name, ttlMinutes, chatEnabled }) {
  const settings = requiredConfig();
  const token = new AccessToken(settings.apiKey, settings.apiSecret, {
    identity,
    name,
    ttl: `${ttlMinutes}m`,
  });
  token.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: chatEnabled,
  });
  return { serverUrl: settings.url, token: await token.toJwt() };
}
