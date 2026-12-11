import { Router } from "express";
import mongoose from "mongoose";
import PlacePhoto from "../models/PlacePhoto.js";
import PhotoLike from "../models/PhotoLike.js";
import auth from "../middleware/auth.js";
import requireAdmin from "../middleware/requireAdmin.js";
import { deletePhotoFile, getPhotoFilePath } from "../services/photoStorage.js";

const router = Router();

router.use(auth, requireAdmin);

router.get("/pending", async (_req, res) => {
  try {
    const photos = await PlacePhoto.find({ status: "pending" })
      .select("placeId uploadedBy createdAt")
      .populate("uploadedBy", "username")
      .sort({ createdAt: 1 })
      .limit(100)
      .lean();
    res.json({
      photos: photos.map((photo) => ({
        id: String(photo._id),
        placeId: photo.placeId,
        username: photo.uploadedBy?.username || "Visitor",
        createdAt: photo.createdAt,
      })),
    });
  } catch (error) {
    console.error("Pending photo list failed:", error.message);
    res.status(500).json({ message: "Unable to load pending photos." });
  }
});

router.get("/:photoId/image", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.photoId)) {
    return res.status(404).json({ message: "Photo not found." });
  }
  try {
    const photo = await PlacePhoto.findOne({
      _id: req.params.photoId,
      status: "pending",
    }).select("fileName");
    if (!photo) return res.status(404).json({ message: "Photo not found." });
    res.set("Cache-Control", "private, no-store");
    res.type("webp").set("X-Content-Type-Options", "nosniff");
    res.sendFile(getPhotoFilePath(photo.fileName), (error) => {
      if (error && !res.headersSent) {
        console.error("Pending photo file response failed:", error.message);
        res.status(error.statusCode || 500).json({ message: "Unable to load photo." });
      }
    });
  } catch (error) {
    console.error("Pending photo lookup failed:", error.message);
    res.status(500).json({ message: "Unable to load photo." });
  }
});

router.post("/:photoId/approve", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.photoId)) {
    return res.status(404).json({ message: "Photo not found." });
  }
  try {
    const photo = await PlacePhoto.findOneAndUpdate(
      { _id: req.params.photoId, status: "pending" },
      {
        $set: {
          status: "approved",
          approvedBy: req.userId,
          approvedAt: new Date(),
        },
      },
      { new: true, runValidators: true }
    ).select("_id status");
    if (!photo) return res.status(404).json({ message: "Pending photo not found." });
    res.json({ photo: { id: String(photo._id), status: photo.status } });
  } catch (error) {
    console.error("Photo approval failed:", error.message);
    res.status(500).json({ message: "Unable to approve photo." });
  }
});

router.delete("/:photoId", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.photoId)) {
    return res.status(404).json({ message: "Photo not found." });
  }

  let photo;
  try {
    photo = await PlacePhoto.findOneAndUpdate(
      { _id: req.params.photoId, status: "pending" },
      { $set: { status: "rejecting" } },
      { new: true }
    ).select("fileName");
    if (!photo) return res.status(404).json({ message: "Pending photo not found." });

    try {
      await deletePhotoFile(photo.fileName);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await PhotoLike.deleteMany({ photoId: photo._id });
    await PlacePhoto.deleteOne({ _id: photo._id, status: "rejecting" });
    res.json({ message: "Rejected photo permanently deleted." });
  } catch (error) {
    if (photo) {
      try {
        await PlacePhoto.updateOne(
          { _id: photo._id, status: "rejecting" },
          { $set: { status: "pending" } }
        );
      } catch (restoreError) {
        console.error("Failed to restore rejected photo for retry:", restoreError.message);
      }
    }
    console.error("Photo rejection failed:", error.message);
    res.status(500).json({ message: "Unable to delete rejected photo." });
  }
});

export default router;
