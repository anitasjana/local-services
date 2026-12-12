
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import "./ProviderPaymentPages.css";

export default function ProviderBillDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    const fetchRequest = async () => {
      try {
        const response = await api.get(`/service-requests/${id}`);
        setRequest(response.data.request || response.data);
      } catch (err) {
        setError(
          err.response?.data?.message || "Unable to load bill."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchRequest();
  }, [id]);

  const billing = request?.billing || {};

  const money = (amount) =>
    Number(amount || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const handleCashConfirmation = async () => {
    if (
      !window.confirm(
        "Have you physically received the full cash payment?"
      )
    ) {
      return;
    }

    setUpdating(true);
    setError("");

    try {
      const response = await api.patch(
        `/service-requests/${id}/payment/cash-confirm`,
        {}
      );

      setRequest(response.data.request || response.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to confirm cash payment."
      );
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return <div className="provider-payment-page">Loading bill...</div>;
  }

  if (!request) {
    return (
      <div className="provider-payment-page">
        <p>{error || "Request not found."}</p>
        <Link to="/provider-dashboard">Back to dashboard</Link>
      </div>
    );
  }

  const cashAwaitingConfirmation =
    billing.billStatus === "pending_cash_confirmation" &&
    request.paymentMethod === "cash";

  const cashAlreadyReceived =
    billing.billStatus === "paid" &&
    request.paymentMethod === "cash";

  return (
    <main className="provider-payment-page">
      <Link to="/provider-dashboard" className="payment-back">
        ← Back to Provider Dashboard
      </Link>

      <div className="payment-page-heading">
        <span>NEARLINK · PROVIDER · BILL DETAILS</span>
        <h1>{request.category}</h1>
        <p>
          {request.customer?.name || "Customer"} ·{" "}
          {request.address || "Address"}
        </p>
      </div>

      {error && <div className="payment-error">{error}</div>}

      <section className="bill-card">
        <h3>Bill to Customer</h3>

        <div className="bill-line">
          <span>Base price</span>
          <span>₹{money(billing.basePrice)}</span>
        </div>

        <div className="bill-line">
          <span>Travel charge</span>
          <span>₹{money(billing.travelCharge)}</span>
        </div>

        <div className="bill-line">
          <span>Service charge</span>
          <span>₹{money(billing.laborCharge)}</span>
        </div>

        <div className="bill-line">
          <span>Extra charges</span>
          <span>₹{money(billing.extraChargesTotal)}</span>
        </div>

        {Array.isArray(billing.extraCharges) &&
          billing.extraCharges.map((charge, index) => (
            <div className="bill-extra" key={index}>
              {charge.description}: ₹{money(charge.amount)}
            </div>
          ))}

        <div className="bill-total">
          <span>Total</span>
          <strong>₹{money(billing.totalAmount)}</strong>
        </div>
      </section>

      <section className="earning-card">
        <h3>Your Earning</h3>

        <div className="bill-line">
          <span>Job total</span>
          <span>₹{money(billing.totalAmount)}</span>
        </div>

        <div className="bill-line">
          <span>
            Platform commission (
            {Number(billing.commissionRate ?? 0.1) * 100}%)
          </span>
          <span>− ₹{money(billing.commissionAmount)}</span>
        </div>

        <div className="earning-total">
          <span>You receive</span>
          <strong>₹{money(billing.providerAmount)}</strong>
        </div>

        <p>
          {request.paymentMethod === "cash"
            ? "Customer pays you directly in cash."
            : "Your earning is calculated after the customer payment."}
        </p>
      </section>

      <section className="bill-action-card">
        <h3>Payment Status</h3>

        <p>
          Payment method:{" "}
          <strong>
            {request.paymentMethod?.toUpperCase() || "Not selected"}
          </strong>
        </p>

        <p>
          Status:{" "}
          <strong>
            {billing.billStatus?.replaceAll("_", " ") || "Unknown"}
          </strong>
        </p>

        {cashAwaitingConfirmation && (
          <>
            <p className="payment-warning">
              Confirm only after you physically receive the full payment
              from the customer.
            </p>

            <button
              className="payment-primary"
              disabled={updating}
              onClick={handleCashConfirmation}
            >
              {updating ? "Confirming..." : "Confirm Cash Received"}
            </button>
          </>
        )}

        {cashAlreadyReceived && (
          <>
            <p className="payment-success">
              Customer cash payment confirmed.
            </p>

            {request.platformCommissionStatus === "pending" && (
              <button
                className="payment-primary"
                onClick={() =>
                  navigate(
                    `/provider/request/${id}/commission-payment`
                  )
                }
              >
                Pay Platform Commission
              </button>
            )}

            {request.platformCommissionStatus === "submitted" && (
              <p className="payment-warning">
                Commission submitted. Waiting for admin verification.
              </p>
            )}

            {request.platformCommissionStatus === "verified" && (
              <p className="payment-success">
                Platform commission verified.
              </p>
            )}
          </>
        )}

        {billing.billStatus === "pending_customer_confirmation" && (
          <p className="payment-warning">
            Waiting for the customer to confirm and pay this bill.
          </p>
        )}
      </section>
    </main>
  );
}
