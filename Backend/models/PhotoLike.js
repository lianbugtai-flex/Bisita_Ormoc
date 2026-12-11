import mongoose from "mongoose";

const photoLikeSchema = new mongoose.Schema(
  {
    photoId: { type: mongoose.Schema.Types.ObjectId, ref: "PlacePhoto", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

photoLikeSchema.index({ photoId: 1, userId: 1 }, { unique: true });

export default mongoose.model("PhotoLike", photoLikeSchema);
