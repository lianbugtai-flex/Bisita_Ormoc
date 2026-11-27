import { Router } from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import auth from "../middleware/auth.js";
import requireAdmin from "../middleware/requireAdmin.js";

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
  } catch (error) {
    console.error("User status update failed:", error.message);
    res.status(500).json({ message: "Unable to update user status." });
  }
});

export default router;
