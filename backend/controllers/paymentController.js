const crypto = require("crypto");
const Payment = require("../models/Payment");
const Booking = require("../models/Booking");
const ServiceRequest = require("../models/ServiceRequest");

let Razorpay;
try {
  Razorpay = require("razorpay");
} catch {
  Razorpay = null;
}

const getRazorpay = () => {
  if (!Razorpay) {
    throw new Error("Razorpay package is missing. Run npm install razorpay.");
  }
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error("Razorpay test API keys are not configured in backend .env.");
  }
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
};

const validId = (id) => require("mongoose").Types.ObjectId.isValid(id);

const createHmac = (value, secret) =>
  crypto.createHmac("sha256", secret).update(value).digest("hex");

const safeCompareHex = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || !/^[a-f0-9]+$/i.test(a) || !/^[a-f0-9]+$/i.test(b) || a.length % 2 !== 0) {
    return false;
  }
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
};

const verifyCheckoutSignature = (orderId, paymentId, signature) => {
  const expected = createHmac(
    `${orderId}|${paymentId}`,
    process.env.RAZORPAY_KEY_SECRET
  );
  return safeCompareHex(expected, signature);
};

const cents = (amount) => Math.round(Number(amount || 0) * 100);
const money = (amount) => Number((Number(amount || 0)).toFixed(2));

const createPayment = async (req, res) => {
  try {
    const { bookingId } = req.body;
    if (!bookingId) return res.status(400).json({ message: "Booking ID is required" });

    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ message: "Booking not found" });

    if (booking.customer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You are not allowed to pay for this booking" });
    }

    const existingPayment = await Payment.findOne({ booking: bookingId });
    if (existingPayment) return res.status(400).json({ message: "Payment already exists for this booking" });

    const payment = await Payment.create({
      booking: booking._id,
      customer: booking.customer,
      amount: booking.price,
      commission: 0,
      providerAmount: booking.price,
      paymentMethod: booking.paymentMethod,
    });

    return res.status(201).json({ message: "Payment created successfully", payment });
  } catch (error) {
    console.error("Create payment error:", error);
    return res.status(500).json({ message: error.message });
  }
};

const payServiceRequest = async (_req, res) => {
  return res.status(410).json({
    message: "Demo payment has been disabled. Use the Razorpay order and verification endpoints.",
  });
};

const getMyPayments = async (req, res) => {
  try {
    const payments = await Payment.find({ customer: req.user._id }).populate("booking");
    return res.status(200).json({ payments });
  } catch (error) {
    console.error("Get payments error:", error);
    return res.status(500).json({ message: error.message });
  }
};

// CUSTOMER: create an online checkout order for the complete bill.
// All money is collected into Nearlink's Razorpay merchant account.
// The provider's net share is tracked as a pending admin payout.
const createCustomerOnlineOrder = async (req, res) => {
  try {
    const { id } = req.params;
    if (!validId(id)) return res.status(400).json({ message: "Invalid service request ID." });

    const request = await ServiceRequest.findOne({ _id: id, customer: req.user._id });
    if (!request) return res.status(404).json({ message: "Service request not found." });

    if (request.status !== "completed") {
      return res.status(400).json({ message: "Service must be completed before payment." });
    }
    if (!request.billing || !["pending_customer_confirmation", "confirmed"].includes(request.billing.billStatus)) {
      return res.status(400).json({ message: "Bill is not ready for online payment." });
    }
    if (request.paymentStatus === "paid" || request.billing.billStatus === "paid") {
      return res.status(409).json({ message: "This request is already paid.", alreadyPaid: true });
    }

    const total = money(request.billing.totalAmount);
    if (!Number.isFinite(total) || total <= 0) {
      return res.status(400).json({ message: "Invalid bill amount." });
    }

    await request.populate("customer", "name email phone");
    const client = getRazorpay();
    // Reuse a still-unpaid order so retries don't create multiple active orders.
    let order;
    if (request.razorpayOrderId) {
      try {
        const existing = await client.orders.fetch(request.razorpayOrderId);
        if (existing.status !== "paid" && Number(existing.amount) === cents(total)) {
          order = existing;
        }
      } catch {
        order = null;
      }
    }
    if (!order) {
      order = await client.orders.create({
        amount: cents(total),
        currency: "INR",
        receipt: `nl-cust-${request._id}-${Date.now()}`.slice(0, 40),
        notes: {
          serviceRequestId: request._id.toString(),
          paymentPurpose: "customer_bill",
        },
      });
      request.razorpayOrderId = order.id;
      request.paymentMethod = "online";
      await request.save();
    }

    return res.status(201).json({
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      customer: {
        name: request.customer?.name || "",
        email: request.customer?.email || "",
        contact: request.phone || "",
      },
      requestId: request._id,
    });
  } catch (error) {
    console.error("Create customer Razorpay order error:", error);
    return res.status(500).json({ message: error.message || "Could not start online payment." });
  }
};

const verifyCustomerOnlinePayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    if (!validId(id)) return res.status(400).json({ message: "Invalid service request ID." });

    const request = await ServiceRequest.findOne({ _id: id, customer: req.user._id });
    if (!request) return res.status(404).json({ message: "Service request not found." });

    if (request.paymentStatus === "paid" && request.razorpayPaymentId) {
      return res.status(200).json({ message: "Payment already verified.", request, alreadyPaid: true });
    }
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature ||
        !verifyCheckoutSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      return res.status(400).json({ message: "Payment signature verification failed." });
    }

    const client = getRazorpay();
    const [payment, order] = await Promise.all([
      client.payments.fetch(razorpay_payment_id),
      client.orders.fetch(razorpay_order_id),
    ]);
    const orderNotes = order.notes || {};
    if (payment.order_id !== razorpay_order_id || order.id !== razorpay_order_id ||
        Number(payment.amount) !== cents(request.billing.totalAmount) ||
        Number(order.amount) !== cents(request.billing.totalAmount) ||
        payment.currency !== "INR" || payment.status !== "captured" ||
        orderNotes.serviceRequestId !== request._id.toString() ||
        orderNotes.paymentPurpose !== "customer_bill") {
      return res.status(400).json({ message: "Razorpay payment is not captured or does not match the bill amount/request." });
    }

    const paidAt = new Date();
    request.razorpayOrderId = razorpay_order_id;
    request.paymentMethod = "online";
    request.paymentStatus = "paid";
    request.billing.billStatus = "paid";
    request.billing.customerPaidAt = paidAt;
    request.onlinePaymentPaidAt = paidAt;
    request.razorpayPaymentId = razorpay_payment_id;
    request.razorpayPaymentSignature = razorpay_signature;
    // Online collection is held by Nearlink. Platform commission is retained,
    // and the provider's net share becomes an admin payout obligation.
    request.platformCommissionStatus = "not_due";
    request.providerPayoutStatus = Number(request.billing.providerAmount) > 0 ? "pending" : "not_due";
    await request.save();

    return res.status(200).json({ message: "Payment captured and verified.", request });
  } catch (error) {
    console.error("Verify customer payment error:", error);
    return res.status(500).json({ message: error.message || "Payment verification failed." });
  }
};

// PROVIDER: Create Razorpay order for commission on cash jobs.
const createProviderCommissionOrder = async (req, res) => {
  try {
    const { id } = req.params;

    if (!validId(id)) {
      return res.status(400).json({
        message: "Invalid service request ID.",
      });
    }

    const ProviderProfile = require("../models/ProviderProfile");

    const provider = await ProviderProfile.findOne({
      user: req.user._id,
      approvalStatus: "approved",
    });

    if (!provider) {
      return res.status(404).json({
        message: "Approved provider profile not found.",
      });
    }

    const request = await ServiceRequest.findOne({
      _id: id,
      assignedProvider: provider._id,
    });

    if (!request) {
      return res.status(404).json({
        message: "This request is not assigned to you.",
      });
    }

    // Cash bill can be paid according to billing.billStatus
    const customerPaid =
      request.paymentStatus === "paid" ||
      request.billing?.billStatus === "paid";

    if (
      request.paymentMethod !== "cash" ||
      !customerPaid ||
      request.platformCommissionStatus !== "pending"
    ) {
      return res.status(400).json({
        message:
          "Commission payment is not due. Check cash confirmation and commission status.",
      });
    }

    const amount = money(
      request.billing?.commissionAmount
    );

    if (amount <= 0) {
      return res.status(400).json({
        message: "Commission amount is invalid.",
      });
    }

    const client = getRazorpay();

    let order = null;

    // Reuse existing unpaid Razorpay order
    if (request.commissionRazorpayOrderId) {
      try {
        const existing = await client.orders.fetch(
          request.commissionRazorpayOrderId
        );

        if (
          existing.status !== "paid" &&
          Number(existing.amount) === cents(amount)
        ) {
          order = existing;
        }
      } catch (fetchError) {
        console.warn(
          "Existing commission order could not be fetched:",
          fetchError.message
        );
      }
    }

    // Create new Razorpay order
    if (!order) {
      order = await client.orders.create({
        amount: cents(amount),
        currency: "INR",
        receipt: `nl-comm-${request._id}-${Date.now()}`.slice(
          0,
          40
        ),
        notes: {
          serviceRequestId: request._id.toString(),
          paymentPurpose: "provider_commission",
        },
      });

      request.commissionRazorpayOrderId = order.id;

      await request.save();
    }

    return res.status(201).json({
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      requestId: request._id,
    });
  } catch (error) {
    console.error(
      "Create commission order error:",
      error
    );

    return res.status(500).json({
      message:
        error.message ||
        "Could not start commission payment.",
    });
  }
};

const verifyProviderCommissionPayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    if (!validId(id)) return res.status(400).json({ message: "Invalid service request ID." });
    const ProviderProfile = require("../models/ProviderProfile");
    const provider = await ProviderProfile.findOne({ user: req.user._id, approvalStatus: "approved" });
    if (!provider) return res.status(404).json({ message: "Approved provider profile not found." });
    const request = await ServiceRequest.findOne({ _id: id, assignedProvider: provider._id });
    if (!request) return res.status(404).json({ message: "This request is not assigned to you." });
    if (request.platformCommissionStatus === "verified" && request.commissionRazorpayPaymentId) {
      return res.status(200).json({ message: "Commission already verified.", request, alreadyPaid: true });
    }
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: "Razorpay order, payment and signature are required." });
    }
    // Verify the submitted order itself and its Razorpay notes against this request.
    // This also recovers legacy orders whose order ID was not persisted by the old strict schema.
    if (!verifyCheckoutSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      return res.status(400).json({ message: "Payment signature verification failed." });
    }
    const client = getRazorpay();
    const [payment, order] = await Promise.all([
      client.payments.fetch(razorpay_payment_id),
      client.orders.fetch(razorpay_order_id),
    ]);
    const notes = order.notes || {};
    if (payment.order_id !== razorpay_order_id || order.id !== razorpay_order_id ||
        Number(payment.amount) !== cents(request.billing.commissionAmount) ||
        Number(order.amount) !== cents(request.billing.commissionAmount) ||
        payment.currency !== "INR" || payment.status !== "captured" ||
        notes.serviceRequestId !== request._id.toString() ||
        notes.paymentPurpose !== "provider_commission") {
      return res.status(400).json({ message: "Commission payment is not captured or does not match the request and amount." });
    }
    request.commissionRazorpayOrderId = razorpay_order_id;
    request.platformCommissionStatus = "verified";
    request.platformCommissionVerifiedAt = new Date();
    request.platformCommissionSubmittedAt = new Date();
    request.platformCommissionReference = razorpay_payment_id;
    request.commissionRazorpayPaymentId = razorpay_payment_id;
    request.commissionRazorpaySignature = razorpay_signature;
    await request.save();
    await request.populate([
      { path: "customer", select: "name email phone" },
      { path: "assignedProvider", populate: [{ path: "user", select: "name email phone" }, { path: "service", select: "name slug" }] },
    ]);
    return res.status(200).json({ message: "Commission payment captured and verified.", request });
  } catch (error) {
    console.error("Verify commission payment error:", error);
    return res.status(500).json({ message: error.message || "Commission payment verification failed." });
  }
};

const getRazorpayXConfig = () => {
  const key = process.env.RAZORPAYX_KEY_ID || process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAYX_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET;
  const accountNumber = process.env.RAZORPAYX_ACCOUNT_NUMBER;
  if (!key || !secret || !accountNumber) throw new Error("RazorpayX Test Mode credentials (key, secret, account number) are missing.");
  return { key, secret, accountNumber };
};
const razorpayXRequest = async (path, method = "GET", body = null, headers = {}) => {
  const { key, secret } = getRazorpayXConfig();
  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`, "Content-Type": "application/json", ...headers },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error?.description || data.error?.reason || `RazorpayX API returned ${response.status}`;
    const err = new Error(message); err.status = response.status; err.data = data; throw err;
  }
  return data;
};
const payoutStatusMap = (status) => {
  const s = String(status || "").toLowerCase();
  if (s === "processed") return "settled";
  if (s === "queued") return "queued";
  if (s === "processing" || s === "initiated") return "processing";
  if (s === "pending") return "pending";
  if (s === "failed" || s === "rejected" || s === "cancelled") return "failed";
  if (s === "reversed") return "reversed";
  return "pending";
};
const getPendingProviderPayouts = async (req, res) => {
  try {
    const requests = await ServiceRequest.find({
      paymentMethod: "online",
      $or: [
        { paymentStatus: "paid" },
        { "billing.billStatus": "paid" },
      ],
      // Include legacy records whose payout status was never initialized.
      providerPayoutStatus: { $in: ["not_due", "pending", "queued", "processing", "failed", "reversed"] },
    }).populate("customer", "name email").populate({ path: "assignedProvider", populate: { path: "user", select: "name email phone" } }).sort({ onlinePaymentPaidAt: -1 });
    return res.status(200).json({ requests });
  } catch (error) {
    console.error("Get provider payouts error:", error);
    return res.status(500).json({ message: "Could not load provider payouts." });
  }
};
const initiateProviderPayout = async (req, res) => {
  let payoutRequestForRecovery = null;
  try {
    const { id } = req.params;
    const { upiId } = req.body || {};
    if (!validId(id)) return res.status(400).json({ message: "Invalid service request ID." });
    if (!/^[\w.\-]{2,}@[\w]{2,}$/.test(String(upiId || "").trim())) return res.status(400).json({ message: "Enter a valid provider UPI ID." });
    const request = await ServiceRequest.findOne({
      _id: id,
      paymentMethod: "online",
      $or: [{ paymentStatus: "paid" }, { "billing.billStatus": "paid" }],
    }).populate("customer", "name email phone").populate({ path: "assignedProvider", populate: { path: "user", select: "name email phone" } });
    if (!request) return res.status(404).json({ message: "Paid online request not found." });
    payoutRequestForRecovery = request;
    if (request.providerPayoutStatus === "settled") return res.status(409).json({ message: "Provider payout is already processed." });
    if (["queued", "processing", "pending"].includes(request.providerPayoutStatus) && request.providerRazorpayPayoutId) return res.status(409).json({ message: "A payout is already in progress. Sync its status instead of creating another." });
    // Normalize old online-paid requests that still have the schema default "not_due".
    if (request.providerPayoutStatus === "not_due") request.providerPayoutStatus = "pending";
    const amount = money(request.billing?.providerAmount);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ message: "Provider payout amount is invalid." });
    const profile = request.assignedProvider;
    const user = profile?.user;
    if (!profile || !user) return res.status(400).json({ message: "Assigned provider profile is unavailable." });
    const beneficiaryUpi = String(upiId).trim();
    // Save the provider's beneficiary details first so future payouts can auto-fill,
    // even if RazorpayX credentials or its API are temporarily unavailable.
    if (profile.payoutUpiId !== beneficiaryUpi) {
      profile.payoutUpiId = beneficiaryUpi;
      await profile.save();
    }
    const { accountNumber } = getRazorpayXConfig();
    if (request.providerPayoutStatus === "processing" && !request.providerRazorpayPayoutId && request.providerPayoutUpiId && request.providerPayoutUpiId !== beneficiaryUpi) {
      return res.status(409).json({ message: "An earlier payout request has an unknown outcome. Retry with the same UPI ID to safely recover it; do not change beneficiary details yet." });
    }
    // Create contact/fund account only when not already created for this beneficiary.
    let contactId = request.providerPayoutContactId;
    let fundAccountId = request.providerPayoutFundAccountId;
    if (!contactId) {
      const contact = await razorpayXRequest("/contacts", "POST", {
        name: user.name || "Nearlink Provider", email: user.email || undefined, contact: user.phone || undefined,
        type: "vendor", reference_id: `nlprov${String(profile._id).slice(-12)}`, notes: { providerProfileId: String(profile._id) },
      });
      contactId = contact.id;
      request.providerPayoutContactId = contactId;
    }
    // Recreate fund account if UPI changed.
    if (!fundAccountId || request.providerPayoutUpiId !== beneficiaryUpi) {
      const fund = await razorpayXRequest("/fund_accounts", "POST", {
        contact_id: contactId, account_type: "vpa", vpa: { address: beneficiaryUpi },
      });
      fundAccountId = fund.id;
      request.providerPayoutFundAccountId = fundAccountId;
      request.providerPayoutUpiId = beneficiaryUpi;
      profile.payoutUpiId = beneficiaryUpi;
      await profile.save();
    }
    const idempotencyKey = ["failed", "reversed"].includes(request.providerPayoutStatus)
      ? crypto.randomUUID()
      : (request.providerPayoutIdempotencyKey || crypto.randomUUID());
    request.providerPayoutIdempotencyKey = idempotencyKey;
    request.providerPayoutStatus = "processing";
    request.providerPayoutInitiatedAt = new Date();
    await request.save();
    const attemptNumber = (request.providerPayoutAttempts?.length || 0) + 1;
    const payoutReferenceId = `NL${String(request._id).replace(/-/g, "").slice(-16)}A${attemptNumber}`;
    const payout = await razorpayXRequest("/payouts", "POST", {
      account_number: accountNumber, fund_account_id: fundAccountId, amount: cents(amount), currency: "INR",
      mode: "UPI", purpose: "payout", queue_if_low_balance: true,
      reference_id: payoutReferenceId,
      narration: "Nearlink Provider", notes: { serviceRequestId: String(request._id), providerProfileId: String(profile._id) },
    }, { "X-Payout-Idempotency": idempotencyKey });
    request.providerRazorpayPayoutId = payout.id;
    request.providerPayoutReference = payout.utr || payout.reference_id || payout.id;
    request.providerPayoutStatusDetails = payout.status_details?.description || payout.status_details?.reason || "";
    request.providerPayoutMode = "razorpayx";
    request.providerPayoutStatus = payoutStatusMap(payout.status);
    if (request.providerPayoutStatus === "settled") request.providerPaidAt = new Date();
    request.providerPayoutAttempts.push({ payoutId: payout.id, idempotencyKey, amount, upiId: beneficiaryUpi, status: request.providerPayoutStatus, initiatedAt: request.providerPayoutInitiatedAt, updatedAt: new Date(), reference: request.providerPayoutReference });
    await request.save();
    await request.populate([ { path: "customer", select: "name email" }, { path: "assignedProvider", populate: { path: "user", select: "name email phone" } } ]);
    return res.status(200).json({ message: `RazorpayX payout initiated (${payout.status}).`, request, payout });
  } catch (error) {
    console.error("Initiate RazorpayX payout error:", error.data || error);
    // A definitive 4xx response means the payout was rejected. Network/5xx outcomes
    // remain unresolved so the same idempotency key can be recovered safely.
    if (payoutRequestForRecovery && error.status >= 400 && error.status < 500 && error.status !== 409 && payoutRequestForRecovery.providerPayoutStatus === "processing" && !payoutRequestForRecovery.providerRazorpayPayoutId) {
      payoutRequestForRecovery.providerPayoutStatus = "failed";
      payoutRequestForRecovery.providerPayoutStatusDetails = error.message || "Payout request rejected.";
      payoutRequestForRecovery.providerPayoutAttempts.push({
        payoutId: "", idempotencyKey: payoutRequestForRecovery.providerPayoutIdempotencyKey,
        amount: Number(payoutRequestForRecovery.billing?.providerAmount || 0),
        upiId: payoutRequestForRecovery.providerPayoutUpiId,
        status: "failed", initiatedAt: payoutRequestForRecovery.providerPayoutInitiatedAt,
        updatedAt: new Date(), reference: "",
      });
      await payoutRequestForRecovery.save().catch((saveError) => console.error("Payout failure status save error:", saveError));
    }
    return res.status(error.status || 500).json({ message: error.message || "Unable to initiate provider payout." });
  }
};

const simulateProviderPayout = async (req, res) => {
  try {
    const { id } = req.params;
    if (!validId(id)) return res.status(400).json({ message: "Invalid service request ID." });

    const request = await ServiceRequest.findOne({
      _id: id,
      paymentMethod: "online",
      $or: [{ paymentStatus: "paid" }, { "billing.billStatus": "paid" }],
    }).populate("customer", "name email").populate({
      path: "assignedProvider",
      populate: { path: "user", select: "name email phone" },
    });

    if (!request) return res.status(404).json({ message: "Paid online service request not found." });
    if (!request.assignedProvider?.user) return res.status(400).json({ message: "Assigned provider profile is unavailable." });
    if (request.providerPayoutStatus === "settled" || request.providerPayoutMode === "manual" || request.providerPayoutMode === "razorpayx") {
      return res.status(409).json({ message: "A real/manual payout is already recorded. Demo payout is not allowed." });
    }
    if (request.providerRazorpayPayoutId) {
      return res.status(409).json({ message: "A RazorpayX payout exists. Sync it instead of creating a demo payout." });
    }

    const amount = money(request.billing?.providerAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ message: "Provider payout amount is invalid." });
    }

    request.providerPayoutStatus = "demo";
    request.providerPayoutMode = "demo";
    request.providerPayoutDemoAt = new Date();
    request.providerPayoutInitiatedAt = request.providerPayoutDemoAt;
    request.providerPaidAt = null;
    request.providerPayoutReference = `DEMO-${String(request._id).slice(-8).toUpperCase()}`;
    request.providerPayoutStatusDetails = "Simulated payout only. No money was transferred to the provider.";
    request.providerPayoutAttempts.push({
      payoutId: "demo-payout",
      idempotencyKey: `demo-${request._id}`,
      amount,
      upiId: request.assignedProvider.payoutUpiId || "",
      status: "demo",
      initiatedAt: request.providerPayoutDemoAt,
      updatedAt: request.providerPayoutDemoAt,
      reference: request.providerPayoutReference,
    });
    await request.save();
    await request.populate([
      { path: "customer", select: "name email" },
      { path: "assignedProvider", populate: { path: "user", select: "name email phone" } },
    ]);
    return res.status(200).json({
      message: `Demo payout of ₹${amount.toFixed(2)} recorded. No actual transfer was made.`,
      request,
      simulated: true,
    });
  } catch (error) {
    console.error("Simulate provider payout error:", error);
    return res.status(500).json({ message: error.message || "Could not record demo payout." });
  }
};

const confirmManualProviderPayout = async (req, res) => {
  try {
    const { id } = req.params;
    const { upiId, transferReference } = req.body || {};
    if (!validId(id)) return res.status(400).json({ message: "Invalid service request ID." });
    const beneficiaryUpi = String(upiId || "").trim();
    const reference = String(transferReference || "").trim();
    if (!/^[\w.\-]{2,}@[\w]{2,}$/.test(beneficiaryUpi)) return res.status(400).json({ message: "Enter a valid provider UPI ID." });
    if (reference.length < 4 || reference.length > 100) return res.status(400).json({ message: "Enter the UPI transaction ID / reference (at least 4 characters)." });
    const request = await ServiceRequest.findOne({
      _id: id,
      paymentMethod: "online",
      $or: [{ paymentStatus: "paid" }, { "billing.billStatus": "paid" }],
    }).populate("customer", "name email").populate({ path: "assignedProvider", populate: { path: "user", select: "name email phone" } });
    if (!request) return res.status(404).json({ message: "Paid online service request not found." });
    if (request.providerPayoutStatus === "settled") return res.status(409).json({ message: "Provider payout is already marked paid." });
    const amount = money(request.billing?.providerAmount);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ message: "Provider payout amount is invalid." });
    if (!request.assignedProvider?.user) return res.status(400).json({ message: "Assigned provider profile is unavailable." });
    request.providerPayoutUpiId = beneficiaryUpi;
    request.assignedProvider.payoutUpiId = beneficiaryUpi;
    await request.assignedProvider.save();
    request.providerPayoutStatus = "settled";
    request.providerPayoutMode = "manual";
    request.providerPaidAt = new Date();
    request.providerPayoutReference = reference;
    request.providerPayoutStatusDetails = "Manually transferred by admin and confirmed.";
    request.providerPayoutInitiatedAt = request.providerPayoutInitiatedAt || new Date();
    request.providerPayoutAttempts.push({
      payoutId: "manual-upi", idempotencyKey: `manual-${reference}`,
      amount, upiId: beneficiaryUpi, status: "settled",
      initiatedAt: request.providerPayoutInitiatedAt, updatedAt: new Date(), reference,
    });
    await request.save();
    return res.status(200).json({ message: `Manual UPI transfer of ₹${amount.toFixed(2)} recorded as paid.`, request });
  } catch (error) {
    console.error("Confirm manual provider payout error:", error);
    return res.status(500).json({ message: error.message || "Could not record manual provider payout." });
  }
};

const syncProviderPayout = async (req, res) => {
  try {
    const { id } = req.params;
    if (!validId(id)) return res.status(400).json({ message: "Invalid service request ID." });
    const request = await ServiceRequest.findOne({ _id: id, paymentMethod: "online", paymentStatus: "paid" });
    if (!request || !request.providerRazorpayPayoutId) return res.status(404).json({ message: "RazorpayX payout not found for this request." });
    const payout = await razorpayXRequest(`/payouts/${request.providerRazorpayPayoutId}`);
    request.providerPayoutMode = "razorpayx";
    request.providerPayoutStatus = payoutStatusMap(payout.status);
    request.providerPayoutReference = payout.utr || payout.reference_id || payout.id;
    request.providerPayoutStatusDetails = payout.status_details?.description || payout.status_details?.reason || "";
    if (request.providerPayoutStatus === "settled") request.providerPaidAt = request.providerPaidAt || new Date();
    if (["failed", "reversed"].includes(request.providerPayoutStatus)) request.providerPaidAt = null;
    const latestAttempt = request.providerPayoutAttempts?.[request.providerPayoutAttempts.length - 1];
    if (latestAttempt) { latestAttempt.status = request.providerPayoutStatus; latestAttempt.updatedAt = new Date(); latestAttempt.reference = request.providerPayoutReference; }
    await request.save();
    await request.populate([ { path: "customer", select: "name email" }, { path: "assignedProvider", populate: { path: "user", select: "name email phone" } } ]);
    return res.status(200).json({ message: `Payout status synced: ${payout.status}.`, request, payout });
  } catch (error) {
    console.error("Sync RazorpayX payout error:", error.data || error);
    return res.status(error.status || 500).json({ message: error.message || "Could not sync payout status." });
  }
};

// Razorpay webhook. Mount this route with express.raw() BEFORE express.json().
const razorpayWebhook = async (req, res) => {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers["x-razorpay-signature"];
    if (!secret || !signature || !Buffer.isBuffer(req.body)) {
      return res.status(400).send("Webhook configuration/body invalid");
    }
    const expected = createHmac(req.body, secret);
    if (!safeCompareHex(expected, signature)) {
      return res.status(400).send("Invalid webhook signature");
    }

    const eventId = req.headers["x-razorpay-event-id"];
    const event = JSON.parse(req.body.toString("utf8"));
    if (String(event.event || "").startsWith("payout.")) {
      const payoutEntity = event.payload?.payout?.entity;
      if (!payoutEntity?.id) return res.status(200).json({ received: true, ignored: true });
      const payoutRequest = await ServiceRequest.findOne({ providerRazorpayPayoutId: payoutEntity.id });
      if (!payoutRequest) return res.status(200).json({ received: true, unmatched: true });
      if (eventId && payoutRequest.providerPayoutWebhookEventIds?.includes(eventId)) return res.status(200).json({ received: true, duplicate: true });
      payoutRequest.providerPayoutStatus = payoutStatusMap(payoutEntity.status);
      payoutRequest.providerPayoutReference = payoutEntity.utr || payoutEntity.reference_id || payoutEntity.id;
      payoutRequest.providerPayoutStatusDetails = payoutEntity.status_details?.description || payoutEntity.status_details?.reason || "";
      if (payoutRequest.providerPayoutStatus === "settled") payoutRequest.providerPaidAt = payoutRequest.providerPaidAt || new Date();
      if (["failed", "reversed"].includes(payoutRequest.providerPayoutStatus)) payoutRequest.providerPaidAt = null;
      if (eventId) {
        payoutRequest.providerPayoutWebhookEventIds.push(eventId);
        if (payoutRequest.providerPayoutWebhookEventIds.length > 100) payoutRequest.providerPayoutWebhookEventIds = payoutRequest.providerPayoutWebhookEventIds.slice(-100);
      }
      const lastAttempt = payoutRequest.providerPayoutAttempts?.[payoutRequest.providerPayoutAttempts.length - 1];
      if (lastAttempt) { lastAttempt.status = payoutRequest.providerPayoutStatus; lastAttempt.updatedAt = new Date(); lastAttempt.reference = payoutRequest.providerPayoutReference; }
      await payoutRequest.save();
      return res.status(200).json({ received: true, payoutUpdated: true });
    }
    if (!["payment.captured", "order.paid"].includes(event.event)) return res.status(200).json({ received: true, ignored: true });

    const paymentEntity = event.payload?.payment?.entity;
    const orderEntity = event.payload?.order?.entity;
    const orderId = paymentEntity?.order_id || orderEntity?.id;
    const paymentId = paymentEntity?.id;
    const captured = paymentEntity?.status === "captured" || event.event === "order.paid";
    if (!orderId || !paymentId || !captured) return res.status(200).json({ received: true, ignored: true });

    let request = await ServiceRequest.findOne({ razorpayOrderId: orderId });
    let type = "customer";
    if (!request) {
      request = await ServiceRequest.findOne({ commissionRazorpayOrderId: orderId });
      type = "commission";
    }
    if (!request) return res.status(200).json({ received: true, unmatched: true });

    if (eventId && Array.isArray(request.razorpayWebhookEventIds) && request.razorpayWebhookEventIds.includes(eventId)) {
      return res.status(200).json({ received: true, duplicate: true });
    }

    const amount = Number(paymentEntity.amount);
    if (type === "customer" && request.paymentStatus !== "paid" &&
        amount === cents(request.billing.totalAmount) && paymentEntity.currency === "INR") {
      request.paymentMethod = "online";
      request.paymentStatus = "paid";
      request.billing.billStatus = "paid";
      request.billing.customerPaidAt = new Date();
      request.onlinePaymentPaidAt = new Date();
      request.razorpayPaymentId = paymentId;
      request.providerPayoutStatus = Number(request.billing.providerAmount) > 0 ? "pending" : "not_due";
      request.platformCommissionStatus = "not_due";
    } else if (type === "commission" && request.platformCommissionStatus !== "verified" &&
        amount === cents(request.billing.commissionAmount) && paymentEntity.currency === "INR") {
      request.platformCommissionStatus = "verified";
      request.platformCommissionVerifiedAt = new Date();
      request.platformCommissionSubmittedAt = new Date();
      request.platformCommissionReference = paymentId;
      request.commissionRazorpayPaymentId = paymentId;
    }
    if (eventId) {
      if (!Array.isArray(request.razorpayWebhookEventIds)) request.razorpayWebhookEventIds = [];
      request.razorpayWebhookEventIds.push(eventId);
      // Keep the event list bounded while preserving recent duplicate protection.
      if (request.razorpayWebhookEventIds.length > 100) request.razorpayWebhookEventIds = request.razorpayWebhookEventIds.slice(-100);
    }
    await request.save();
    return res.status(200).json({ received: true });
  } catch (error) {
    console.error("Razorpay webhook error:", error);
    // 5xx causes Razorpay to retry delivery.
    return res.status(500).send("Webhook processing failed");
  }
};

module.exports = {
  createPayment,
  payServiceRequest,
  getMyPayments,
  createCustomerOnlineOrder,
  verifyCustomerOnlinePayment,
  createProviderCommissionOrder,
  verifyProviderCommissionPayment,
  getPendingProviderPayouts,
  initiateProviderPayout,
  simulateProviderPayout,
  confirmManualProviderPayout,
  syncProviderPayout,
  razorpayWebhook,
};
