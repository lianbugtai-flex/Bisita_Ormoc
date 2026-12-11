import mongoose from "mongoose";

const placePhotoSchema = new mongoose.Schema(
  {
    placeId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      match: /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/,
    },
    fileName: { type: String, required: true, unique: true, immutable: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejecting"],
      default: "pending",
      required: true,
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

placePhotoSchema.index({ placeId: 1, status: 1, createdAt: -1 });

export default mongoose.model("PlacePhoto", placePhotoSchema);
