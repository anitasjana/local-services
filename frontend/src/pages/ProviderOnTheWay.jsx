
import { Link } from "react-router-dom";
import "./ServiceRequestFlow.css";

function ProviderOnTheWay() {
  return (
    <div className="nl-flow-page">
      <header className="nl-flow-nav">
        <Link to="/" className="nl-flow-logo">
          <span className="nl-logo-mark">N</span>
          Nearlink
        </Link>
        <Link to="/customer-dashboard" className="nl-back-link">
          My bookings
        </Link>
      </header>

      <main className="nl-arrival-container">
        <div className="nl-arrival-card">
          <div className="nl-confirm-icon">✓</div>
          <span className="nl-eyebrow">BOOKING CONFIRMED</span>
          <h1>Your provider is on the way!</h1>
          <p>
            Your service request has been accepted. Keep your
            phone available for communication.
          </p>

          <div className="nl-map-placeholder">
            <div className="nl-map-grid">
              <span className="nl-map-road road-one" />
              <span className="nl-map-road road-two" />
              <span className="nl-map-road road-three" />
              <span className="nl-map-pin customer-pin">⌂</span>
              <span className="nl-map-pin provider-pin">●</span>
              <span className="nl-map-route" />
            </div>
            <div className="nl-map-caption">
              <span>Map and live location will appear here</span>
            </div>
          </div>

          <div className="nl-provider-profile">
            <div className="nl-provider-avatar">P</div>
            <div className="nl-provider-details">
              <strong>Assigned service provider</strong>
              <span>Verified Nearlink provider</span>
              <span className="nl-provider-rating">★ 4.8 rating</span>
            </div>
            <span className="nl-verified">✓ Verified</span>
          </div>

          <div className="nl-arrival-details">
            <div>
              <span>Service</span>
              <strong>AC Repair</strong>
            </div>
            <div>
              <span>Booking status</span>
              <strong className="nl-arrival-status">Accepted</strong>
            </div>
            <div>
              <span>Arrival time</span>
              <strong>To be updated</strong>
            </div>
          </div>

          <div className="nl-info-message">
            <span>ⓘ</span>
            Contact and live tracking options will be available
            once the booking is connected to the system.
          </div>

          <Link
            to="/customer-dashboard"
            className="nl-primary-btn nl-button-link"
          >
            Go to my bookings
          </Link>
        </div>
      </main>
    </div>
  );
}

export default ProviderOnTheWay;
