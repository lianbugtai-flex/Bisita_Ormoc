import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import auth from "../middleware/auth.js";

const router = Router();
const sign = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });
const publicUser = (u) => ({
  id: u._id,
  email: u.email,
  username: u.username,
  role: u.role,
  createdAt: u.createdAt,
  savedPlaces: u.savedPlaces || [],
});
const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

router.post("/register", async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const username = req.body.username?.trim();
    const { password } = req.body;
    if (!email || !username || !password)
      return res.status(400).json({ message: "Enter your Gmail, username, and password." });
    if (password.length < 6)
      return res.status(400).json({ message: "Password must be at least 6 characters." });

    const exists = await User.findOne({
      $or: [{ email: email.toLowerCase() }, { username }],
    });
    if (exists)
      return res.status(409).json({ message: "That Gmail or username is already taken." });

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({ email, username, password: hashed });
    res.status(201).json({ token: sign(user._id), user: publicUser(user) });
  } catch {
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { identifier, password } = req.body; // Gmail OR username
    if (!identifier || !password)
      return res.status(400).json({ message: "Enter your Gmail or username and password." });

    const user = await User.findOne({
      $or: [
        { email: identifier.trim().toLowerCase() },
        { username: identifier.trim() },
      ],
    });
    if (!user || !(await bcrypt.compare(password, user.password)))
      return res.status(401).json({ message: "Wrong Gmail/username or password." });
    if (user.status !== "active")
      return res.status(403).json({ message: "This account has been deactivated." });

    res.json({ token: sign(user._id), user: publicUser(user) });
  } catch {
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

router.get("/me", auth, async (req, res) => {
  const user = await User.findById(req.userId).select("-password");
  if (!user) return res.status(404).json({ message: "Account not found." });
  res.json({ user: publicUser(user) });
});

router.patch("/profile", auth, async (req, res) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
    if (!email || !username)
      return res.status(400).json({ message: "Email and username are required." });
    if (!validEmail(email))
      return res.status(400).json({ message: "Enter a valid email address." });
    if (username.length < 3)
      return res.status(400).json({ message: "Username must be at least 3 characters." });

    const existing = await User.findOne({
      _id: { $ne: req.userId },
      $or: [{ email }, { username }],
    });
    if (existing)
      return res.status(409).json({ message: "That email or username is already taken." });

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: "Account not found." });
    user.email = email;
    user.username = username;
    await user.save();
    res.json({ user: publicUser(user) });
  } catch (error) {
    console.error("Profile update failed:", error.message);
    res.status(500).json({ message: "Unable to update your profile." });
  }
});

router.post("/change-password", auth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (typeof currentPassword !== "string" || typeof newPassword !== "string")
      return res.status(400).json({ message: "Enter your current and new passwords." });
    if (newPassword.length < 8)
      return res.status(400).json({ message: "New passwords must be at least 8 characters." });
    if (currentPassword === newPassword)
      return res.status(400).json({ message: "Choose a new password different from your current one." });

    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: "Account not found." });
    if (!(await bcrypt.compare(currentPassword, user.password)))
      return res.status(401).json({ message: "Your current password is incorrect." });

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();
    res.json({ message: "Password changed successfully." });
  } catch (error) {
    console.error("Password update failed:", error.message);
    res.status(500).json({ message: "Unable to change your password." });
  }
});

router.get("/saved-places", auth, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select("savedPlaces");
    if (!user) return res.status(404).json({ message: "Account not found." });
    res.json({ savedPlaces: user.savedPlaces });
  } catch (error) {
    console.error("Saved places load failed:", error.message);
    res.status(500).json({ message: "Unable to load saved places." });
  }
});

router.post("/saved-places", auth, async (req, res) => {
  try {
    const { placeId } = req.body;
    if (typeof placeId !== "string" || !/^[a-z0-9-]{1,80}$/.test(placeId))
      return res.status(400).json({ message: "Choose a valid place to save." });
    const user = await User.findByIdAndUpdate(
      req.userId,
      { $addToSet: { savedPlaces: placeId } },
      { new: true, runValidators: true }
    ).select("savedPlaces");
    if (!user) return res.status(404).json({ message: "Account not found." });
    res.json({ savedPlaces: user.savedPlaces });
  } catch (error) {
    console.error("Place save failed:", error.message);
    res.status(500).json({ message: "Unable to save this place." });
  }
});

router.delete("/saved-places/:placeId", auth, async (req, res) => {
  try {
    if (!/^[a-z0-9-]{1,80}$/.test(req.params.placeId))
      return res.status(400).json({ message: "Choose a valid place to remove." });
    const user = await User.findByIdAndUpdate(
      req.userId,
      { $pull: { savedPlaces: req.params.placeId } },
      { new: true, runValidators: true }
    ).select("savedPlaces");
    if (!user) return res.status(404).json({ message: "Account not found." });
    res.json({ savedPlaces: user.savedPlaces });
  } catch (error) {
    console.error("Place removal failed:", error.message);
    res.status(500).json({ message: "Unable to remove this place." });
  }
});

export default router;
