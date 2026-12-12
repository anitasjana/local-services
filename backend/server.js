const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const serviceRoutes = require("./routes/serviceRoutes");
const providerRoutes = require("./routes/providerRoutes");
const bookingRoutes = require("./routes/bookingRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const { razorpayWebhook } = require("./controllers/paymentController");
const serviceRequestRoutes = require("./routes/serviceRequestRoutes");
// const imageroutes = require("./routes/imageRoutes")
const app = express();

app.use(cors());

// Razorpay webhook requires the raw request body for signature verification.
app.post(
  "/api/payments/razorpay/webhook",
  express.raw({ type: "application/json" }),
  razorpayWebhook
);

app.use(express.json());


// Home
app.get("/", (req, res) => {
  res.send("Nearlink Backend is running!");
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/providers", providerRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/service-requests", serviceRequestRoutes);
// app.use("/api/image",imageroutes)

const PORT = process.env.PORT || 5000;

// const startServer = async () => {
   connectDB();

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
// };

// startServer();