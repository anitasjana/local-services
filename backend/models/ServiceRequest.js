const mongoose = require("mongoose");

const serviceRequestSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    category: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    address: {
      type: String,
      required: true,
      trim: true,
    },

    scheduledDate: {
      type: Date,
      required: true,
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },

    location: {
      latitude: Number,
      longitude: Number,
    },

    paymentMethod: {
      type: String,
      enum: ["cash", "online"],
      default: "online",
    },

    // Currently assigned provider
    assignedProvider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProviderProfile",
      default: null,
    },

    // Provider assignment and response history
    assignmentAttempts: [
      {
        provider: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "ProviderProfile",
          required: true,
        },

        response: {
          type: String,
          enum: ["pending", "accepted", "rejected"],
          default: "pending",
        },

        rejectionReason: {
          type: String,
          default: "",
        },

        assignedAt: {
          type: Date,
          default: Date.now,
        },

        respondedAt: {
          type: Date,
          default: null,
        },
      },
    ],

    status: {
      type: String,
      enum: [
        "pending",
        "reviewing",
        "assigned",
        "accepted",
        "on_the_way",
        "completed",
        "cancelled",
      ],
      default: "pending",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ServiceRequest", serviceRequestSchema);