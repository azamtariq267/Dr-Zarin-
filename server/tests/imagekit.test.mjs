import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const keys = ["IMAGEKIT_URL_ENDPOINT", "IMAGEKIT_PRIVATE_KEY"];
const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
const { deletePublicMedia, imagekitConfigured, uploadPublicMedia } = await import("../services/imagekit.js");

afterEach(() => {
  for (const key of keys) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
});

test("ImageKit public media remains disabled without server credentials", () => {
  for (const key of keys) delete process.env[key];
  assert.equal(imagekitConfigured(), false);
});

test("ImageKit is enabled only with a private key and HTTPS delivery endpoint", () => {
  process.env.IMAGEKIT_PRIVATE_KEY = "test-private-key";
  process.env.IMAGEKIT_URL_ENDPOINT = "https://ik.imagekit.io/test-account";
  assert.equal(imagekitConfigured(), true);
  process.env.IMAGEKIT_URL_ENDPOINT = "http://ik.imagekit.io/test-account";
  assert.equal(imagekitConfigured(), false);
});

test("deleting an absent ImageKit asset is a no-op", async () => {
  await assert.doesNotReject(deletePublicMedia(null));
});

test("ImageKit uploads fail explicitly when server configuration is missing", async () => {
  for (const key of keys) delete process.env[key];
  await assert.rejects(uploadPublicMedia("/not-used", "test.jpg"), /not configured/);
});
