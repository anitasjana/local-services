
  const mongoose = require("mongoose");

  const providerProfileSchema = new mongoose.Schema(
    {
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true,
      },
      service: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Service",
        required: true,
      },
      experience: {
        type: Number,
        required: true,
        min: 0,
      },
      location: {
        type: String,
        required: true,
        trim: true,
      },
      price: {
        type: Number,
        required: true,
        min: 0,
      },
      bio: { type: String, default: "" },
      payoutUpiId: { type: String, default: "", trim: true },
      isAvailable: {
        type: Boolean,
        default: true,
      },

      approvalStatus: {
        type: String,
        enum: ["pending", "approved", "rejected"],
        default: "pending",
      },
      rejectionReason: {
        type: String,
        default: "",
      },
    },
    { timestamps: true }
  );

  module.exports = mongoose.model(
    "ProviderProfile",
    providerProfileSchema
  );
