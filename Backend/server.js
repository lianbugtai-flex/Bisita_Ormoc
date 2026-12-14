import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "./models/User.js";
import authRoutes from "./routes/auth.js";
import adminRoutes from "./routes/admin.js";
import photoRoutes from "./routes/photos.js";
import adminPhotoRoutes from "./routes/adminPhotos.js";
import notificationRoutes from "./routes/notifications.js";

dotenv.config();
const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/admin/photos", adminPhotoRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/photos", photoRoutes);
app.use("/api/notifications", notificationRoutes);

const PORT = process.env.PORT || 5000;
const mongoUri = process.env.MONGO_URI?.trim();

if (!mongoUri) {
  console.error(
    "MongoDB connection failed: MONGO_URI is not set. Copy .env.example to .env and set your MongoDB connection string."
  );
  process.exit(1);
}

mongoose
  .connect(mongoUri)
  .then(async () => {
    console.log("MongoDB connected");
    const migratedAccounts = await User.collection.updateMany(
      { role: "super_admin" },
      { $set: { role: "admin" } }
    );
    if (migratedAccounts.modifiedCount) {
      console.log(`Migrated ${migratedAccounts.modifiedCount} administrator account(s)`);
    }

    const existingAdmin = await User.exists({ role: "admin" });
    if (!existingAdmin) {
      const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
      const username = process.env.ADMIN_USERNAME?.trim();
      const password = process.env.ADMIN_PASSWORD;
      if (email && username && password) {
        if (password.length < 12) {
          console.warn("Admin not created: ADMIN_PASSWORD must be at least 12 characters.");
        } else {
          const existingAccount = await User.findOne({
            $or: [{ email }, { username }],
          });
          if (existingAccount) {
            console.error("Admin not created: the configured email or username is already in use.");
          } else {
            await User.create({
              email,
              username,
              password: await bcrypt.hash(password, 10),
              role: "admin",
            });
            console.log("Admin account created from local environment settings");
          }
        }
      } else {
        console.warn("Admin not configured. Set ADMIN_EMAIL, ADMIN_USERNAME, and ADMIN_PASSWORD in Backend/.env.");
      }
    }
    app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  });
