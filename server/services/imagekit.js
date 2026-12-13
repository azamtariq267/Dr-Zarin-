import ImageKit from "@imagekit/nodejs";
import fs from "node:fs";
import { ApiError } from "../util.js";

const config = () => ({
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
  endpoint: process.env.IMAGEKIT_URL_ENDPOINT?.replace(/\/+$/, ""),
});

const validEndpoint = (value) => {
  try { return new URL(value).protocol === "https:"; }
  catch { return false; }
};

export const imagekitConfigured = () => {
  const { privateKey, endpoint } = config();
  return Boolean(privateKey && endpoint && validEndpoint(endpoint));
};

let client;
let clientPrivateKey;
function imagekit() {
  const { privateKey, endpoint } = config();
  if (!privateKey || !endpoint) throw new ApiError(503, "ImageKit public media storage is not configured on the server.");
  if (!validEndpoint(endpoint)) throw new ApiError(503, "IMAGEKIT_URL_ENDPOINT must be an HTTPS URL.");
  if (!client || clientPrivateKey !== privateKey) {
    client = new ImageKit({ privateKey, timeout: 12000, maxRetries: 1 });
    clientPrivateKey = privateKey;
  }
  return { client, endpoint };
}

export async function uploadPublicMedia(filePath, fileName) {
  const { client: sdk, endpoint } = imagekit();
  try {
    const result = await sdk.files.upload({
      file: fs.createReadStream(filePath),
      fileName: String(fileName || "media").replace(/[^a-zA-Z0-9.-]/g, "_").slice(0, 180),
      folder: "/zarincare/public-media",
      useUniqueFileName: true,
      isPrivateFile: false,
    });
    const url = new URL(result.url);
    const endpointUrl = new URL(endpoint);
    const endpointPath = endpointUrl.pathname.replace(/\/+$/, "");
    const withinEndpoint = !endpointPath || url.pathname === endpointPath || url.pathname.startsWith(`${endpointPath}/`);
    if (url.protocol !== "https:" || url.origin !== endpointUrl.origin || !withinEndpoint || !result.fileId) {
      throw new ApiError(502, "ImageKit returned an invalid public media URL.");
    }
    return { fileId: result.fileId, url: result.url };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("ImageKit media upload failed:", error?.status || error?.name || "unknown error");
    throw new ApiError(502, "ImageKit could not store this public media. Please try again.");
  }
}

export async function deletePublicMedia(fileId) {
  if (!fileId) return;
  const { client: sdk } = imagekit();
  try {
    await sdk.files.delete(fileId);
  } catch (error) {
    console.error("ImageKit media deletion failed:", error?.status || error?.name || "unknown error");
    throw new ApiError(502, "ImageKit could not remove this public media.");
  }
}
