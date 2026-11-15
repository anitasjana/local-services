
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";
import "./ServiceRequestFlow.css";

function MatchingStatus() {
  const { id } = useParams();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const isFetching = useRef(false);

  // Fetch the latest request from backend
  const fetchRequest = useCallback(async () => {
    if (isFetching.current) return;

    isFetching.current = true;

    try {
      const response = await api.get("/service-requests/my");

      const requests = response.data.requests || [];

      const currentRequest = requests.find(
        (item) => String(item._id) === String(id)
      );

      if (!currentRequest) {
        setError("Service request not found.");
        setRequest(null);
        return;
      }

      setRequest(currentRequest);
      setError("");
    } catch (err) {
      console.error("Matching status fetch error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load your request status."
      );
    } finally {
      isFetching.current = false;
      setLoading(false);
    }
  }, [id]);

  // Fetch immediately and refresh every 5 seconds
  useEffect(() => {
    fetchRequest();

    const interval = setInterval(() => {
      fetchRequest();
    }, 5000);

    return () => clearInterval(interval);
  }, [fetchRequest]);

  const status = request?.status;

  const provider = request?.assignedProvider;
  const providerName = provider?.user?.name;

  const providerHasAccepted = status === "accepted";
  const isAssigned = status === "assigned";
  const isReviewing = status === "reviewing";
  const isCancelled = status === "cancelled";

  const getStatusDetails = () => {
    switch (status) {
      case "accepted":
        return {
          eyebrow: "PROVIDER ACCEPTED",
          title: "Your provider has accepted!",
          description:
            "Your service request has been accepted. Your provider will contact you regarding the service.",
          progress: 100,
          first: "Request received",
          second: "Provider assigned",
          third: "Provider accepted",
        };

      case "assigned":
        return {
          eyebrow: "PROVIDER ASSIGNED",
          title: "Waiting for provider response",
          description:
            "A provider has been selected for your request. Please wait while they review and respond.",
          progress: 65,
          first: "Request received",
          second: "Provider assigned",
          third: "Waiting for acceptance",
        };

      case "reviewing":
        return {
          eyebrow: "UNDER ADMIN REVIEW",
          title: "Your request is being reviewed",
          description:
            "The previous provider could not accept the request. Nearlink is reviewing it for reassignment.",
          progress: 40,
          first: "Request received",
          second: "Admin reviewing",
          third: "Finding another provider",
        };

      case "cancelled":
        return {
          eyebrow: "REQUEST CANCELLED",
          title: "Your request has been cancelled",
          description:
            "This service request is no longer active.",
          progress: 0,
          first: "Request received",
          second: "Cancelled",
          third: "Request closed",
        };

      case "pending":
      default:
        return {
          eyebrow: "REQUEST SUBMITTED",
          title: "Finding the right provider for you",
          description:
            "Your request has been submitted. Nearlink is reviewing your service requirements.",
          progress: 30,
          first: "Request received",
          second: "Finding providers",
          third: "Provider accepts",
        };
    }
  };

  const statusDetails = getStatusDetails();

  const formatDate = (date) => {
    if (!date) return "As requested";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "As requested";
    }

    return parsedDate.toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (loading) {
    return (
      <div className="nl-flow-page">
        <header className="nl-flow-nav">
          <Link to="/" className="nl-flow-logo">
            <span className="nl-logo-mark">N</span>
            Nearlink
          </Link>

          <Link to="/customer-dashboard" className="nl-back-link">
            My dashboard
          </Link>
        </header>

        <main className="nl-status-container">
          <div className="nl-status-card">
            <h2>Loading your request status...</h2>
            <p>Please wait while we fetch the latest update.</p>
          </div>
        </main>
      </div>
    );
  }

  if (error && !request) {
    return (
      <div className="nl-flow-page">
        <header className="nl-flow-nav">
          <Link to="/" className="nl-flow-logo">
            <span className="nl-logo-mark">N</span>
            Nearlink
          </Link>

          <Link to="/customer-dashboard" className="nl-back-link">
            My dashboard
          </Link>
        </header>

        <main className="nl-status-container">
          <div className="nl-status-card">
            <h2>Unable to load request</h2>
            <p>{error}</p>

            <button
              type="button"
              className="nl-secondary-btn"
              onClick={fetchRequest}
            >
              Try again
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="nl-flow-page">
      <header className="nl-flow-nav">
        <Link to="/" className="nl-flow-logo">
          <span className="nl-logo-mark">N</span>
          Nearlink
        </Link>

        <Link to="/customer-dashboard" className="nl-back-link">
          My dashboard
        </Link>
      </header>

      <main className="nl-status-container">
        <div className="nl-status-card">
          <div
            className={`nl-search-animation ${
              providerHasAccepted ? "provider-accepted" : ""
            }`}
          >
            <div className="nl-search-ring">
              <span>{providerHasAccepted ? "✓" : "⌕"}</span>
            </div>

            {!providerHasAccepted && (
              <>
                <i className="nl-search-dot dot-one" />
                <i className="nl-search-dot dot-two" />
                <i className="nl-search-dot dot-three" />
              </>
            )}
          </div>

          <span className="nl-eyebrow">
            {statusDetails.eyebrow}
          </span>

          <h1>{statusDetails.title}</h1>

          <p>{statusDetails.description}</p>

          {provider && (
            <div className="nl-info-message">
              <span>✓</span>
              <div>
                <strong>
                  {providerHasAccepted
                    ? "Provider accepted your request"
                    : "Provider assigned"}
                </strong>

                <p>
                  {providerName
                    ? `${providerName} is assigned to your service request.`
                    : "A provider has been assigned to your request."}
                </p>
              </div>
            </div>
          )}

          <div className="nl-status-progress">
            <div className="nl-progress-line">
              <span
                style={{
                  width: `${statusDetails.progress}%`,
                }}
              />
            </div>

            <div className="nl-progress-labels">
              <span className="active">
                {statusDetails.first}
              </span>

              <span
                className={
                  ["assigned", "accepted", "reviewing"].includes(status)
                    ? "active"
                    : ""
                }
              >
                {statusDetails.second}
              </span>

              <span className={providerHasAccepted ? "active" : ""}>
                {statusDetails.third}
              </span>
            </div>
          </div>

          <div className="nl-request-summary">
            <div>
              <span>Request ID</span>
              <strong>{id}</strong>
            </div>

            <div>
              <span>Service</span>
              <strong>
                {request?.category || "Selected service"}
              </strong>
            </div>

            <div>
              <span>Preferred date</span>
              <strong>
                {formatDate(request?.scheduledDate)}
              </strong>
            </div>

            {providerName && (
              <div>
                <span>Assigned provider</span>
                <strong>{providerName}</strong>
              </div>
            )}

            {provider?.service?.name && (
              <div>
                <span>Provider service</span>
                <strong>{provider.service.name}</strong>
              </div>
            )}
          </div>

          {!providerHasAccepted && !isCancelled && (
            <div className="nl-info-message">
              <span>ⓘ</span>
              Your request status is automatically refreshed every
              5 seconds.
            </div>
          )}

          {providerHasAccepted && (
            <div className="nl-cancellation-card">
              <span className="nl-cancellation-label">
                REQUEST ACCEPTED
              </span>

              <h2>Your service is confirmed</h2>

              <p>
                Your provider has accepted the job. Please wait for
                further communication.
              </p>
            </div>
          )}

          {isCancelled && (
            <div className="nl-cancellation-card">
              <span className="nl-cancellation-label">
                REQUEST CLOSED
              </span>

              <h2>Request cancelled</h2>

              <p>
                You can submit a new service request whenever you
                need assistance.
              </p>
            </div>
          )}

          <Link
            to="/customer-dashboard"
            className="nl-secondary-btn"
          >
            Go to customer dashboard
          </Link>

          <p className="nl-preview-note">
            Request status is synced with the Nearlink server.
          </p>
        </div>
      </main>
    </div>
  );
}

export default MatchingStatus;
