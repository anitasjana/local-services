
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

    // Assigned provider
    assignedProvider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProviderProfile",
      default: null,
    },

    // Assignment history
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

    // Service journey
    journey: {
      startedAt: {
        type: Date,
        default: null,
      },

      arrivedAt: {
        type: Date,
        default: null,
      },

      serviceStartedAt: {
        type: Date,
        default: null,
      },

      serviceCompletedAt: {
        type: Date,
        default: null,
      },

      gpsPoints: [
        {
          latitude: {
            type: Number,
            required: true,
          },

          longitude: {
            type: Number,
            required: true,
          },

          recordedAt: {
            type: Date,
            default: Date.now,
          },
        },
      ],

      distanceKm: {
        type: Number,
        default: 0,
        min: 0,
      },

      travelDurationMinutes: {
        type: Number,
        default: 0,
        min: 0,
      },

      serviceDurationMinutes: {
        type: Number,
        default: 0,
        min: 0,
      },
    },

    // Billing
    billing: {
      currency: {
        type: String,
        default: "INR",
      },

      basePrice: {
        type: Number,
        default: 0,
        min: 0,
      },

      travelRatePerKm: {
        type: Number,
        default: 0,
        min: 0,
      },

      laborRatePerHour: {
        type: Number,
        default: 0,
        min: 0,
      },

      commissionRate: {
        type: Number,
        default: 0.1,
        min: 0,
        max: 1,
      },

      travelCharge: {
        type: Number,
        default: 0,
        min: 0,
      },

      laborCharge: {
        type: Number,
        default: 0,
        min: 0,
      },

      extraCharges: [
        {
          description: {
            type: String,
            required: true,
            trim: true,
          },

          amount: {
            type: Number,
            required: true,
            min: 0,
          },
        },
      ],

      extraChargesTotal: {
        type: Number,
        default: 0,
        min: 0,
      },

      subtotal: {
        type: Number,
        default: 0,
        min: 0,
      },

      totalAmount: {
        type: Number,
        default: 0,
        min: 0,
      },

      commissionAmount: {
        type: Number,
        default: 0,
        min: 0,
      },

      providerAmount: {
        type: Number,
        default: 0,
        min: 0,
      },

      billStatus: {
        type: String,
        enum: [
          "not_calculated",
          "pending_customer_confirmation",
          "confirmed",
          "pending_cash_confirmation",
          "paid",
          "cancelled",
        ],
        default: "not_calculated",
      },

      calculatedAt: {
        type: Date,
        default: null,
      },

      customerConfirmedAt: {
        type: Date,
        default: null,
      },

      customerPaidAt: {
        type: Date,
        default: null,
      },

      cashConfirmedAt: {
        type: Date,
        default: null,
      },
    },

    // Invoice
    invoice: {
      invoiceNumber: {
        type: String,
        default: null,
      },

      generatedAt: {
        type: Date,
        default: null,
      },
    },

    // Customer payment status
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed"],
      default: "pending",
    },

    // Provider payout (mainly for online payments)
    providerPayoutStatus: {
      type: String,
      enum: ["not_due", "pending", "queued", "processing", "failed", "reversed", "settled", "demo"],
      default: "not_due",
    },

    providerPaidAt: { type: Date, default: null },
    providerPayoutMode: { type: String, enum: ["none", "razorpayx", "manual", "demo"], default: "none" },
    providerPayoutDemoAt: { type: Date, default: null },
    providerPayoutUpiId: { type: String, default: "", trim: true },
    providerPayoutContactId: { type: String, default: "" },
    providerPayoutFundAccountId: { type: String, default: "" },
    providerRazorpayPayoutId: { type: String, default: "" },
    providerPayoutIdempotencyKey: { type: String, default: "" },
    providerPayoutReference: { type: String, default: "", trim: true },
    providerPayoutStatusDetails: { type: String, default: "" },
    providerPayoutInitiatedAt: { type: Date, default: null },
    providerPayoutAttempts: { type: [{ payoutId: String, idempotencyKey: String, amount: Number, upiId: String, status: String, initiatedAt: Date, updatedAt: Date, reference: String }], default: [] },
    providerPayoutWebhookEventIds: { type: [String], default: [] },

    // Platform commission collection
    platformCommissionStatus: {
      type: String,
      enum: ["not_due", "pending", "submitted", "verified"],
      default: "not_due",
    },

    platformCommissionSubmittedAt: {
      type: Date,
      default: null,
    },

    platformCommissionVerifiedAt: {
      type: Date,
      default: null,
    },

    platformCommissionReference: { type: String, default: "", trim: true },
    // Razorpay checkout identifiers must be persisted (Mongoose strict mode otherwise drops them).
    razorpayOrderId: { type: String, default: "" },
    razorpayPaymentId: { type: String, default: "" },
    razorpayPaymentSignature: { type: String, default: "" },
    commissionRazorpayOrderId: { type: String, default: "" },
    commissionRazorpayPaymentId: { type: String, default: "" },
    commissionRazorpaySignature: { type: String, default: "" },
    razorpayWebhookEventIds: { type: [String], default: [] },

    // Request lifecycle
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
