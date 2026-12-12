import "./ProviderBillCard.css";

export default function ProviderBillCard({ request = {} }) {
  const billing = request.billing || {};

  const money = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const customerName = request.customer?.name || "Customer";

  const date = request.scheduledDate
    ? new Date(request.scheduledDate).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "[Date, time]";

  const billReady =
    billing.billStatus &&
    billing.billStatus !== "not_calculated";

  return (
    <section className="provider-bill-page">
      <header className="provider-bill-header">
        <span>NEARLINK · PROVIDER · ASSIGNED REQUESTS</span>

        <h2>
          {request.category || "Service"} · {customerName}
        </h2>

        <p>
          {date} · {request.address || "[Address]"} · Payment:{" "}
          {request.paymentMethod || "Online"}
        </p>
      </header>

      <div className="provider-progress-card">
        <div>
          <label>PROGRESS</label>

          <p className="provider-progress-text">
            {request.status === "completed"
              ? "Work done · Bill sent · Waiting for customer to confirm and pay"
              : "Service in progress"}
          </p>

          <p className="provider-timeline">
            Journey [time] · Arrived [time] · Started [time] · Finished [time]
          </p>
        </div>

        <button
          className="provider-chat-btn"
          onClick={() => {
            window.location.href = `/chat?serviceRequest=${request._id}`;
          }}
        >
          Chat
        </button>
      </div>

      {billReady && (
        <div className="provider-bill-grid">
          <div className="provider-bill-card">
            <label>BILL TO CUSTOMER</label>

            <div className="provider-bill-row">
              <span>Base price</span>
              <span>{money(billing.basePrice)}</span>
            </div>

            <div className="provider-bill-row">
              <span>Travel charge</span>
              <span>{money(billing.travelCharge)}</span>
            </div>

            <div className="provider-bill-row">
              <span>Service charge</span>
              <span>{money(billing.laborCharge)}</span>
            </div>

            <div className="provider-bill-row">
              <span>Extra charges</span>
              <span>{money(billing.extraChargesTotal)}</span>
            </div>

            <div className="provider-total-row">
              <span>Total</span>
              <strong>{money(billing.totalAmount)}</strong>
            </div>
          </div>

          <div className="provider-earning-card">
            <label>YOUR EARNING</label>

            <div className="provider-bill-row">
              <span>Job total</span>
              <span>{money(billing.totalAmount)}</span>
            </div>

            <div className="provider-bill-row">
              <span>
                Platform commission ({billing.commissionRate ?? 10}%)
              </span>
              <span>− {money(billing.commissionAmount)}</span>
            </div>

            <div className="provider-total-row">
              <span>You receive</span>
              <strong>{money(billing.providerAmount)}</strong>
            </div>

            <p>
              Added to your wallet after the customer confirms.
            </p>
          </div>
        </div>
      )}

      <div className="provider-bill-notice">
        You cannot mark this job Completed yourself. It completes when the
        customer confirms the bill and pays.
      </div>
    </section>
  );
}
