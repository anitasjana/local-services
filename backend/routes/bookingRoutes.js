const express = require("express");
const router = express.Router();

const {
  createBooking,
  getMyBookings,
  updateBookingStatus,
  getAdminBookingStats,
} = require("../controllers/bookingController");

const {
  createServiceRequest,
  getAdminServiceRequests
} = require("../controllers/serviceRequestController");

const protect = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");

router.post(
  "/",
  protect,
  authorizeRoles("customer"),
  createBooking
);

router.get(
  "/",
  protect,
  authorizeRoles("customer", "provider"),
  getMyBookings
);

router.get(
  "/admin/stats",
  protect,
  authorizeRoles("admin"),
  getAdminBookingStats
);

router.patch(
  "/:id/status",
  protect,
  authorizeRoles("provider"),
  updateBookingStatus
);

// System Matching service requests
router.post(
  "/system-requests",
  protect,
  authorizeRoles("customer"),
  createServiceRequest
);

router.get(
  "/admin/system-requests",
  protect,
  authorizeRoles("admin"),
  getAdminServiceRequests
);
module.exports = router;