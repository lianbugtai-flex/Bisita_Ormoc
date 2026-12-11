import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const storageDirectory = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../uploads/place-photos"
);
const storedFileNamePattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;
const allowedFormats = new Set(["jpeg", "png", "webp"]);

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_PHOTO_PIXELS = 20_000_000;

export class InvalidPhotoError extends Error {
  constructor() {
    super("Choose a valid JPEG, PNG, or WebP image.");
    this.name = "InvalidPhotoError";
  }
}

export async function processPhotoBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new InvalidPhotoError();
  }

  const image = sharp(buffer, {
    failOn: "error",
    limitInputPixels: MAX_PHOTO_PIXELS,
  });
  let metadata;
  try {
    metadata = await image.metadata();
  } catch (error) {
    console.warn("Photo metadata inspection failed:", error.message);
    throw new InvalidPhotoError();
  }
  if (!allowedFormats.has(metadata.format)) {
    throw new InvalidPhotoError();
  }

  try {
    return await image
      .rotate()
      .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch (error) {
    console.warn("Photo image processing failed:", error.message);
    throw new InvalidPhotoError();
  }
}

export async function savePhotoFile(buffer) {
  await mkdir(storageDirectory, { recursive: true });
  const fileName = `${randomUUID()}.webp`;
  await writeFile(resolve(storageDirectory, fileName), buffer, { flag: "wx" });
  return fileName;
}

export function getPhotoFilePath(fileName) {
  if (typeof fileName !== "string" || !storedFileNamePattern.test(fileName)) {
    throw new TypeError("Invalid stored photo filename.");
  }
  return resolve(storageDirectory, fileName);
}

export async function deletePhotoFile(fileName) {
  await unlink(getPhotoFilePath(fileName));
}
