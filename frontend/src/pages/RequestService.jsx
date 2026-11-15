import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api from "../services/api";
import "./ServiceRequestFlow.css";

function RequestService() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [form, setForm] = useState({
    category: searchParams.get("category") || "",
    description: "",
    address: "",
    date: "",
    time: "",
    phone: "",
    paymentMethod: "online"
  });

  const [location, setLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const updateField = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const handleCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by your browser.");
      return;
    }

    setLocationLoading(true);
    setLocationError("");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        });

        setLocationLoading(false);
      },
      (err) => {
        let message = "Unable to get your location.";

        if (err.code === 1) {
          message = "Please allow location permission in your browser.";
        } else if (err.code === 2) {
          message = "Your current location is unavailable.";
        } else if (err.code === 3) {
          message = "Location request timed out. Please try again.";
        }

        setLocationError(message);
        setLocationLoading(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (
      !form.category.trim() ||
      !form.description.trim() ||
      !form.address.trim() ||
      !form.date ||
      !form.time ||
      !form.phone.trim()
    ) {
      setError("Please complete all required fields.");
      return;
    }

    if (!/^[0-9]{10}$/.test(form.phone.trim())) {
      setError("Please enter a valid 10-digit phone number.");
      return;
    }

    setError("");
    setSubmitting(true);

    try {
      const response = await api.post("/service-requests", {
        ...form,
        location
      });

      const savedRequest = response.data.request;

      navigate(`/matching-status/${savedRequest._id}`, {
        state: {
          request: {
            ...form,
            location,
            status: savedRequest.status,
            id: savedRequest._id
          }
        }
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to submit your request. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="nl-flow-page">
      <header className="nl-flow-nav">
        <Link to="/" className="nl-flow-logo">
          <span className="nl-logo-mark">N</span>
          Nearlink
        </Link>

        <Link to="/categories" className="nl-back-link">
          ← Back to categories
        </Link>
      </header>

      <main className="nl-flow-container">
        <div className="nl-flow-intro">
          <span className="nl-eyebrow">SYSTEM MATCHING</span>

          <h1>Tell us what you need</h1>

          <p>
            Share a few details. Nearlink will find a suitable
            available service provider for you.
          </p>
        </div>

        <div className="nl-flow-layout">
          <form className="nl-flow-card" onSubmit={handleSubmit}>
            <h2>Service details</h2>

            <p className="nl-form-subtitle">
              Tell us about the service you are looking for.
            </p>

            <label className="nl-field">
              <span>Service category *</span>

              <input
                name="category"
                value={form.category}
                onChange={updateField}
                placeholder="e.g. Plumbing, AC Repair"
                required
              />
            </label>

            <label className="nl-field">
              <span>Describe your problem *</span>

              <textarea
                name="description"
                value={form.description}
                onChange={updateField}
                placeholder="Explain what kind of help you need..."
                rows="5"
                required
              />
            </label>

            <label className="nl-field">
              <span>Service address *</span>

              <textarea
                name="address"
                value={form.address}
                onChange={updateField}
                placeholder="Enter your complete address"
                rows="3"
                required
              />
            </label>

            <div className="nl-current-location">
              <button
                type="button"
                className="nl-location-btn"
                onClick={handleCurrentLocation}
                disabled={locationLoading}
              >
                <span>⌖</span>

                {locationLoading
                  ? "Getting your location..."
                  : "Use Current Location"}
              </button>

              {location && (
                <p className="nl-location-success">
                  ✓ Current location captured successfully.
                </p>
              )}

              {locationError && (
                <p className="nl-form-error">{locationError}</p>
              )}

              <small>
                Your GPS location will help us find nearby providers.
                You can still enter your complete address above.
              </small>
            </div>

            <div className="nl-field-row">
              <label className="nl-field">
                <span>Preferred date *</span>

                <input
                  type="date"
                  name="date"
                  min={new Date().toISOString().split("T")[0]}
                  value={form.date}
                  onChange={updateField}
                  required
                />
              </label>

              <label className="nl-field">
                <span>Preferred time *</span>

                <input
                  type="time"
                  name="time"
                  value={form.time}
                  onChange={updateField}
                  required
                />
              </label>
            </div>

            <label className="nl-field">
              <span>Contact number *</span>

              <input
                type="tel"
                name="phone"
                value={form.phone}
                onChange={updateField}
                placeholder="Enter 10-digit phone number"
                maxLength="10"
                required
              />
            </label>

            <div className="nl-payment-section">
              <h3>Choose payment method *</h3>

              <p>
                Select how you would prefer to pay for this service.
              </p>

              <div className="nl-payment-options">
                <label
                  className={`nl-payment-option ${
                    form.paymentMethod === "online" ? "selected" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="online"
                    checked={form.paymentMethod === "online"}
                    onChange={updateField}
                  />

                  <span className="nl-payment-icon">💳</span>

                  <span className="nl-payment-text">
                    <strong>Online Payment</strong>
                    <small>Pay online after price confirmation.</small>
                  </span>
                </label>

                <label
                  className={`nl-payment-option ${
                    form.paymentMethod === "cash" ? "selected" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cash"
                    checked={form.paymentMethod === "cash"}
                    onChange={updateField}
                  />

                  <span className="nl-payment-icon">💵</span>

                  <span className="nl-payment-text">
                    <strong>Cash Payment</strong>
                    <small>Pay the provider in cash.</small>
                  </span>
                </label>
              </div>

              <small className="nl-payment-note">
                Final payment will be arranged after the service
                price is confirmed.
              </small>
            </div>

            {error && <p className="nl-form-error">{error}</p>}

            <button
              className="nl-primary-btn"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Submitting request..." : "Submit Service Request"}
              {!submitting && <span> →</span>}
            </button>

            <p className="nl-form-note">
              Your request will first be reviewed by the Nearlink team.
            </p>
          </form>

          <aside className="nl-flow-aside">
            <div className="nl-aside-icon">✦</div>

            <h3>Let Nearlink find the right person</h3>

            <p>
              You don't need to contact providers one by one.
              We'll review your requirements and find suitable providers.
            </p>

            <div className="nl-aside-step">
              <span>1</span>
              <div>
                <strong>Submit your request</strong>
                <small>Tell us what service you need.</small>
              </div>
            </div>

            <div className="nl-aside-step">
              <span>2</span>
              <div>
                <strong>Admin reviews your request</strong>
                <small>Our team checks your service requirements.</small>
              </div>
            </div>

            <div className="nl-aside-step">
              <span>3</span>
              <div>
                <strong>Provider selection</strong>
                <small>A suitable provider can then be assigned.</small>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

export default RequestService;