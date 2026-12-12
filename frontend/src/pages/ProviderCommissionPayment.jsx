import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import "./ProviderPaymentPages.css";

const loadRazorpayCheckout = () =>
  new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);

    document.body.appendChild(script);
  });

export default function ProviderCommissionPayment() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Load service request details
  useEffect(() => {
    let active = true;

    const loadRequest = async () => {
      try {
        const response = await api.get(
          `/service-requests/${id}`
        );

        if (active) {
          setRequest(
            response.data.request || response.data
          );
        }
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message ||
              "Unable to load commission details."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadRequest();

    return () => {
      active = false;
    };
  }, [id]);

  const billing = request?.billing || {};

  const money = (value) =>
    Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  // Pay commission using Razorpay
  const handlePay = async () => {
    if (submitting) return;

    if (request?.platformCommissionStatus !== "pending") {
      setError("Commission payment is not pending.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      // 1. Create Razorpay order from backend
      const orderResponse = await api.post(
        `/payments/service-request/${id}/commission/order`,
        {}
      );

      const order = orderResponse.data;

      if (!order.orderId || !order.keyId) {
        throw new Error(
          "Razorpay order details are incomplete."
        );
      }

      // 2. Load Razorpay Checkout SDK
      const loaded = await loadRazorpayCheckout();

      if (!loaded) {
        throw new Error(
          "Razorpay Checkout could not load. Check your internet connection."
        );
      }

      // 3. Open Razorpay payment window
      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency || "INR",

        name: "Nearlink",
        description: "Platform commission payment",

        order_id: order.orderId,

        notes: {
          serviceRequestId: id,
          paymentPurpose: "provider_commission",
        },

        theme: {
          color: "#0c8178",
        },

        modal: {
          ondismiss: () => {
            setSubmitting(false);
          },
        },

        // 4. Razorpay returns payment details
        handler: async (paymentResult) => {
          try {
            setSubmitting(true);
            setError("");

            // 5. Verify payment on backend
            const verifyResponse = await api.post(
              `/payments/service-request/${id}/commission/verify`,
              paymentResult
            );

            if (verifyResponse.data?.request) {
              setRequest(verifyResponse.data.request);
            }

            // 6. Go to successful payment page
            navigate(
              `/provider/request/${id}/commission-success`,
              { replace: true }
            );
          } catch (verifyError) {
            setError(
              verifyError.response?.data?.message ||
                "Payment was received, but verification failed. Please refresh and check payment status."
            );

            // Refresh request status in case webhook
            // already confirmed the payment.
            try {
              const refreshed = await api.get(
                `/service-requests/${id}`
              );

              const updatedRequest =
                refreshed.data.request || refreshed.data;

              setRequest(updatedRequest);

              if (
                updatedRequest.platformCommissionStatus ===
                "verified"
              ) {
                navigate(
                  `/provider/request/${id}/commission-success`,
                  { replace: true }
                );
              }
            } catch {
              // Keep original verification error visible.
            }
          } finally {
            setSubmitting(false);
          }
        },
      });

      // Handle failed payment
      checkout.on("payment.failed", (failure) => {
        setError(
          failure.error?.description ||
            "Commission payment failed. Please try again."
        );

        setSubmitting(false);
      });

      checkout.open();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Could not start commission payment."
      );

      setSubmitting(false);
    }
  };

  // Loading
  if (loading) {
    return (
      <main className="provider-payment-page">
        <div className="commission-page-loading">
          Loading commission details…
        </div>
      </main>
    );
  }

  // Request not found
  if (!request) {
    return (
      <main className="provider-payment-page">
        <div className="payment-error">
          {error || "Request not found."}
        </div>

        <Link to="/provider-dashboard">
          Back to requests
        </Link>
      </main>
    );
  }

  // Payment already submitted or verified
  if (
    request.platformCommissionStatus !== "pending"
  ) {
    const status =
      request.platformCommissionStatus;

    return (
      <main className="provider-payment-page commission-page">
        <Link
          className="payment-back"
          to={`/provider/request/${id}/bill`}
        >
          ← Back to bill
        </Link>

        <section className="commission-state-card">
          <h1>Commission payment</h1>

          <p
            className={`commission-state ${
              status === "verified"
                ? "verified"
                : "submitted"
            }`}
          >
            {status === "verified"
              ? "Payment successfully verified"
              : status === "submitted"
              ? "Payment submitted · Awaiting verification"
              : "Commission payment is not currently due"}
          </p>

          {request.platformCommissionReference && (
            <p>
              Razorpay Payment ID:{" "}
              <strong>
                {request.platformCommissionReference}
              </strong>
            </p>
          )}

          <Link
            className="payment-outline-button"
            to={`/provider/request/${id}/bill`}
          >
            View bill
          </Link>

          <Link
            className="payment-solid-button"
            to="/provider-dashboard"
          >
            Back to requests
          </Link>
        </section>
      </main>
    );
  }

  // Commission is due
  return (
    <main className="provider-payment-page commission-page">
      <Link
        to={`/provider/request/${id}/bill`}
        className="payment-back"
      >
        ← Back to bill
      </Link>

      <h1 className="commission-main-title">
        Pay platform commission
      </h1>

      {error && (
        <div className="payment-error" role="alert">
          {error}
        </div>
      )}

      <div className="commission-layout">
        {/* Commission summary */}
        <section className="commission-summary-panel">
          <span className="commission-eyebrow">
            AMOUNT TO PAY NEARLINK
          </span>

          <div className="commission-big-amount">
            ₹{money(billing.commissionAmount)}
          </div>

          <p className="commission-calculation">
            {Number(
              billing.commissionRate ?? 0.1
            ) * 100}
            % of ₹{money(billing.totalAmount)} ·{" "}
            {request.category} ·{" "}
            {request.customer?.name || "Customer"}
          </p>

          <div className="commission-note">
            You received the full cash amount from the
            customer. Pay only the Nearlink commission
            using Razorpay.
          </div>

          <div className="commission-summary-line">
            <span>Customer bill total</span>

            <strong>
              ₹{money(billing.totalAmount)}
            </strong>
          </div>

          <div className="commission-summary-line">
            <span>Your earning after commission</span>

            <strong>
              ₹{money(billing.providerAmount)}
            </strong>
          </div>
        </section>

        {/* Razorpay payment */}
        <section className="commission-upi-panel">
          <span className="commission-eyebrow">
            SECURE RAZORPAY CHECKOUT
          </span>

          <div className="commission-upi-notice">
            Pay securely using Razorpay's available
            payment methods, including UPI, cards and
            other supported options.
          </div>

          <div className="commission-summary-line">
            <span>Request ID</span>

            <strong>
              {id.slice(-8).toUpperCase()}
            </strong>
          </div>

          <div className="commission-summary-line">
            <span>Payment status</span>

            <strong>Commission due</strong>
          </div>

          <button
            className="payment-solid-button commission-submit-button"
            type="button"
            onClick={handlePay}
            disabled={submitting}
            style={{ width: "100%" }}
          >
            {submitting
              ? "Processing payment…"
              : `Pay ₹${money(
                  billing.commissionAmount
                )} with Razorpay`}
          </button>

          <p className="commission-reference-help">
            After successful payment, Nearlink's
            backend verifies the Razorpay payment.
            Your commission status will update
            automatically. You do not need to enter
            a transaction reference manually.
          </p>
        </section>
      </div>
    </main>
  );
}



// import { useEffect, useState } from "react";
// import { Link, useNavigate, useParams } from "react-router-dom";
// import api from "../services/api";
// import "./ProviderPaymentPages.css";

// const UPI_ID = "8250707008@ibl";
// const PAYEE_NAME = "ANITA JANA";
// const QR_IMAGE =  "https://ik.imagekit.io/swzbgzjq4/phonepe-commission-qr.jpeg";

// export default function ProviderCommissionPayment() {
//   const { id } = useParams();
//   const navigate = useNavigate();

//   const [request, setRequest] = useState(null);
//   const [reference, setReference] = useState("");
//   const [loading, setLoading] = useState(true);
//   const [submitting, setSubmitting] = useState(false);
//   const [copied, setCopied] = useState("");
//   const [error, setError] = useState("");

//   useEffect(() => {
//     let active = true;

//     const load = async () => {
//       try {
//         const response = await api.get(
//           `/service-requests/${id}`
//         );

//         if (active) {
//           setRequest(
//             response.data.request || response.data
//           );
//         }
//       } catch (err) {
//         if (active) {
//           setError(
//             err.response?.data?.message ||
//               "Unable to load commission details."
//           );
//         }
//       } finally {
//         if (active) setLoading(false);
//       }
//     };

//     load();

//     return () => {
//       active = false;
//     };
//   }, [id]);

//   const billing = request?.billing || {};

//   const money = (value) =>
//     Number(value || 0).toLocaleString("en-IN", {
//       minimumFractionDigits: 2,
//       maximumFractionDigits: 2,
//     });

//   const commissionAmount = Number(
//     billing.commissionAmount || 0
//   );

//   const upiLink = `upi://pay?pa=${encodeURIComponent(
//     UPI_ID
//   )}&pn=${encodeURIComponent(
//     PAYEE_NAME
//   )}&am=${commissionAmount.toFixed(
//     2
//   )}&cu=INR&tn=${encodeURIComponent(
//     `Nearlink Commission ${id}`
//   )}`;

//   const handleCopy = async (value, type) => {
//     try {
//       await navigator.clipboard.writeText(value);
//       setCopied(type);

//       setTimeout(() => {
//         setCopied("");
//       }, 2000);
//     } catch {
//       setError("Unable to copy. Please copy manually.");
//     }
//   };

//   const handleSubmit = async (event) => {
//     event.preventDefault();

//     const cleanReference = reference.trim();

//     if (!cleanReference) {
//       setError(
//         "Enter the UPI transaction reference after paying."
//       );
//       return;
//     }

//     if (cleanReference.length < 6) {
//       setError(
//         "Please enter a valid transaction reference (at least 6 characters)."
//       );
//       return;
//     }

//     if (
//       request?.platformCommissionStatus !== "pending"
//     ) {
//       setError(
//         "Commission payment is not pending for this request."
//       );
//       return;
//     }

//     setSubmitting(true);
//     setError("");

//     try {
//       await api.patch(
//         `/service-requests/${id}/payment/commission-submit`,
//         {
//           reference: cleanReference,
//         }
//       );

//       navigate(
//         `/provider/request/${id}/commission-success`,
//         { replace: true }
//       );
//     } catch (err) {
//       setError(
//         err.response?.data?.message ||
//           "Unable to submit commission payment."
//       );
//     } finally {
//       setSubmitting(false);
//     }
//   };

//   if (loading) {
//     return (
//       <main className="provider-payment-page">
//         <div className="commission-page-loading">
//           Loading commission details…
//         </div>
//       </main>
//     );
//   }

//   if (!request) {
//     return (
//       <main className="provider-payment-page">
//         <div className="payment-error">
//           {error || "Request not found."}
//         </div>

//         <Link to="/provider-dashboard">
//           Back to requests
//         </Link>
//       </main>
//     );
//   }

//   if (
//     request.platformCommissionStatus !== "pending"
//   ) {
//     return (
//       <main className="provider-payment-page commission-page">
//         <Link
//           className="payment-back"
//           to={`/provider/request/${id}/bill`}
//         >
//           ← Back to bill
//         </Link>

//         <section className="commission-state-card">
//           <h1>Commission payment</h1>

//           <p
//             className={`commission-state ${
//               request.platformCommissionStatus ===
//               "verified"
//                 ? "verified"
//                 : "submitted"
//             }`}
//           >
//             {request.platformCommissionStatus ===
//             "verified"
//               ? "Verified by admin"
//               : request.platformCommissionStatus ===
//                 "submitted"
//               ? "Submitted · Awaiting admin verification"
//               : "Commission payment is not currently due"}
//           </p>

//           {request.platformCommissionReference && (
//             <p>
//               Reference:{" "}
//               <strong>
//                 {request.platformCommissionReference}
//               </strong>
//             </p>
//           )}

//           <Link
//             className="payment-outline-button"
//             to={`/provider/request/${id}/bill`}
//           >
//             View bill
//           </Link>

//           <Link
//             className="payment-solid-button"
//             to="/provider-dashboard"
//           >
//             Back to requests
//           </Link>
//         </section>
//       </main>
//     );
//   }

//   return (
//     <main className="provider-payment-page commission-page">
//       <Link
//         to={`/provider/request/${id}/bill`}
//         className="payment-back"
//       >
//         ← Back to bill
//       </Link>

//       <h1 className="commission-main-title">
//         Pay platform commission
//       </h1>

//       {error && (
//         <div className="payment-error" role="alert">
//           {error}
//         </div>
//       )}

//       <div className="commission-layout">
//         {/* Commission summary */}
//         <section className="commission-summary-panel">
//           <span className="commission-eyebrow">
//             AMOUNT TO PAY
//           </span>

//           <div className="commission-big-amount">
//             ₹{money(commissionAmount)}
//           </div>

//           <p className="commission-calculation">
//             {Number(
//               billing.commissionRate ?? 0.1
//             ) * 100}
//             % of ₹{money(billing.totalAmount)} ·{" "}
//             {request.category} ·{" "}
//             {request.customer?.name || "Customer"}
//           </p>

//           <div className="commission-note">
//             You received the full cash amount from the
//             customer. Pay the platform commission
//             separately using the UPI details below.
//           </div>

//           <div className="commission-summary-line">
//             <span>Customer bill total</span>
//             <strong>
//               ₹{money(billing.totalAmount)}
//             </strong>
//           </div>

//           <div className="commission-summary-line">
//             <span>Your earning after commission</span>
//             <strong>
//               ₹{money(billing.providerAmount)}
//             </strong>
//           </div>
//         </section>

//         {/* UPI payment */}
//         <form
//           className="commission-upi-panel"
//           onSubmit={handleSubmit}
//         >
//           <span className="commission-eyebrow">
//             PAY WITH UPI
//           </span>

//           {/* PhonePe QR */}
//           <div className="commission-upi-top">
//             <div className="commission-qr-placeholder">
//               <img
//                 src={QR_IMAGE}
//                 alt="PhonePe payment QR code"
//                 style={{
//                   display: "block",
//                   width: "100%",
//                   maxWidth: "300px",
//                   height: "auto",
//                   objectFit: "contain",
//                   margin: "0 auto",
//                   background: "#fff",
//                   borderRadius: "10px",
//                 }}
//                 onError={(e) => {
//                   e.currentTarget.style.display =
//                     "none";
//                 }}
//               />
//             </div>

//             <div className="commission-upi-details">
//               <span>UPI payment recipient</span>

//               <strong>{PAYEE_NAME}</strong>

//               <span>UPI ID</span>

//               <strong>{UPI_ID}</strong>

//               <button
//                 className="payment-outline-button"
//                 type="button"
//                 onClick={() =>
//                   handleCopy(UPI_ID, "upi")
//                 }
//               >
//                 {copied === "upi"
//                   ? "UPI ID Copied!"
//                   : "Copy UPI ID"}
//               </button>

//               <a
//                 className="payment-solid-button"
//                 href={upiLink}
//                 style={{
//                   textDecoration: "none",
//                   textAlign: "center",
//                 }}
//               >
//                 Pay ₹{money(commissionAmount)} via UPI
//               </a>
//             </div>
//           </div>

//           {/* Payment instructions */}
//           <div className="commission-upi-notice">
//             <strong>How to pay:</strong>

//             <ol>
//               <li>
//                 Scan the QR code using PhonePe or
//                 another UPI app.
//               </li>

//               <li>
//                 Or tap the Pay via UPI button on your
//                 mobile device.
//               </li>

//               <li>
//                 Pay the exact commission amount shown
//                 above.
//               </li>

//               <li>
//                 After payment, enter your UPI
//                 transaction reference below.
//               </li>

//               <li>
//                 Admin will verify the payment.
//               </li>
//             </ol>
//           </div>

//           {/* Transaction reference */}
//           <label
//             className="commission-reference-label"
//             htmlFor="commission-reference"
//           >
//             UPI transaction ID / reference
//           </label>

//           <input
//             id="commission-reference"
//             className="commission-reference-input"
//             value={reference}
//             onChange={(e) =>
//               setReference(e.target.value)
//             }
//             placeholder="Enter transaction reference"
//             autoComplete="off"
//           />

//           <p className="commission-reference-help">
//             Submit the transaction reference only
//             after completing the UPI payment. Admin
//             verification is required.
//           </p>

//           <button
//             className="payment-solid-button commission-submit-button"
//             type="submit"
//             disabled={
//               submitting || !reference.trim()
//             }
//           >
//             {submitting
//               ? "Submitting…"
//               : `I have paid ₹${money(
//                   commissionAmount
//                 )}`}
//           </button>
//         </form>
//       </div>
//     </main>
//   );
// }
