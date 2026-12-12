
import { useLocation, useParams } from "react-router-dom";
import "./PaymentReceipt.css";

export default function PaymentReceipt() {
  const { id } = useParams();
  const location = useLocation();

  const payment = location.state?.payment || {};
  const request = location.state?.request || {};
  const billing = request.billing || {};

  const amount = Number(payment.amount || billing.totalAmount || 315);

  const money = (value) =>
    `₹${Number(value).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const paymentDate = payment.paidAt
    ? new Date(payment.paidAt).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "[Date], [Time]";

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    // Receipt download functionality will be added later.
    window.print();
  };

  return (
    <div className="receipt-page">
      <div className="receipt-container">
        <header className="receipt-header">
          <span>NEARLINK · CUSTOMER</span>
          <h1>Payment receipt</h1>
          <p>Thank you. Your job is complete.</p>
        </header>

        <section className="receipt-card">
          <div className="receipt-amount-row">
            <h2>{money(amount)}</h2>
            <span className="receipt-paid-badge">Paid</span>
          </div>

          <div className="receipt-item">
            <label>TRANSACTION ID</label>
            <p>{payment.transactionId || "[TXN ID]"}</p>
          </div>

          <div className="receipt-item">
            <label>PAYMENT METHOD</label>
            <p>
              {payment.paymentMethod === "cash"
                ? "Cash"
                : payment.paymentMethod || "Online · [UPI / card]"}
            </p>
          </div>

          <div className="receipt-item">
            <label>PAYMENT DATE</label>
            <p>{paymentDate}</p>
          </div>

          <div className="receipt-item">
            <label>SERVICE</label>
            <p>
              {request.category || "Plumber"} ·{" "}
              {request.provider?.name || "[PROVIDER NAME]"}
            </p>
          </div>

          <div className="receipt-item">
            <label>REQUEST ID</label>
            <p>{id || request._id || "[Request ID]"}</p>
          </div>
        </section>

        <p className="receipt-note">
          This bill is paid. The Pay button no longer appears.
        </p>

        <div className="receipt-actions">
          <button
            className="receipt-primary-btn"
            onClick={handleDownload}
          >
            Download receipt
          </button>

          <button
            className="receipt-outline-btn"
            onClick={handlePrint}
          >
            Print receipt
          </button>
        </div>
      </div>
    </div>
  );
}
