import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import "../Dashboard.css";
import api from "../services/api";

export default function ProviderDashboard() {
  const navigate = useNavigate();

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("nearlink_user") || "{}");
    } catch {
      return {};
    }
  });

  const [bookings, setBookings] = useState([]);
  const [serviceRequests, setServiceRequests] = useState([]);

  const [loading, setLoading] = useState(true);
  const [serviceRequestLoading, setServiceRequestLoading] = useState(true);
  const [error, setError] = useState("");
  const [gpsMessage, setGpsMessage] = useState("");

  const [updatingId, setUpdatingId] = useState("");

  const [extraDescription, setExtraDescription] = useState("");
  const [extraAmount, setExtraAmount] = useState("");
  const [commissionReference, setCommissionReference] = useState("");
  const [payoutUpiId, setPayoutUpiId] = useState("");
  const [upiLoading, setUpiLoading] = useState(true);
  const [upiSaving, setUpiSaving] = useState(false);
  const [upiMessage, setUpiMessage] = useState("");
  const [upiError, setUpiError] = useState("");
  
  const gpsWatchIds = useRef({});
  const lastGpsUpdate = useRef({});

  // Load provider payout UPI settings
  useEffect(() => {
    let isMounted = true;
    const fetchPayoutSettings = async () => {
      try {
        const response = await api.get("/providers/me/profile");
        if (isMounted) setPayoutUpiId(response.data.profile?.payoutUpiId || "");
      } catch (err) {
        if (isMounted) setUpiError(err.response?.data?.message || "Unable to load payment settings.");
      } finally {
        if (isMounted) setUpiLoading(false);
      }
    };
    fetchPayoutSettings();
    return () => { isMounted = false; };
  }, []);

  const handleSavePayoutUpi = async (event) => {
    event.preventDefault();
    setUpiError("");
    setUpiMessage("");
    const value = payoutUpiId.trim();
    if (!/^[\w.\-]{2,}@[\w]{2,}$/.test(value)) {
      setUpiError("Enter a valid UPI ID, for example name@bank.");
      return;
    }
    setUpiSaving(true);
    try {
      const response = await api.patch("/providers/me/payout-upi", { payoutUpiId: value });
      setPayoutUpiId(response.data.profile?.payoutUpiId || value);
      setUpiMessage(response.data.message || "UPI ID saved successfully.");
    } catch (err) {
      setUpiError(err.response?.data?.message || "Unable to save UPI ID.");
    } finally {
      setUpiSaving(false);
    }
  };

  // Fetch regular bookings
  useEffect(() => {
    const fetchBookings = async () => {
      try {
        const response = await api.get("/bookings");
        const data = response.data.bookings || response.data;

        setBookings(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(
          err.response?.data?.message ||
            "Unable to load booking requests."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchBookings();
  }, []);

  // Fetch assigned service requests
  useEffect(() => {
    let isMounted = true;

    const fetchAssignedRequests = async () => {
      try {
        const response = await api.get("/service-requests/provider/my");

        const requests = Array.isArray(response.data)
          ? response.data
          : response.data.requests || [];

        if (isMounted) {
          setServiceRequests(requests);
        }
      } catch (err) {
        if (isMounted) {
          setError(
            err.response?.data?.message ||
              "Unable to load assigned service requests."
          );
        }
      } finally {
        if (isMounted) {
          setServiceRequestLoading(false);
        }
      }
    };

    fetchAssignedRequests();

    const interval = setInterval(fetchAssignedRequests, 10000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Identify journeys currently in progress
  const activeJourneyIds = useMemo(() => {
    return serviceRequests
      .filter(
        (request) =>
          request.status === "on_the_way" &&
          request.journey?.startedAt &&
          !request.journey?.arrivedAt
      )
      .map((request) => request._id)
      .join(",");
  }, [serviceRequests]);

  // GPS tracking while provider is travelling
  useEffect(() => {
    if (!activeJourneyIds) return;

    const ids = activeJourneyIds.split(",").filter(Boolean);

    if (!navigator.geolocation) {
      setGpsMessage(
        "GPS is not supported by this browser. Journey time will still be recorded."
      );
      return;
    }

    ids.forEach((requestId) => {
      if (gpsWatchIds.current[requestId] != null) return;

      const watchId = navigator.geolocation.watchPosition(
        async (position) => {
          const now = Date.now();

          if (
            lastGpsUpdate.current[requestId] &&
            now - lastGpsUpdate.current[requestId] < 8000
          ) {
            return;
          }

          lastGpsUpdate.current[requestId] = now;

          const latitude = position.coords.latitude;
          const longitude = position.coords.longitude;

          try {
            await api.patch(
              `/service-requests/${requestId}/journey/location`,
              {
                latitude,
                longitude,
              }
            );

            setGpsMessage("");
          } catch (err) {
            console.error("GPS update failed:", err);
          }
        },
        (geoError) => {
          console.warn("GPS tracking error:", geoError.message);

          setGpsMessage(
            "GPS location could not be recorded. Check your browser location permission."
          );
        },
        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 15000,
        }
      );

      gpsWatchIds.current[requestId] = watchId;
    });

    return () => {
      ids.forEach((requestId) => {
        const watchId = gpsWatchIds.current[requestId];

        if (watchId != null) {
          navigator.geolocation.clearWatch(watchId);
          delete gpsWatchIds.current[requestId];
        }
      });
    };
  }, [activeJourneyIds]);

  // Pending bookings
  const pendingBookings = useMemo(
    () => bookings.filter((booking) => booking.status === "pending"),
    [bookings]
  );

  // Accepted bookings
  const acceptedBookings = useMemo(
    () => bookings.filter((booking) => booking.status === "accepted"),
    [bookings]
  );

  // Completed bookings
  const completedBookings = useMemo(
    () => bookings.filter((booking) => booking.status === "completed"),
    [bookings]
  );

  // Active service requests
  const activeServiceRequests = useMemo(
    () =>
      serviceRequests.filter((request) =>
        [
          "assigned",
          "accepted",
          "on_the_way",
        ].includes(request.status)
      ),
    [serviceRequests]
  );

  // Completed service requests
  const completedServiceRequests = useMemo(
    () =>
      serviceRequests.filter(
        (request) => request.status === "completed"
      ),
    [serviceRequests]
  );

  // Earnings from regular completed bookings
  const bookingEarnings = completedBookings.reduce(
    (total, booking) => total + (Number(booking.price) || 0),
    0
  );

  // Service request payments received
  const paidServiceRequestEarnings = serviceRequests
    .filter((request) => request.billing?.billStatus === "paid" && (
      (request.paymentMethod === "online" && request.providerPayoutStatus === "settled") ||
      (request.paymentMethod === "cash" && request.platformCommissionStatus === "verified")
    ))
    .reduce(
      (total, request) =>
        total + (Number(request.billing?.providerAmount) || 0),
      0
    );

  // Service request payments pending
  const pendingServiceRequestEarnings = serviceRequests
    .filter(
      (request) =>
        request.billing?.billStatus ===
        "pending_customer_confirmation"
    )
    .reduce(
      (total, request) =>
        total + (Number(request.billing?.providerAmount) || 0),
      0
    );

  // Completed service request bill value
  const completedServiceRequestBillValue =
    completedServiceRequests.reduce(
      (total, request) =>
        total + (Number(request.billing?.totalAmount) || 0),
      0
    );

  // Total paid provider earnings
  const totalReceived =
    bookingEarnings + paidServiceRequestEarnings;

  // Update normal booking status
  const updateBookingStatus = async (bookingId, status) => {
    setError("");
    setUpdatingId(bookingId);

    try {
      const response = await api.patch(`/bookings/${bookingId}/status`, {
        status,
      });

      const updatedBooking = response.data.booking || response.data;

      setBookings((previous) =>
        previous.map((booking) =>
          booking._id === bookingId
            ? { ...booking, ...updatedBooking, status }
            : booking
        )
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          `Unable to ${status} this booking.`
      );
    } finally {
      setUpdatingId("");
    }
  };

  // Get current GPS position
  const getCurrentLocation = () =>
    new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(null);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
        },
        () => resolve(null),
        {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 5000,
        }
      );
    });

  // Update local service request
  const updateLocalServiceRequest = (updatedRequest) => {
    if (!updatedRequest?._id) return;

    setServiceRequests((previous) =>
      previous.map((request) =>
        request._id === updatedRequest._id
          ? { ...request, ...updatedRequest }
          : request
      )
    );
  };

  // Start journey
  const handleStartJourney = async (requestId) => {
    setError("");
    setGpsMessage("");
    setUpdatingId(requestId);

    try {
      const location = await getCurrentLocation();

      const response = await api.patch(
        `/service-requests/${requestId}/journey/start`,
        location || {}
      );

      updateLocalServiceRequest(response.data.request);

      if (!location) {
        setGpsMessage(
          "Journey started, but GPS location was unavailable. Distance may not be accurate."
        );
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to start journey."
      );
    } finally {
      setUpdatingId("");
    }
  };

  // Provider arrived
  const handleArrival = async (requestId) => {
    setError("");
    setUpdatingId(requestId);

    try {
      const location = await getCurrentLocation();

      const response = await api.patch(
        `/service-requests/${requestId}/journey/arrive`,
        location || {}
      );

      updateLocalServiceRequest(response.data.request);

      setGpsMessage("");
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to record arrival."
      );
    } finally {
      setUpdatingId("");
    }
  };

  // Start service
  const handleStartService = async (requestId) => {
    setError("");
    setUpdatingId(requestId);

    try {
      const response = await api.patch(
        `/service-requests/${requestId}/service/start`,
        {}
      );

      updateLocalServiceRequest(response.data.request);
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to start service."
      );
    } finally {
      setUpdatingId("");
    }
  };

  // Complete service and generate bill
  const handleCompleteService = async (requestId) => {
    setError("");

    const hasExtraDescription = extraDescription.trim().length > 0;
    const hasExtraAmount = extraAmount.trim().length > 0;

    if (hasExtraDescription !== hasExtraAmount) {
      setError(
        "For extra charges, enter both the description and amount, or leave both empty."
      );
      return;
    }

    if (hasExtraAmount && Number(extraAmount) < 0) {
      setError("Extra charge cannot be negative.");
      return;
    }

    if (
      hasExtraAmount &&
      !Number.isFinite(Number(extraAmount))
    ) {
      setError("Enter a valid extra charge amount.");
      return;
    }

    const confirmed = window.confirm(
      "Complete this service and generate the bill for customer confirmation?"
    );

    if (!confirmed) return;

    setUpdatingId(requestId);

    try {
      const extraCharges =
        hasExtraDescription && hasExtraAmount
          ? [
              {
                description: extraDescription.trim(),
                amount: Number(extraAmount),
              },
            ]
          : [];

      const response = await api.patch(
        `/service-requests/${requestId}/service/complete`,
        { extraCharges }
      );

      updateLocalServiceRequest(response.data.request);

      setExtraDescription("");
      setExtraAmount("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to complete service."
      );
    } finally {
      setUpdatingId("");
    }
  };

  // Logout
  const handleLogout = () => {
    sessionStorage.removeItem("nearlink_token");
    sessionStorage.removeItem("nearlink_user");
    localStorage.removeItem("nearlink_token");
    localStorage.removeItem("nearlink_user");

    navigate("/login");
  };

  // Customer name
  const getCustomerName = (booking) =>
    booking.customer?.name ||
    booking.customer?.user?.name ||
    "Customer";

  // Service name
  const getServiceName = (booking) =>
    booking.service?.name ||
    booking.service?.title ||
    "Service";

  // Format date
  const formatDate = (date) => {
    if (!date) return "Date not specified";

    return new Date(date).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  // Format amount
  const formatAmount = (amount) =>
    Number(amount || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  // Payment method
  const getPaymentName = (method) =>
    ({
      cash: "Cash",
      online: "Online",
      escrow: "Escrow",
    }[method] || method || "Not specified");

  // Bill status label
  const getBillStatusLabel = (request) => {
    const status = request.billing?.billStatus;

    if (status === "paid") return "Payment received";

    if (status === "pending_customer_confirmation") {
      return "Awaiting customer payment";
    }

    if (status === "pending_cash_confirmation") {
      return "Cash awaiting confirmation";
    }

    if (status === "not_calculated") {
      return "Bill not generated";
    }

    return status
      ? status.replaceAll("_", " ")
      : "Bill not generated";
  };

  // Status label
  const getRequestStatusLabel = (request) => {
    if (request.status === "assigned") return "Waiting for response";
    if (request.status === "accepted") return "Accepted";

    if (request.status === "completed") {
      if (request.billing?.billStatus === "paid") {
        return "Service completed · Customer paid";
      }

      if (
        request.billing?.billStatus ===
        "pending_customer_confirmation"
      ) {
        return "Service completed · Payment pending";
      }

      return "Service completed";
    }

    if (request.status === "cancelled") return "Cancelled";

    if (request.journey?.serviceStartedAt) {
      return "Service in progress";
    }

    if (request.journey?.arrivedAt) {
      return "Arrived at customer";
    }

    if (request.journey?.startedAt) {
      return "On the way";
    }

    return request.status || "Unknown";
  };

  // Format duration
  const formatMinutes = (minutes) => {
    const safeMinutes = Math.max(0, Number(minutes) || 0);
    const hours = Math.floor(safeMinutes / 60);
    const remainingMinutes = safeMinutes % 60;

    if (hours > 0) {
      return `${hours}h ${remainingMinutes}m`;
    }

    return `${remainingMinutes}m`;
  };

  // Bill exists
  const isBillGenerated = (request) => {
    const status = request.billing?.billStatus;

    return status && status !== "not_calculated";
  };

  const handleConfirmCashReceived = async (requestId) => {
    setError("");
    setUpdatingId(requestId);

    try {
      const response = await api.patch(
        `/service-requests/${requestId}/payment/cash-confirm`,
        {}
      );

      updateLocalServiceRequest(response.data.request);

    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to confirm cash payment."
      );
    } finally {
      setUpdatingId("");
    }
  };

  // Submit platform commission
  const handleSubmitCommission = async (requestId) => {
    setError("");

    if (!commissionReference.trim()) {
      setError("Enter the commission payment reference.");
      return;
    }

    setUpdatingId(requestId);

    try {
      const response = await api.patch(
        `/service-requests/${requestId}/payment/commission-submit`,
        {
          reference: commissionReference.trim(),
        }
      );

      updateLocalServiceRequest(response.data.request);

      setCommissionReference("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to submit commission payment."
      );
    } finally {
      setUpdatingId("");
    }
  };

  return (
    <div className="dash-page">
      {/* Navbar */}
      <header className="dash-navbar">
        <Link to="/" className="dash-logo">
          <span />
          Nearlink
        </Link>

        <nav>
          <Link to="/">Home</Link>
          <Link to="/categories">Find services</Link>
          <Link to="/provider-dashboard">Provider</Link>

          {user.profileImage ? (
            <img
              src={`http://localhost:5000${user.profileImage}`}
              alt={user.name || "Provider"}
              className="avatar"
            />
          ) : (
            <span className="avatar">
              {user.name?.charAt(0).toUpperCase() || "P"}
            </span>
          )}

          <button className="outline-btn" onClick={handleLogout}>
            Log out
          </button>
        </nav>
      </header>

      <main className="dash-layout">
        {/* Sidebar */}
        <aside className="dash-sidebar">
          <a className="active" href="#requests">
            Booking requests
          </a>

          <a href="#accepted">Accepted jobs</a>
          <a href="#earnings">Earnings</a>
          <a href="#completed">Completed jobs</a>
          <a href="#system-requests">Assigned service requests</a>
          <a href="#payment-history">Payment history</a>
          <a href="#payment-settings">Payment settings</a>

          {/* <Link to="/chat">Messages</Link>
          <Link to="/provider-profile">Edit profile</Link> */}
        </aside>

        {/* Main content */}
        <section className="dash-content">
          {/* Welcome */}
          <div className="customer-welcome">
            <div>
              <h1>Welcome back, {user.name || "Provider"}!</h1>
              <p>
                Manage your booking requests, jobs and earnings in one place.
              </p>
            </div>

            <div className="action-row">
              <Link to="/categories" className="outline-btn">
                Find services
              </Link>

              {/* <Link to="/provider-profile" className="orange-btn">
                Edit profile
              </Link> */}
            </div>
          </div>

          <div className="provider-heading">
            <h2>Provider dashboard</h2>
            <span className="status-pill">Provider account</span>
          </div>

          {error && <p className="dashboard-error">{error}</p>}

          <div className="dash-card provider-payout-settings" id="payment-settings">
            <div className="provider-payout-settings-heading">
              <div>
                <h2>Payment Settings</h2>
                <p>Save your UPI ID to receive payouts from Nearlink for online customer payments.</p>
              </div>
              <span className="status-pill">Provider payout</span>
            </div>
            <form onSubmit={handleSavePayoutUpi} className="provider-upi-form">
              <label htmlFor="provider-payout-upi">Your UPI ID</label>
              <input
                id="provider-payout-upi"
                type="text"
                autoComplete="off"
                placeholder="yourname@bank"
                value={payoutUpiId}
                onChange={(event) => { setPayoutUpiId(event.target.value); setUpiMessage(""); setUpiError(""); }}
                disabled={upiLoading || upiSaving}
              />
              <p className="provider-upi-help">Example: rahul@ybl, name@okaxis, or mobile@paytm</p>
              <button className="primary-btn" type="submit" disabled={upiLoading || upiSaving}>
                {upiLoading ? "Loading..." : upiSaving ? "Saving..." : "Save UPI ID"}
              </button>
            </form>
            {upiMessage && <p className="provider-upi-success">{upiMessage}</p>}
            {upiError && <p className="provider-upi-error">{upiError}</p>}
          </div>

          {gpsMessage && (
            <p className="dashboard-error">{gpsMessage}</p>
          )}

          {/* Stats */}
          <div className="stat-grid">
            <div className="stat-card">
              <span>New bookings</span>
              <h2>{pendingBookings.length}</h2>
            </div>

            <div className="stat-card">
              <span>Accepted bookings</span>
              <h2>{acceptedBookings.length}</h2>
            </div>

            <div className="stat-card">
              <span>Completed bookings</span>
              <h2>{completedBookings.length}</h2>
            </div>
          </div>

          {/* Service request stats */}
          <div className="stat-grid">
            <div className="stat-card">
              <span>Active service requests</span>
              <h2>{activeServiceRequests.length}</h2>
            </div>

            <div className="stat-card">
              <span>Completed service requests</span>
              <h2>{completedServiceRequests.length}</h2>
            </div>

            <div className="stat-card">
              <span>Paid service request earnings</span>
              <h2>₹{formatAmount(paidServiceRequestEarnings)}</h2>
            </div>
          </div>

          {/* Assigned Service Requests */}
          <div className="dash-card" id="system-requests">
            <div className="provider-heading">
              <h2>Assigned Service Requests</h2>
              <span className="status-pill">
                {serviceRequests.length} requests
              </span>
            </div>

            {serviceRequestLoading && (
              <p className="empty-state">
                Loading assigned requests...
              </p>
            )}

            {!serviceRequestLoading &&
              serviceRequests.length === 0 && (
                <p className="empty-state">
                  No assigned service requests.
                </p>
              )}

            {serviceRequests.map((request) => {
              const journey = request.journey || {};
              const billing = request.billing || {};
              const isUpdating = updatingId === request._id;
              const billGenerated = isBillGenerated(request);
              const isCompleted = request.status === "completed";
              const commissionStatus = request.platformCommissionStatus;

              return (
                <article className="provider-service-request-card" key={request._id}>
                  <div className="provider-request-info">
                    <h3>{request.category}</h3>
                    <p>{request.customer?.name || "Customer"} · {formatDate(request.scheduledDate)}</p>
                    <p>{request.address || "Address not provided"}</p>
                    <p>{request.description || "No description"}</p>
                    <p>Payment method: {getPaymentName(request.paymentMethod)}</p>
                    <span className={`status-pill ${request.status !== "completed" ? "warning" : ""}`}>
                      {getRequestStatusLabel(request)}
                    </span>
                  </div>

                  <div className="provider-request-timeline">
                    <h4>Timeline</h4>
                    <div className="provider-timeline-line"><span>Journey started</span><strong>{journey.startedAt ? formatDate(journey.startedAt) : "—"}</strong></div>
                    <div className="provider-timeline-line"><span>Arrived</span><strong>{journey.arrivedAt ? formatDate(journey.arrivedAt) : "—"}</strong></div>
                    {journey.travelDurationMinutes > 0 && <div className="provider-timeline-line"><span>Travel time</span><strong>{formatMinutes(journey.travelDurationMinutes)}</strong></div>}
                    <div className="provider-timeline-line"><span>Service started</span><strong>{journey.serviceStartedAt ? formatDate(journey.serviceStartedAt) : "—"}</strong></div>
                    <div className="provider-timeline-line"><span>Service completed</span><strong>{journey.serviceCompletedAt ? formatDate(journey.serviceCompletedAt) : "—"}</strong></div>
                    {journey.serviceDurationMinutes > 0 && <div className="provider-timeline-line"><span>Duration</span><strong>{formatMinutes(journey.serviceDurationMinutes)}</strong></div>}

                    {!isCompleted && request.status === "on_the_way" && journey.serviceStartedAt && !journey.serviceCompletedAt && (
                      <div className="service-completion-controls provider-compact-completion">
                        <label>Extra charge description (optional)<input type="text" value={extraDescription} onChange={(e) => setExtraDescription(e.target.value)} placeholder="e.g. Materials used" /></label>
                        <label>Extra amount (₹)<input type="number" min="0" step="0.01" value={extraAmount} onChange={(e) => setExtraAmount(e.target.value)} placeholder="0" /></label>
                        <button className="primary-btn" disabled={isUpdating} onClick={() => handleCompleteService(request._id)}>{isUpdating ? "Calculating..." : "Complete service"}</button>
                      </div>
                    )}
                  </div>

                  <div className="provider-request-status-actions">
                    <h4>Status</h4>
                    {isCompleted ? (
                      <>
                        <span className={`provider-payment-status-pill ${billing.billStatus === "paid" ? "paid" : "waiting"}`}>
                          Customer payment: {billing.billStatus === "paid" ? "Paid" : getBillStatusLabel(request)}
                        </span>
                        {request.paymentMethod === "cash" && billing.billStatus === "pending_cash_confirmation" && (
                          <>
                            <span className="provider-payment-status-pill waiting">Cash awaiting confirmation</span>
                            <p className="provider-payment-hint">Confirm only after physically receiving the full amount.</p>
                            <button className="primary-btn" disabled={isUpdating} onClick={() => { if (window.confirm("Have you physically received the full cash payment?")) handleConfirmCashReceived(request._id); }}>{isUpdating ? "Confirming..." : "Confirm cash received"}</button>
                          </>
                        )}
                        {billing.billStatus === "paid" && request.paymentMethod === "cash" && commissionStatus === "pending" && (
                          <span className="provider-payment-status-pill waiting">Commission due: ₹{formatAmount(billing.commissionAmount)}</span>
                        )}
                        {commissionStatus === "submitted" && <span className="provider-payment-status-pill waiting">Commission submitted · Awaiting admin verification</span>}
                        {commissionStatus === "verified" && <span className="provider-payment-status-pill paid">Commission verified</span>}
                        {billing.billStatus === "paid" && <span className="provider-payment-status-pill paid">Customer payment received</span>}
                        {billing.billStatus === "paid" && request.paymentMethod === "online" && <span className={`provider-payment-status-pill ${request.providerPayoutStatus === "settled" ? "paid" : "waiting"}`}>Provider payout: {request.providerPayoutMode === "demo" ? "Demo received (not transferred)" : request.providerPayoutStatus === "settled" ? "Received" : (request.providerPayoutStatus || "pending").replaceAll("_", " ")}</span>}
                      </>
                    ) : (
                      <>
                        {request.status === "assigned" && <Link to={`/provider/job-request/${request._id}`} className="primary-btn">View request</Link>}
                        {request.status === "accepted" && !journey.startedAt && <button className="primary-btn" disabled={isUpdating} onClick={() => handleStartJourney(request._id)}>{isUpdating ? "Starting..." : "Start journey"}</button>}
                        {request.status === "on_the_way" && journey.startedAt && !journey.arrivedAt && <button className="primary-btn" disabled={isUpdating} onClick={() => handleArrival(request._id)}>{isUpdating ? "Recording..." : "Arrived"}</button>}
                        {request.status === "on_the_way" && journey.arrivedAt && !journey.serviceStartedAt && <button className="primary-btn" disabled={isUpdating} onClick={() => handleStartService(request._id)}>{isUpdating ? "Starting..." : "Start service"}</button>}
                      </>
                    )}
                    {billGenerated && <button className="provider-secondary-action" onClick={() => navigate(`/provider/request/${request._id}/bill`)}>View bill</button>}
                    {isCompleted && billing.billStatus === "paid" && request.paymentMethod === "cash" && commissionStatus === "pending" && <button className="provider-pay-commission-action" onClick={() => navigate(`/provider/request/${request._id}/commission-payment`)}>Pay commission ₹{formatAmount(billing.commissionAmount)}</button>}
                    <button className="provider-secondary-action" onClick={() => navigate(`/chat?serviceRequest=${request._id}`)}>Chat</button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Earnings */}
          <div className="dash-card earnings-card" id="earnings">
            <h2>Earnings overview</h2>

            <div className="stat-grid">
              <div className="stat-card">
                <span>Completed booking value</span>
                <h2>₹{formatAmount(bookingEarnings)}</h2>
              </div>

              <div className="stat-card">
                <span>Service request payments received</span>
                <h2>₹{formatAmount(paidServiceRequestEarnings)}</h2>
              </div>

              <div className="stat-card">
                <span>Service request earnings pending</span>
                <h2>₹{formatAmount(pendingServiceRequestEarnings)}</h2>
              </div>
            </div>

            <div className="dash-card">
              <span className="muted-text">
                Total completed booking value + paid service request earnings
              </span>

              <h2>₹{formatAmount(totalReceived)}</h2>

              <p className="muted-text">
                Booking value is based on completed bookings. Service-request
                earnings are included only when their bill status is paid.
              </p>
            </div>
          </div>

          {/* New booking requests */}
          <div className="dash-card" id="requests">
            <h2>New booking requests</h2>

            {loading && (
              <p className="empty-state">Loading requests...</p>
            )}

            {!loading && pendingBookings.length === 0 && (
              <p className="empty-state">
                No new booking requests.
              </p>
            )}

            {pendingBookings.map((booking) => (
              <div className="request-row" key={booking._id}>
                <div>
                  <strong>{getServiceName(booking)}</strong>

                  <p>
                    {getCustomerName(booking)} ·{" "}
                    {formatDate(booking.scheduledDate)}
                  </p>

                  <p>
                    {getPaymentName(booking.paymentMethod)} · ₹
                    {formatAmount(booking.price)}
                  </p>
                </div>

                <div className="action-row">
                  <button
                    className="primary-btn"
                    disabled={updatingId === booking._id}
                    onClick={() =>
                      updateBookingStatus(booking._id, "accepted")
                    }
                  >
                    {updatingId === booking._id
                      ? "Updating..."
                      : "Accept"}
                  </button>

                  <button
                    className="outline-btn"
                    disabled={updatingId === booking._id}
                    onClick={() =>
                      updateBookingStatus(booking._id, "rejected")
                    }
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Accepted bookings */}
          <div className="dash-card" id="accepted">
            <h2>Accepted bookings</h2>

            {acceptedBookings.length === 0 && !loading && (
              <p className="empty-state">No accepted jobs.</p>
            )}

            {acceptedBookings.map((booking) => (
              <div className="request-row" key={booking._id}>
                <div>
                  <strong>{getServiceName(booking)}</strong>

                  <p>
                    {getCustomerName(booking)} ·{" "}
                    {formatDate(booking.scheduledDate)}
                  </p>

                  <span className="status-pill warning">
                    Accepted
                  </span>
                </div>

                <div className="action-row">
                  <button
                    className="primary-btn"
                    disabled={updatingId === booking._id}
                    onClick={() =>
                      updateBookingStatus(booking._id, "completed")
                    }
                  >
                    {updatingId === booking._id
                      ? "Updating..."
                      : "Mark completed"}
                  </button>

                  <button
                    className="outline-btn"
                    onClick={() =>
                      navigate(`/chat?booking=${booking._id}`)
                    }
                  >
                    Chat
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Completed bookings */}
          <div className="dash-card" id="completed">
            <h2>Completed bookings</h2>

            {completedBookings.length === 0 && !loading && (
              <p className="empty-state">No completed jobs yet.</p>
            )}

            {completedBookings.map((booking) => (
              <div className="request-row" key={booking._id}>
                <div>
                  <strong>{getServiceName(booking)}</strong>

                  <p>
                    {getCustomerName(booking)} ·{" "}
                    {formatDate(booking.scheduledDate)}
                  </p>

                  <p>
                    Booking value: ₹{formatAmount(booking.price)}
                  </p>
                </div>

                <span className="status-pill">Completed</span>
              </div>
            ))}
          </div>

          {/* Payment history */}
          <div className="dash-card" id="payment-history">
            <h2>Payment history</h2>

            <p className="muted-text">
              Payment history for your completed service requests.
            </p>

            {serviceRequestLoading ? (
              <p className="empty-state">Loading payment history...</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Request</th>
                      <th>Customer</th>
                      <th>Method</th>
                      <th>Total bill</th>
                      <th>Your amount</th>
                      <th>Payment status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {serviceRequests
                      .filter((request) => isBillGenerated(request))
                      .map((request) => {
                        const billing = request.billing || {};

                        return (
                          <tr key={request._id}>
                            <td>
                              {formatDate(
                                request.journey?.serviceCompletedAt ||
                                  request.updatedAt
                              )}
                            </td>

                            <td>
                              #{request._id.slice(-6).toUpperCase()}
                              <br />
                              {request.category}
                            </td>

                            <td>
                              {request.customer?.name || "Customer"}
                            </td>

                            <td>
                              {getPaymentName(request.paymentMethod)}
                            </td>

                            <td>
                              ₹{formatAmount(billing.totalAmount)}
                            </td>

                            <td>
                              ₹{formatAmount(billing.providerAmount)}
                            </td>

                            <td>
                              <span
                                className={`status-pill ${
                                  billing.billStatus === "paid"
                                    ? ""
                                    : "warning"
                                }`}
                              >
                                {getBillStatusLabel(request)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>

                {serviceRequests.filter((request) =>
                  isBillGenerated(request)
                ).length === 0 && (
                  <p className="empty-state">
                    No service-request payment records yet.
                  </p>
                )}
              </div>
            )}

            {/* Regular bookings payment history */}
            <h3>Regular booking payment history</h3>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Booking</th>
                    <th>Service</th>
                    <th>Customer</th>
                    <th>Method</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {completedBookings.map((booking) => (
                    <tr key={booking._id}>
                      <td>{formatDate(booking.scheduledDate)}</td>

                      <td>
                        #{booking._id.slice(-6).toUpperCase()}
                      </td>

                      <td>{getServiceName(booking)}</td>

                      <td>{getCustomerName(booking)}</td>

                      <td>{getPaymentName(booking.paymentMethod)}</td>

                      <td>₹{formatAmount(booking.price)}</td>

                      <td>
                        <span className="status-pill">
                          Completed · Payment tracking unavailable
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {completedBookings.length === 0 && !loading && (
                <p className="empty-state">
                  No completed booking payment records.
                </p>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="chat-footer">
        <strong>Nearlink · Trusted local services</strong>
        <span>About · Contact · Privacy Policy · Terms</span>
      </footer>
    </div>
  );
}