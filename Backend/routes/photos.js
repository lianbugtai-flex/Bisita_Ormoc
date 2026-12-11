import { Router } from "express";
import mongoose from "mongoose";
import multer from "multer";
import PlacePhoto from "../models/PlacePhoto.js";
import PhotoLike from "../models/PhotoLike.js";
import auth from "../middleware/auth.js";
import {
  InvalidPhotoError,
  MAX_PHOTO_BYTES,
  deletePhotoFile,
  getPhotoFilePath,
  processPhotoBuffer,
  savePhotoFile,
} from "../services/photoStorage.js";

const router = Router();
const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const placeIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      return callback(new Error("Choose a JPEG, PNG, or WebP image."));
    }
    callback(null, true);
  },
});

function isValidPlaceId(placeId) {
  return typeof placeId === "string" && placeIdPattern.test(placeId);
}

function sendPhotoFile(res, photo, cacheControl) {
  res.set("Cache-Control", cacheControl);
  res.type("webp").set("X-Content-Type-Options", "nosniff");
  res.sendFile(getPhotoFilePath(photo.fileName), (error) => {
    if (error && !res.headersSent) {
      console.error("Photo file response failed:", error.message);
      res.status(error.statusCode || 500).json({ message: "Unable to load photo." });
    }
  });
}

router.get("/", auth, async (req, res) => {
  const { placeId } = req.query;
  if (!isValidPlaceId(placeId)) {
    return res.status(400).json({ message: "Choose a valid place." });
  }

  try {
    const photos = await PlacePhoto.find({ placeId, status: "approved" })
      .select("placeId uploadedBy createdAt approvedAt")
      .populate("uploadedBy", "username")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const photoIds = photos.map((photo) => photo._id);
    const [likeCounts, likedPhotoIds] = photoIds.length
      ? await Promise.all([
          PhotoLike.aggregate([
            { $match: { photoId: { $in: photoIds } } },
            { $group: { _id: "$photoId", count: { $sum: 1 } } },
          ]),
          PhotoLike.find({ userId: req.userId, photoId: { $in: photoIds } }).distinct("photoId"),
        ])
      : [[], []];
    const countsByPhotoId = new Map(
      likeCounts.map((entry) => [String(entry._id), entry.count])
    );
    const likedPhotoIdSet = new Set(likedPhotoIds.map(String));

    res.json({
      photos: photos.map((photo) => ({
        id: String(photo._id),
        placeId: photo.placeId,
        username: photo.uploadedBy?.username || "Visitor",
        createdAt: photo.createdAt,
        likes: countsByPhotoId.get(String(photo._id)) || 0,
        likedByMe: likedPhotoIdSet.has(String(photo._id)),
      })),
    });
  } catch (error) {
    console.error("Place photo list failed:", error.message);
    res.status(500).json({ message: "Unable to load place photos." });
  }
});

router.post("/", auth, (req, res, next) => {
  upload.single("photo")(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      return res.status(status).json({
        message:
          error.code === "LIMIT_FILE_SIZE"
            ? "Photos must be 5 MB or smaller."
            : "Upload one photo at a time.",
      });
    }
    if (error) {
      return res.status(400).json({ message: error.message });
    }
    next();
  });
}, async (req, res) => {
  const { placeId } = req.body;
  if (!isValidPlaceId(placeId)) {
    return res.status(400).json({ message: "Choose a valid place." });
  }
  if (!req.file) {
    return res.status(400).json({ message: "Choose a photo to upload." });
  }

  let fileName;
  try {
    const processedBuffer = await processPhotoBuffer(req.file.buffer);
    fileName = await savePhotoFile(processedBuffer);
    const photo = await PlacePhoto.create({
      placeId,
      fileName,
      uploadedBy: req.userId,
      status: "pending",
    });
    res.status(201).json({
      photo: { id: String(photo._id), status: photo.status },
      message: "Photo submitted for admin review.",
    });
  } catch (error) {
    if (fileName) {
      try {
        await deletePhotoFile(fileName);
      } catch (cleanupError) {
        console.error("Failed to clean up an incomplete photo upload:", cleanupError.message);
      }
    }
    if (error instanceof InvalidPhotoError) {
      return res.status(400).json({ message: error.message });
    }
    console.error("Photo upload failed:", error.message);
    res.status(500).json({ message: "Unable to submit photo." });
  }
});

router.get("/:photoId/image", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.photoId)) {
    return res.status(404).json({ message: "Photo not found." });
  }
  try {
    const photo = await PlacePhoto.findOne({
      _id: req.params.photoId,
      status: "approved",
    }).select("fileName");
    if (!photo) return res.status(404).json({ message: "Photo not found." });
    sendPhotoFile(res, photo, "public, max-age=3600");
  } catch (error) {
    console.error("Approved photo lookup failed:", error.message);
    res.status(500).json({ message: "Unable to load photo." });
  }
});

router.post("/:photoId/like", auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.photoId)) {
    return res.status(404).json({ message: "Photo not found." });
  }
  try {
    const photo = await PlacePhoto.exists({
      _id: req.params.photoId,
      status: "approved",
    });
    if (!photo) return res.status(404).json({ message: "Photo not found." });

    try {
      await PhotoLike.create({ photoId: req.params.photoId, userId: req.userId });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    const likes = await PhotoLike.countDocuments({ photoId: req.params.photoId });
    res.json({ likedByMe: true, likes });
  } catch (error) {
    console.error("Photo like failed:", error.message);
    res.status(500).json({ message: "Unable to like photo." });
  }
});

router.delete("/:photoId/like", auth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.photoId)) {
    return res.status(404).json({ message: "Photo not found." });
  }
  try {
    const photo = await PlacePhoto.exists({
      _id: req.params.photoId,
      status: "approved",
    });
    if (!photo) return res.status(404).json({ message: "Photo not found." });

    await PhotoLike.deleteOne({ photoId: req.params.photoId, userId: req.userId });
    const likes = await PhotoLike.countDocuments({ photoId: req.params.photoId });
    res.json({ likedByMe: false, likes });
  } catch (error) {
    console.error("Photo unlike failed:", error.message);
    res.status(500).json({ message: "Unable to remove photo like." });
  }
});

export default router;
