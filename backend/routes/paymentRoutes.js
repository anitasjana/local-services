const express = require("express");
const router = express.Router();

const {
  createPayment,
  getMyPayments,
  payServiceRequest,
  createCustomerOnlineOrder,
  verifyCustomerOnlinePayment,
  createProviderCommissionOrder,
  verifyProviderCommissionPayment,
  getPendingProviderPayouts,
  simulateProviderPayout,
  initiateProviderPayout,
  confirmManualProviderPayout,
  syncProviderPayout,
} = require("../controllers/paymentController");

const protect = require("../middleware/authMiddleware");
const authorizeRoles = require("../middleware/roleMiddleware");

router.post("/", protect, createPayment);
router.get("/my", protect, getMyPayments);

router.post("/service-request/:id", protect, payServiceRequest);

router.post(
  "/service-request/:id/online/order",
  protect,
  authorizeRoles("customer"),
  createCustomerOnlineOrder
);
router.post(
  "/service-request/:id/online/verify",
  protect,
  authorizeRoles("customer"),
  verifyCustomerOnlinePayment
);

router.post(
  "/service-request/:id/commission/order",
  protect,
  authorizeRoles("provider"),
  createProviderCommissionOrder
);
router.post(
  "/service-request/:id/commission/verify",
  protect,
  authorizeRoles("provider"),
  verifyProviderCommissionPayment
);

router.get("/provider-payouts", protect, authorizeRoles("admin"), getPendingProviderPayouts);
router.post("/service-request/:id/provider-payout/demo", protect, authorizeRoles("admin"), simulateProviderPayout);
router.post("/service-request/:id/provider-payout/initiate", protect, authorizeRoles("admin"), initiateProviderPayout);
router.post("/service-request/:id/provider-payout/manual-confirm", protect, authorizeRoles("admin"), confirmManualProviderPayout);
router.post("/service-request/:id/provider-payout/sync", protect, authorizeRoles("admin"), syncProviderPayout);

module.exports = router;
