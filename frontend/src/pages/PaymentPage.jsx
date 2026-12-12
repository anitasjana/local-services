
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useState } from "react";
import "./PaymentPage.css";

export default function PaymentPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const request = location.state?.request || {};
  const billing = request.billing || {};

  const [paymentMethod, setPaymentMethod] = useState("online");
  const [processing, setProcessing] = useState(false);

  const amount = Number(billing.totalAmount || 315);

  const money = (value) =>
    `₹${Number(value).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const handlePay = async () => {
    if (processing) return;

    setProcessing(true);

    // Payment API will be connected in the next batch.
    window.alert("Payment processing API will be connected next.");

    setProcessing(false);
  };

  return (
    <div className="payment-page">
      <div className="payment-container">
        <header className="payment-header">
          <span>NEARLINK · CUSTOMER</span>

          <h1>{paymentMethod === "cash" ? "Pay cash" : "Payment"}</h1>

          <p>
            {paymentMethod === "cash"
              ? "Waiting for provider confirmation"
              : "Bill confirmed. Choose how to pay."}
          </p>
        </header>

        {paymentMethod === "online" ? (
          <>
            <section className="payment-amount-card">
              <label>AMOUNT TO PAY</label>
              <h2>{money(amount)}</h2>
            </section>

            <div className="payment-method-section">
              <label className="payment-method-title">Payment method</label>

              <button
                className={`payment-option ${
                  paymentMethod === "online" ? "selected" : ""
                }`}
                onClick={() => setPaymentMethod("online")}
              >
                <span className="payment-radio">
                  {paymentMethod === "online" && "●"}
                </span>
                Online (UPI / card / net banking)
              </button>

              <button
                className="payment-option"
                onClick={() => setPaymentMethod("cash")}
              >
                <span className="payment-radio"></span>
                Cash to provider
              </button>
            </div>

            <div className="payment-info-note">
              After you tap Pay now, the button locks while we check the
              result. Do not press back or refresh, so you are never
              charged twice.
            </div>

            <div className="payment-bottom-actions">
              <button
                className="payment-primary-btn"
                disabled={processing}
                onClick={handlePay}
              >
                {processing ? "Processing..." : `Pay now ${money(amount)}`}
              </button>
            </div>
          </>
        ) : (
          <>
            <section className="cash-payment-card">
              <label>GIVE TO PROVIDER</label>

              <h2>{money(amount)}</h2>

              <p>
                Pay {request.provider?.name || "[PROVIDER NAME]"} in cash.
              </p>
            </section>

            <div className="cash-payment-warning">
              <strong>Not paid yet.</strong> The job is marked Paid only
              after your provider confirms they received the cash.
            </div>

            <div className="cash-support-card">
              Paid by mistake or amount is wrong? Contact support before
              the provider confirms.
            </div>

            <div className="payment-bottom-actions">
              <button
                className="payment-outline-btn"
                onClick={() => navigate("/chat")}
              >
                Contact support
              </button>
            </div>

            <button
              className="payment-back-link"
              onClick={() => setPaymentMethod("online")}
            >
              ← Back to payment options
            </button>
          </>
        )}
      </div>
    </div>
  );
}
