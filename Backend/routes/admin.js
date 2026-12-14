import { Router } from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import auth from "../middleware/auth.js";
import requireAdmin from "../middleware/requireAdmin.js";
import Notification from "../models/Notification.js";

const router = Router();

router.use(auth, requireAdmin);

router.get("/users", async (_req, res) => {
  try {
    const users = await User.find({ role: "user" })
      .select("email username status createdAt")
      .sort({ createdAt: -1 })
      .lean();
    res.json({
      users: users.map((user) => ({ ...user, id: user._id })),
    });
  } catch (error) {
    console.error("User list failed:", error.message);
    res.status(500).json({ message: "Unable to load users." });
  }
});

router.patch("/users/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ message: "Invalid user account." });
    const { status } = req.body;
    if (status !== "active" && status !== "deactivated")
      return res.status(400).json({ message: "Choose a valid account status." });

    const user = await User.findOneAndUpdate(
      { _id: req.params.id, role: "user" },
      { $set: { status } },
      { new: true, runValidators: true }
    ).select("email username status createdAt");
    if (!user) return res.status(404).json({ message: "User account not found." });

    res.json({
      user: {
        id: user._id,
        email: user.email,
        username: user.username,
        status: user.status,
        createdAt: user.createdAt,
      },
    });

    router.get("/notifications", async (_req, res) => {
      try {
        const notifications = await Notification.find()
          .populate("sentBy", "username")
          .sort({ createdAt: -1 })
          .lean();
        res.json({
          notifications: notifications.map((notification) => ({
            id: notification._id,
            title: notification.title,
            message: notification.message,
            createdAt: notification.createdAt,
            sentBy: notification.sentBy?.username || "Admin",
          })),
        });
      } catch (error) {
        console.error("Admin notification list failed:", error.message);
        res.status(500).json({ message: "Unable to load notifications." });
      }
    });

    router.post("/notifications", async (req, res) => {
      try {
        const title = String(req.body.title || "").trim();
        const message = String(req.body.message || "").trim();
        if (!title || !message)
          return res.status(400).json({ message: "Title and message are required." });
        if (title.length > 120 || message.length > 1000)
          return res.status(400).json({ message: "Notification text is too long." });

        const notification = await Notification.create({
          title,
          message,
          sentBy: req.userId,
        });
        res.status(201).json({
          notification: {
            id: notification._id,
            title: notification.title,
            message: notification.message,
            createdAt: notification.createdAt,
          },
        });
      } catch (error) {
        console.error("Notification creation failed:", error.message);
        res.status(500).json({ message: "Unable to send notification." });
      }
    });
  } catch (error) {
    console.error("User status update failed:", error.message);
    res.status(500).json({ message: "Unable to update user status." });
  }
});

export default router;
