
import { useLocation, useNavigate, useParams } from "react-router-dom";
import "./ServiceRequestDetails.css";

export default function ServiceRequestDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  // Temporary design data; backend connection will be added later.
  const request = location.state?.request || {};

  const provider = request.provider || {};

  return (
    <div className="sr-details-page">
      <div className="sr-details-container">
        <header className="sr-details-header">
          <span className="sr-eyebrow">NEARLINK · CUSTOMER</span>
          <h1>Service details</h1>
          <p>Request #{id || request._id || "[ID]"}</p>
        </header>

        <section className="sr-provider-card">
          <div className="sr-provider-photo">
            {provider.profileImage ? (
              <img src={provider.profileImage} alt="Provider" />
            ) : (
              <span>PHOTO</span>
            )}
          </div>

          <div className="sr-provider-info">
            <h2>{provider.name || "PROVIDER NAME"}</h2>
            <p>
              {request.category || "Plumber"} ·{" "}
              {provider.rating || "Rating"}
            </p>
          </div>
        </section>

        <section className="sr-info-card">
          <div className="sr-info-item">
            <label>SERVICE CATEGORY</label>
            <p>{request.category || "Plumber"}</p>
          </div>

          <div className="sr-info-item">
            <label>CUSTOMER ADDRESS</label>
            <p>{request.address || "[House no., street, area]"}</p>
          </div>

          <div className="sr-info-item">
            <label>SERVICE DATE AND TIME</label>
            <p>
              {request.scheduledDate
                ? new Date(request.scheduledDate).toLocaleDateString("en-IN")
                : "[Date]"}
              {request.scheduledTime
                ? `, ${request.scheduledTime}`
                : ", [Time]"}
            </p>
          </div>

          <div className="sr-info-item">
            <label>SERVICE DESCRIPTION</label>
            <p>
              {request.description || "[Problem details entered by you]"}
            </p>
          </div>

          <div className="sr-info-item">
            <label>STATUS</label>
            <span className="sr-status-badge">
              Work done · Bill ready
            </span>
          </div>
        </section>

        <div className="sr-details-bottom">
          <button
            className="sr-primary-btn"
            onClick={() =>
              navigate(`/service-request/${id}/payment`, {
                state: { request },
              })
            }
          >
            View bill
          </button>
        </div>
      </div>
    </div>
  );
}
