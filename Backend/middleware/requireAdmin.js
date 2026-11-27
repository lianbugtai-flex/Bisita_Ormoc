import User from "../models/User.js";

export default async function requireAdmin(req, res, next) {
  try {
    const user = await User.findById(req.userId).select("role status");
    if (!user || user.status !== "active")
      return res.status(401).json({ message: "Please sign in again." });
    if (user.role !== "admin")
      return res.status(403).json({ message: "Administrator access is required." });
    next();
  } catch (error) {
    console.error("Administrator authorization failed:", error.message);
    res.status(500).json({ message: "Unable to verify administrator access." });
  }
}
