import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import "./ServiceRequestFlow.css";

function ProviderJobRequest() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const fetchRequest = async () => {
      try {
        const response = await api.get(`/service-requests/${id}`);
        setRequest(response.data.request);
      } catch (err) {
        setError(
          err.response?.data?.message || "Unable to load this job request."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchRequest();
  }, [id]);

  const handleResponse = async (responseType) => {
    try {
      setProcessing(true);
      setError("");
      setSuccess("");

      const response = await api.patch(
        `/service-requests/${id}/respond`,
        { response: responseType }
      );

      // DEBUG: Full API response after Accept/Reject
      console.log("ACCEPT RESPONSE:", response.data);

      if (responseType === "accepted") {
        setRequest((previous) => ({
          ...previous,
          status: "accepted",
        }));

        setSuccess("Request accepted successfully!");
      } else {
        // Rejection goes back to admin for reassignment.
        navigate("/provider-dashboard", {
          state: { message: "Request rejected and returned to admin." },
        });
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to submit your response."
      );
    } finally {
      setProcessing(false);
    }
  };

  const formatDate = (date) => {
    if (!date) return "Not specified";

    return new Date(date).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  if (loading) {
    return (
      <div className="nl-flow-page">
        <p>Loading job request...</p>
      </div>
    );
  }

  if (error && !request) {
    return (
      <div className="nl-flow-page">
        <p className="dashboard-error">{error}</p>
        <Link to="/provider-dashboard">Back to dashboard</Link>
      </div>
    );
  }

  if (!request) return null;

  const alreadyResponded = request.status !== "assigned";

  return (
    <div className="nl-flow-page">
      <header className="nl-flow-nav">
        <Link to="/" className="nl-flow-logo">
          <span className="nl-logo-mark">N</span>
          Nearlink
        </Link>

        <Link to="/provider-dashboard" className="nl-back-link">
          ← Provider dashboard
        </Link>
      </header>

      <main className="nl-provider-request">
        <div className="nl-provider-heading">
          <span className="nl-eyebrow">NEW JOB REQUEST</span>
          <h1>You have a service request</h1>
          <p>Review the details before responding.</p>
        </div>

        <div className="nl-job-card">
          <div className="nl-job-top">
            <div>
              <span className="nl-job-category">SERVICE REQUEST</span>
              <h2>{request.category}</h2>
            </div>

            <span className="nl-new-badge">
              {request.status === "accepted"
                ? "Accepted"
                : request.status === "assigned"
                ? "New request"
                : request.status}
            </span>
          </div>

          <div className="nl-job-info-grid">
            <div>
              <span>Customer</span>
              <strong>{request.customer?.name || "Customer"}</strong>
            </div>

            <div>
              <span>Preferred date & time</span>
              <strong>{formatDate(request.scheduledDate)}</strong>
            </div>

            <div>
              <span>Contact</span>
              <strong>{request.phone}</strong>
            </div>

            <div>
              <span>Request ID</span>
              <strong>{request._id.slice(-8).toUpperCase()}</strong>
            </div>
          </div>

          <div className="nl-job-section">
            <h3>Problem description</h3>
            <p>{request.description}</p>
          </div>

          <div className="nl-job-section">
            <h3>Service location</h3>
            <p>{request.address}</p>
          </div>

          <div className="nl-job-price">
            <div>
              <span>Payment method</span>
              <small>Final service price can be discussed with customer.</small>
            </div>

            <strong>
              {request.paymentMethod === "cash" ? "Cash" : "Online"}
            </strong>
          </div>

          {error && <p className="dashboard-error">{error}</p>}
          {success && <p className="dashboard-success">{success}</p>}

          {request.status === "accepted" ? (
            <p className="nl-preview-note">
              You accepted this request. The customer and admin can now see
              the accepted status.
            </p>
          ) : alreadyResponded ? (
            <p className="nl-preview-note">
              This request is no longer waiting for your response.
            </p>
          ) : (
            <div className="nl-job-actions">
              <button
                className="nl-primary-btn"
                disabled={processing}
                onClick={() => handleResponse("accepted")}
              >
                {processing ? "Please wait..." : "Accept request"}
              </button>

              <button
                className="nl-reject-btn"
                disabled={processing}
                onClick={() => handleResponse("rejected")}
              >
                Reject request
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default ProviderJobRequest;