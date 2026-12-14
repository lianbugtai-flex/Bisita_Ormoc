import { Router } from "express";
import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import auth from "../middleware/auth.js";

const router = Router();

router.use(auth);

router.get("/", async (req, res) => {
  try {
    const notifications = await Notification.find()
      .sort({ createdAt: -1 })
      .lean();
    res.json({
      notifications: notifications.map((notification) => ({
        id: notification._id,
        title: notification.title,
        message: notification.message,
        createdAt: notification.createdAt,
        read: notification.readBy.some((userId) => String(userId) === String(req.userId)),
      })),
    });
  } catch (error) {
    console.error("Notification list failed:", error.message);
    res.status(500).json({ message: "Unable to load notifications." });
  }
});

router.patch("/:id/read", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid notification." });
    await Notification.updateOne(
      { _id: req.params.id },
      { $addToSet: { readBy: req.userId } }
    );
    res.json({ ok: true });
  } catch (error) {
    console.error("Notification read update failed:", error.message);
    res.status(500).json({ message: "Unable to update notification." });
  }
});

export default router;
