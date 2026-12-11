import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import {
  InvalidPhotoError,
  getPhotoFilePath,
  processPhotoBuffer,
} from "../services/photoStorage.js";

test("photo processing normalizes supported images to bounded WebP", async () => {
  const input = await sharp({
    create: {
      width: 2400,
      height: 1200,
      channels: 3,
      background: { r: 80, g: 130, b: 180 },
    },
  }).png().toBuffer();

  const output = await processPhotoBuffer(input);
  const metadata = await sharp(output).metadata();

  assert.equal(metadata.format, "webp");
  assert.equal(metadata.width, 2000);
  assert.equal(metadata.height, 1000);
});

test("photo processing rejects unsupported or corrupt image data", async () => {
  await assert.rejects(processPhotoBuffer(Buffer.from("not an image")), InvalidPhotoError);
});

test("photo file paths only accept server-generated WebP filenames", () => {
  assert.throws(() => getPhotoFilePath("../private.webp"), TypeError);
});
