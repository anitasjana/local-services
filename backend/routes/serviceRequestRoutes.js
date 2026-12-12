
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
  startJourney,
  addJourneyLocation,
  arriveAtLocation,
  startServiceWork,
  completeServiceWork,
  selectCashPayment,
  confirmCashReceived,
  submitPlatformCommission,
  verifyPlatformCommission,
} = require("../controllers/serviceRequestController");

const protect = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");

// ================= CUSTOMER =================

router.post(
  "/",
  protect,
  authorizeRoles("customer"),
  createServiceRequest
);

router.get(
  "/my",
  protect,
  authorizeRoles("customer"),
  getMyServiceRequests
);

router.patch(
  "/:id/payment/cash-select",
  protect,
  authorizeRoles("customer"),
  selectCashPayment
);

// ================= ADMIN =================

router.get(
  "/admin",
  protect,
  authorizeRoles("admin"),
  getAdminServiceRequests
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

// ================= PROVIDER =================

router.get(
  "/provider/my",
  protect,
  authorizeRoles("provider"),
  getProviderServiceRequests
);

router.patch(
  "/:id/payment/cash-confirm",
  protect,
  authorizeRoles("provider"),
  confirmCashReceived
);

router.patch(
  "/:id/payment/commission-submit",
  protect,
  authorizeRoles("provider"),
  submitPlatformCommission
);

// ================= ADMIN PAYMENT VERIFICATION =================

router.patch(
  "/:id/payment/commission-verify",
  protect,
  authorizeRoles("admin"),
  verifyPlatformCommission
);

// ================= JOURNEY =================

router.patch(
  "/:id/journey/start",
  protect,
  authorizeRoles("provider"),
  startJourney
);

router.patch(
  "/:id/journey/location",
  protect,
  authorizeRoles("provider"),
  addJourneyLocation
);

router.patch(
  "/:id/journey/arrive",
  protect,
  authorizeRoles("provider"),
  arriveAtLocation
);

// ================= SERVICE =================

router.patch(
  "/:id/service/start",
  protect,
  authorizeRoles("provider"),
  startServiceWork
);

router.patch(
  "/:id/service/complete",
  protect,
  authorizeRoles("provider"),
  completeServiceWork
);

// ================= EXISTING PROVIDER REQUESTS =================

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
