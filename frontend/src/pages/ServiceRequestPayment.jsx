import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";
import "./ServiceRequestPayment.css";

const loadRazorpay = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(true);

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => reject(new Error("Unable to load Razorpay checkout."));
    document.body.appendChild(script);
  });

export default function ServiceRequestPayment() {
  const { id } = useParams();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState("online");
  const [cashView, setCashView] = useState(false);
  const [onlineProcessing, setOnlineProcessing] = useState(false);
  const [cashSubmitting, setCashSubmitting] = useState(false);
  const [error, setError] = useState("");

  const user = JSON.parse(
    sessionStorage.getItem("nearlink_user") || "{}"
  );

  // Fetch service request and payment status
  const fetchRequest = async () => {
    try {
      const response = await api.get("/service-requests/my");

      const requests = Array.isArray(response.data)
        ? response.data
        : response.data.requests || [];

      const found = requests.find((item) => item._id === id);

      if (!found) {
        setError("Service request not found.");
        setRequest(null);
        return;
      }

      setRequest(found);

      // Restore payment method from backend
      if (found.paymentMethod) {
        setPaymentMethod(found.paymentMethod);
      }

      // Restore cash screen if cash was selected
      if (
        found.paymentMethod === "cash" &&
        found.billing?.billStatus ===
          "pending_cash_confirmation"
      ) {
        setCashView(true);
        setOnlineProcessing(false);
      }

      // Cash receipt after provider confirms
      if (
        found.paymentMethod === "cash" &&
        found.paymentStatus === "paid"
      ) {
        setCashView(true);
        setOnlineProcessing(false);
      }

      setError("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load bill."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequest();

    const interval = setInterval(fetchRequest, 5000);

    return () => clearInterval(interval);
  }, [id]);

  const billing = request?.billing || {};

  const provider =
    request?.assignedProvider ||
    request?.provider ||
    request?.assignedTo ||
    {};

  const providerName =
    provider?.name ||
    provider?.user?.name ||
    provider?.fullName ||
    "Assigned provider";

  const providerPhoto =
    provider?.photo ||
    provider?.profilePhoto ||
    provider?.avatar ||
    provider?.user?.photo ||
    "";

  const category =
    request?.category ||
    request?.service?.name ||
    request?.serviceName ||
    "Service";

  const address =
    typeof request?.address === "string"
      ? request.address
      : request?.address?.fullAddress ||
        request?.address?.street ||
        request?.customerAddress ||
        "Address not available";

  const scheduledDate =
    request?.scheduledDate ||
    request?.date ||
    request?.createdAt;

  const scheduledTime =
    request?.scheduledTime ||
    request?.time ||
    request?.preferredTime ||
    "";

  const amount = Number(billing.totalAmount || 0);

  const isPaid =
    billing.billStatus === "paid" ||
    request?.paymentStatus === "paid";

  const cashPending =
    billing.billStatus === "pending_cash_confirmation";

  const billReady =
    billing.billStatus === "pending_customer_confirmation" ||
    billing.billStatus === "confirmed" ||
    billing.billStatus === "pending_cash_confirmation";

  const formatAmount = (value) =>
    `₹${Number(value || 0).toFixed(2)}`;

  const formatDate = (value) => {
    if (!value) return "Date not available";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return value;
    }

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const extraCharges = Array.isArray(billing.extraCharges)
    ? billing.extraCharges
    : [];

  const extraDescription =
    extraCharges
      .map((item) => {
        if (typeof item === "string") return item;

        return (
          item.description ||
          item.reason ||
          item.name ||
          ""
        );
      })
      .filter(Boolean)
      .join(", ") ||
    billing.extraChargesDescription ||
    billing.extraDescription ||
    "";

  // Payment action: cash selection or verified Razorpay checkout
const handlePaymentAction = async () => {
  if (isPaid || amount <= 0 || cashSubmitting || onlineProcessing) {
    return;
  }

  setError("");

  // CASH PAYMENT — existing working flow preserved
  if (paymentMethod === "cash") {
    try {
      setCashSubmitting(true);

      const response = await api.patch(
        `/service-requests/${id}/payment/cash-select`,
        {}
      );

      if (response.data?.request) {
        setRequest(response.data.request);
      }

      setCashView(true);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to select cash payment."
      );
    } finally {
      setCashSubmitting(false);
    }

    return;
  }

  // ONLINE PAYMENT
  try {
    setOnlineProcessing(true);

    await loadRazorpay();

    // 1. Create Razorpay order
    const orderResponse = await api.post(
      `/payments/service-request/${id}/online/order`,
      {}
    );

    const orderData = orderResponse.data;

    // Backend returns orderId directly, not order.id
    const orderId = orderData.orderId;
    const orderAmount = orderData.amount;
    const currency = orderData.currency;
    const keyId = orderData.keyId;
    const customer = orderData.customer;

    if (!orderId || !keyId || !orderAmount) {
      throw new Error(
        "Payment order response is incomplete."
      );
    }

    // 2. Open Razorpay Checkout
    const checkout = new window.Razorpay({
      key: keyId,
      amount: orderAmount,
      currency: currency || "INR",
      name: "Nearlink",
      description: `Service request #${id.slice(-6).toUpperCase()}`,
      order_id: orderId,

      prefill: {
        name: customer?.name || user?.name || "",
        email: customer?.email || user?.email || "",
        contact: customer?.contact || user?.phone || "",
      },

      notes: {
        serviceRequestId: id,
        paymentPurpose: "customer_bill",
      },

      theme: {
        color: "#2563eb",
      },

      // 3. Razorpay payment callback
      handler: async (checkoutResult) => {
        try {
          // 4. Verify payment on backend
          const verifyResponse = await api.post(
            `/payments/service-request/${id}/online/verify`,
            {
              razorpay_order_id:
                checkoutResult.razorpay_order_id,

              razorpay_payment_id:
                checkoutResult.razorpay_payment_id,

              razorpay_signature:
                checkoutResult.razorpay_signature,
            }
          );

          const updatedRequest =
            verifyResponse.data?.request;

          if (updatedRequest) {
            setRequest(updatedRequest);
          }

          // 5. Reload latest saved payment status
          await fetchRequest();

          setError("");
        } catch (verifyError) {
          setError(
            verifyError.response?.data?.message ||
              "Payment was received, but verification is pending. Please refresh."
          );

          // Check whether webhook already updated it
          try {
            await fetchRequest();
          } catch {
            // Keep verification error visible
          }
        } finally {
          setOnlineProcessing(false);
        }
      },

      modal: {
        ondismiss: () => {
          setOnlineProcessing(false);
        },
      },
    });

    checkout.on("payment.failed", (event) => {
      setError(
        event.error?.description ||
          "Payment failed. Please try again."
      );

      setOnlineProcessing(false);
    });

    checkout.open();
  } catch (err) {
    console.error("Customer online payment error:", err);

    setError(
      err.response?.data?.message ||
        err.message ||
        "Could not start online payment."
    );

    setOnlineProcessing(false);
  }
};

  // Back to bill review
  const backToBill = () => {
    setOnlineProcessing(false);
    setCashView(false);
    setError("");
  };

  // Shared provider/service information
  const renderLeftSide = () => (
    <div className="bill-left">
      <section className="bill-provider-card">
        <div className="bill-provider-photo">
          {providerPhoto ? (
            <img
              src={providerPhoto}
              alt={providerName}
            />
          ) : (
            <span>
              {providerName.charAt(0).toUpperCase()}
            </span>
          )}
        </div>

        <div className="bill-provider-info">
          <h2>{providerName}</h2>

          <p>
            {category}
            {provider?.rating
              ? ` · ${provider.rating}`
              : ""}
          </p>
        </div>
      </section>

      <section className="bill-service-card">
        <div className="bill-info-group">
          <label>SERVICE CATEGORY</label>
          <p>{category}</p>
        </div>

        <div className="bill-info-group">
          <label>CUSTOMER ADDRESS</label>
          <p>{address}</p>
        </div>

        <div className="bill-info-group">
          <label>SERVICE DATE AND TIME</label>
          <p>
            {formatDate(scheduledDate)}
            {scheduledTime
              ? `, ${scheduledTime}`
              : ""}
          </p>
        </div>

        <div className="bill-info-group">
          <label>BILL</label>

          <p>
            Base {formatAmount(billing.basePrice)}
            {Number(billing.extraChargesTotal || 0) > 0
              ? ` + extra materials ${formatAmount(
                  billing.extraChargesTotal
                )}`
              : ""}
          </p>
        </div>

        {extraDescription && (
          <div className="bill-info-group">
            <label>EXTRA DETAILS</label>
            <p>{extraDescription}</p>
          </div>
        )}
      </section>
    </div>
  );

  // Shared heading
  const renderHeading = (title) => (
    <div className="bill-heading-row">
      <div className="bill-heading">
        <span className="bill-request-id">
          REQUEST #{id?.slice(-6)?.toUpperCase()}
        </span>

        <h1>{title}</h1>
      </div>

      <div className="bill-steps">
        <div className="bill-step completed">
          <span className="step-circle">✓</span>
          <span>Service details</span>
        </div>

        <div className="bill-step active">
          <span className="step-circle">2</span>
          <span>Bill and payment</span>
        </div>

        <div className={`bill-step ${isPaid ? "completed" : ""}`}>
          <span className="step-circle">
            {isPaid ? "✓" : "3"}
          </span>
          <span>Receipt</span>
        </div>
      </div>
    </div>
  );

  // Header
  const renderHeader = () => (
    <header className="bill-navbar">
      <Link to="/" className="bill-logo">
        Nearlink
      </Link>

      <Link
        to="/customer-dashboard"
        className="bill-header-user"
      >
        {user?.name || "Customer"} · My requests
      </Link>
    </header>
  );

  // Loading
  if (loading) {
    return (
      <div className="bill-page">
        {renderHeader()}

        <div className="bill-loading">
          Loading bill...
        </div>
      </div>
    );
  }

  // Not found
  if (!request) {
    return (
      <div className="bill-page">
        {renderHeader()}

        <div className="bill-loading">
          <p>{error || "Request not found."}</p>

          <Link to="/customer-dashboard">
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  // =====================================================
  // CASH PAYMENT / CASH RECEIPT
  // =====================================================

  if (
    cashView ||
    cashPending ||
    (isPaid && request.paymentMethod === "cash")
  ) {
    return (
      <div className="bill-page">
        {renderHeader()}

        <main className="bill-main">
          {renderHeading(
            isPaid
              ? "Cash payment receipt"
              : "Pay cash to your provider"
          )}

          <div className="bill-layout">
            {renderLeftSide()}

            <section className="bill-details-card bill-cash-card">
              <div className="bill-cash-top">
                <div>
                  <span className="bill-eyebrow">
                    {isPaid
                      ? "CASH PAYMENT RECEIVED"
                      : "GIVE TO PROVIDER IN CASH"}
                  </span>

                  <h2 className="bill-big-amount">
                    {formatAmount(amount)}
                  </h2>
                </div>

                <span className="bill-cash-badge">
                  {isPaid
                    ? "Payment completed"
                    : cashPending
                    ? "Waiting for provider confirmation"
                    : "Cash payment selected"}
                </span>
              </div>

              {isPaid ? (
                <>
                  <div className="bill-paid-box">
                    ✓ Cash payment confirmed successfully
                  </div>

                  <div className="bill-next-heading">
                    PAYMENT RECEIPT
                  </div>

                  <div className="bill-next-steps">
                    <div className="bill-next-step">
                      <span className="bill-number">✓</span>

                      <p>
                        Payment method: Cash
                      </p>
                    </div>

                    <div className="bill-next-step">
                      <span className="bill-number">✓</span>

                      <p>
                        Amount paid: {formatAmount(amount)}
                      </p>
                    </div>

                    <div className="bill-next-step">
                      <span className="bill-number">✓</span>

                      <p>
                        Provider: {providerName}
                      </p>
                    </div>

                    <div className="bill-next-step">
                      <span className="bill-number">✓</span>

                      <p>
                        Payment status: Paid
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="bill-warning-box">
                    <strong>Not paid yet.</strong>{" "}
                    This job is marked Paid only after{" "}
                    {providerName} confirms they received
                    the cash.
                  </div>

                  <div className="bill-next-heading">
                    WHAT HAPPENS NEXT
                  </div>

                  <div className="bill-next-steps">
                    <div className="bill-next-step">
                      <span className="bill-number">1</span>

                      <p>
                        Pay the exact amount,{" "}
                        {formatAmount(amount)}, in cash
                        to your provider.
                      </p>
                    </div>

                    <div className="bill-next-step">
                      <span className="bill-number">2</span>

                      <p>
                        Your provider taps "I received
                        cash" in their app.
                      </p>
                    </div>

                    <div className="bill-next-step">
                      <span className="bill-number">3</span>

                      <p>
                        Your receipt appears on this page
                        automatically.
                      </p>
                    </div>
                  </div>
                </>
              )}

              {error && (
                <div className="bill-error">
                  {error}
                </div>
              )}

              <div className="bill-action-area">
                <Link
                  to="/customer-dashboard"
                  className="bill-back-link"
                >
                  Back to my requests
                </Link>

                <p className="bill-bottom-note">
                  {isPaid
                    ? "Payment status is verified and saved by Nearlink."
                    : "This page automatically checks for provider confirmation every 5 seconds."}
                </p>
              </div>
            </section>
          </div>
        </main>
      </div>
    );
  }

  // Razorpay checkout is opened directly when the customer presses Pay Online.
  // While checkout is opening, keep the bill page visible and show a short status.
  if (onlineProcessing) {
    return (
      <div className="bill-page">
        {renderHeader()}
        <main className="bill-main">
          {renderHeading("Opening secure payment")}
          <div className="bill-layout">
            {renderLeftSide()}
            <section className="bill-details-card bill-processing-card">
              <div className="bill-cash-top">
                <div>
                  <span className="bill-eyebrow">RAZORPAY SECURE CHECKOUT</span>
                  <h2 className="bill-big-amount">{formatAmount(amount)}</h2>
                </div>
                <span className="bill-online-badge">Processing</span>
              </div>
              <p>Complete your payment in the Razorpay window. Nearlink will mark the request paid only after server-side verification.</p>
              {error && <div className="bill-error">{error}</div>}
              <div className="bill-action-area">
                <button className="bill-alternative-button" onClick={backToBill}>Back to bill</button>
              </div>
            </section>
          </div>
        </main>
      </div>
    );
  }

  // =====================================================
  // MAIN BILL REVIEW DESIGN
  // =====================================================

  return (
    <div className="bill-page">
      {renderHeader()}

      <main className="bill-main">
        {renderHeading("Review and pay your bill")}

        <div className="bill-layout">
          {renderLeftSide()}

          <section className="bill-details-card">
            <h2>Detailed bill</h2>

            <div className="bill-row">
              <span>Base service charge</span>
              <span>
                {formatAmount(billing.basePrice)}
              </span>
            </div>

            <div className="bill-row">
              <span>Travel charge</span>
              <span>
                {formatAmount(billing.travelCharge)}
              </span>
            </div>

            <div className="bill-row">
              <span>Labour / service charge</span>
              <span>
                {formatAmount(billing.laborCharge)}
              </span>
            </div>

            <div className="bill-row">
              <span>Extra materials</span>
              <span>
                {formatAmount(billing.extraChargesTotal)}
              </span>
            </div>

            {extraDescription && (
              <p className="bill-extra-description">
                Extra materials: {extraDescription}
              </p>
            )}

            <div className="bill-subtotal-row">
              <span>Subtotal</span>
              <span>{formatAmount(amount)}</span>
            </div>

            <div className="bill-total-row">
              <span>Total payable</span>
              <span>{formatAmount(amount)}</span>
            </div>

            {!isPaid && billReady && (
              <div className="bill-payment-section">
                <label className="bill-pay-label">
                  PAY BY
                </label>

                <div className="bill-payment-options">
                  <label
                    className={`bill-payment-option ${
                      paymentMethod === "online"
                        ? "selected"
                        : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="online"
                      checked={paymentMethod === "online"}
                      onChange={() =>
                        setPaymentMethod("online")
                      }
                    />

                    <span>
                      Online (UPI / card / net banking)
                    </span>
                  </label>

                  <label
                    className={`bill-payment-option ${
                      paymentMethod === "cash"
                        ? "selected"
                        : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="cash"
                      checked={paymentMethod === "cash"}
                      onChange={() =>
                        setPaymentMethod("cash")
                      }
                    />

                    <span>Cash to provider</span>
                  </label>
                </div>

                <p className="bill-payment-note">
                  Online payment will be verified by the
                  payment gateway. Cash payment will be
                  marked Paid only after your provider
                  confirms receiving the cash.
                </p>
              </div>
            )}

            {error && (
              <div className="bill-error">
                {error}
              </div>
            )}

            <div className="bill-action-area">
              {isPaid ? (
                <div className="bill-paid-box">
                  ✓ Payment completed successfully
                </div>
              ) : billReady ? (
                <button
                  className="bill-pay-button"
                  onClick={handlePaymentAction}
                  disabled={amount <= 0 || cashSubmitting}
                >
                  {cashSubmitting
                    ? "Saving payment choice..."
                    : paymentMethod === "online"
                    ? `Pay online ${formatAmount(amount)}`
                    : `Continue with cash ${formatAmount(amount)}`}
                </button>
              ) : (
                <div className="bill-not-ready">
                  Bill is not ready yet. Please wait
                  for your provider.
                </div>
              )}

              <Link
                to="/customer-dashboard"
                className="bill-back-link"
              >
                Back to my requests
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}