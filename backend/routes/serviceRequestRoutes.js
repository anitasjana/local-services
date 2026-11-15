const express = require("express");
const router = express.Router();

const {
  createServiceRequest,
  getAdminServiceRequests,
  findMatchingProviders,
  assignProvider,
  getProviderServiceRequests,
  getProviderServiceRequest,
  respondToServiceRequest,
  updateServiceRequestStatus,
  getMyServiceRequests,
} = require("../controllers/serviceRequestController");

const protect = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");

// Customer routes
router.post(
  "/",
  protect,
  authorizeRoles("customer"),
  createServiceRequest
);

// Admin routes
router.get(
  "/admin",
  protect,
  authorizeRoles("admin"),
  getAdminServiceRequests
);

router.get(
  "/my",
  protect,
  authorizeRoles("customer"),
  getMyServiceRequests
);

router.get(
  "/admin/:id/providers",
  protect,
  authorizeRoles("admin"),
  findMatchingProviders
);

router.patch(
  "/admin/:id/assign",
  protect,
  authorizeRoles("admin"),
  assignProvider
);

// Provider routes
// Keep this route before /:id
router.get(
  "/provider/my",
  protect,
  authorizeRoles("provider"),
  getProviderServiceRequests
);

router.get(
  "/:id",
  protect,
  authorizeRoles("provider"),
  getProviderServiceRequest
);

router.patch(
  "/:id/respond",
  protect,
  authorizeRoles("provider"),
  respondToServiceRequest
);

router.patch(
  "/:id/status",
  protect,
  authorizeRoles("provider"),
  updateServiceRequestStatus
);

module.exports = router;
