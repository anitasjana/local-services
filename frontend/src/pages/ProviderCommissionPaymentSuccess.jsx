import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";
import "./ProviderPaymentPages.css";

export default function ProviderCommissionPaymentSuccess() {
  const { id } = useParams();
  const [request, setRequest] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.get(`/service-requests/${id}`)
      .then((response) => { if (active) setRequest(response.data.request || response.data); })
      .catch((err) => { if (active) setError(err.response?.data?.message || "Could not load payment confirmation."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const billing = request?.billing || {};
  const money = (value) => Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const submittedAt = request?.platformCommissionSubmittedAt ? new Date(request.platformCommissionSubmittedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Not available";
  const status = request?.platformCommissionStatus;

  if (loading) return <main className="provider-payment-page"><div className="commission-page-loading">Loading confirmation…</div></main>;
  if (!request) return <main className="provider-payment-page"><div className="payment-error">{error || "Request not found."}</div><Link to="/provider-dashboard">Back to requests</Link></main>;

  return (
    <main className="provider-payment-page commission-success-page">
      <section className="commission-success-card">
        <div className="commission-success-check" aria-hidden="true">✓</div>
        <h1>{status === "verified" ? "Commission payment verified" : "Commission payment submitted"}</h1>
        <div className="commission-success-amount">₹{money(billing.commissionAmount)}</div>
        <div className="commission-receipt-row"><span>UPI transaction ID</span><strong>{request.platformCommissionReference || "Not recorded"}</strong></div>
        <div className="commission-receipt-row"><span>Submitted on</span><strong>{submittedAt}</strong></div>
        <div className="commission-receipt-row"><span>Job</span><strong>{request.category} · {request.customer?.name || "Customer"}</strong></div>
        <div className="commission-receipt-row"><span>Status</span><strong>{status === "verified" ? "Verified by admin" : status === "submitted" ? "Sent to admin for verification" : status || "Unknown"}</strong></div>
        <div className="commission-success-next"><strong>Next:</strong> Admin checks the payment reference. This request becomes <strong>Verified</strong> after admin confirms it.</div>
        <div className="commission-success-actions">
          <Link className="payment-outline-button" to={`/provider/request/${id}/bill`}>View bill</Link>
          <Link className="payment-solid-button" to="/provider-dashboard">Back to requests</Link>
        </div>
      </section>
    </main>
  );
}
