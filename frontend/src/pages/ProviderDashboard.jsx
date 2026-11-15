
import { useEffect, useMemo, useState } from "react";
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
  const [serviceRequestLoading, setServiceRequestLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState("");

  // Fetch normal bookings
  useEffect(() => {
    const fetchBookings = async () => {
      try {
        const response = await api.get("/bookings");
        const data = response.data.bookings || response.data;

        setBookings(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(
          err.response?.data?.message || "Unable to load booking requests."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchBookings();
  }, []);

  // Fetch system-matched service requests
  useEffect(() => {
    let isMounted = true;

    const fetchAssignedRequests = async () => {
      try {
        const response = await api.get("/service-requests/provider/my");

        if (isMounted) {
          setServiceRequests(response.data.requests || []);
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

  // Normal booking lists
  const pendingBookings = useMemo(
    () => bookings.filter((b) => b.status === "pending"),
    [bookings]
  );

  const acceptedBookings = useMemo(
    () => bookings.filter((b) => b.status === "accepted"),
    [bookings]
  );

  const completedBookings = useMemo(
    () => bookings.filter((b) => b.status === "completed"),
    [bookings]
  );

  // System service request lists
  const newServiceRequests = useMemo(
    () => serviceRequests.filter((r) => r.status === "assigned"),
    [serviceRequests]
  );

  const acceptedServiceRequests = useMemo(
    () =>
      serviceRequests.filter((r) =>
        ["accepted", "on_the_way"].includes(r.status)
      ),
    [serviceRequests]
  );

  const completedServiceRequests = useMemo(
    () => serviceRequests.filter((r) => r.status === "completed"),
    [serviceRequests]
  );

  // Combined dashboard counts
  const totalNewRequests =
    pendingBookings.length + newServiceRequests.length;

  const totalAcceptedJobs =
    acceptedBookings.length + acceptedServiceRequests.length;

  const totalCompletedJobs =
    completedBookings.length + completedServiceRequests.length;

  // Earnings are calculated only from normal bookings.
  // System Service Requests do not currently have a price field.
  const earnings = completedBookings.reduce(
    (total, booking) => total + (Number(booking.price) || 0),
    0
  );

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
        err.response?.data?.message || `Unable to ${status} this booking.`
      );
    } finally {
      setUpdatingId("");
    }
  };

  // Update system service request progress
  const updateServiceRequestStatus = async (requestId, status) => {
    setError("");
    setUpdatingId(requestId);

    try {
      const response = await api.patch(
        `/service-requests/${requestId}/status`,
        { status }
      );

      const updatedRequest = response.data.request;

      if (!updatedRequest) {
        throw new Error("Updated request was not returned by the server.");
      }

      setServiceRequests((previous) =>
        previous.map((request) =>
          request._id === requestId
            ? { ...request, ...updatedRequest }
            : request
        )
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to update service request."
      );
    } finally {
      setUpdatingId("");
    }
  };

  // Logout
  const handleLogout = () => {
    sessionStorage.removeItem("nearlink_token");
    sessionStorage.removeItem("nearlink_user");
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

  // Date formatting
  const formatDate = (date) => {
    if (!date) return "Date not specified";

    return new Date(date).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  // Payment method
  const getPaymentName = (method) =>
    ({
      cash: "Cash",
      online: "Online",
      escrow: "Escrow",
    }[method] ||
      method ||
      "Not specified");

  // System request status label
  const getRequestStatus = (status) => {
    const labels = {
      assigned: "Waiting for your response",
      accepted: "Accepted",
      on_the_way: "On the way",
      completed: "Completed",
      cancelled: "Cancelled",
    };

    return labels[status] || status;
  };

  const getStatusClass = (status) => {
    if (status === "completed") return "status-pill";
    if (status === "on_the_way") return "status-pill warning";
    if (status === "accepted") return "status-pill warning";
    return "status-pill warning";
  };

  return (
    <div className="dash-page">

      {/* Navbar */}
      <header className="dash-navbar">
        <Link to="/" className="dash-logo">
          <span></span>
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
          <a href="#system-requests">Assigned Service Requests</a>

          <Link to="/chat">Messages</Link>
          <Link to="/provider-profile">Edit profile</Link>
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

              <Link to="/provider-profile" className="orange-btn">
                Edit profile
              </Link>
            </div>
          </div>

          <div className="provider-heading">
            <h2>Provider dashboard</h2>
            <span className="status-pill">Provider account</span>
          </div>

          {error && <p className="dashboard-error">{error}</p>}

          {/* Combined Stats */}
          <div className="stat-grid">
            <div className="stat-card">
              <span>New requests</span>
              <h2>{totalNewRequests}</h2>
            </div>

            <div className="stat-card">
              <span>Accepted / In progress</span>
              <h2>{totalAcceptedJobs}</h2>
            </div>

            <div className="stat-card">
              <span>Completed jobs</span>
              <h2>{totalCompletedJobs}</h2>
            </div>
          </div>

          {/* System Matching Requests */}
          <div className="dash-card" id="system-requests">
            <h3>Assigned Service Requests</h3>

            {serviceRequestLoading && (
              <p className="empty-state">Loading assigned requests...</p>
            )}

            {!serviceRequestLoading && serviceRequests.length === 0 && (
              <p className="empty-state">
                No assigned service requests.
              </p>
            )}

            {serviceRequests.map((request) => (
              <div className="request-row" key={request._id}>
                <div>
                  <strong>{request.category}</strong>

                  <p>
                    {request.customer?.name || "Customer"} ·{" "}
                    {formatDate(request.scheduledDate)}
                  </p>

                  <p>{request.address}</p>

                  <p>
                    Payment: {getPaymentName(request.paymentMethod)}
                  </p>

                  <p>{request.description}</p>

                  <span className={getStatusClass(request.status)}>
                    {getRequestStatus(request.status)}
                  </span>
                </div>

                <div className="action-row">
                  {request.status === "assigned" && (
                    <Link
                      to={`/provider/job-request/${request._id}`}
                      className="primary-btn"
                    >
                      View Request
                    </Link>
                  )}

                  {request.status === "accepted" && (
                    <button
                      className="primary-btn"
                      disabled={updatingId === request._id}
                      onClick={() =>
                        updateServiceRequestStatus(
                          request._id,
                          "on_the_way"
                        )
                      }
                    >
                      {updatingId === request._id
                        ? "Updating..."
                        : "Mark as On the Way"}
                    </button>
                  )}

                  {request.status === "on_the_way" && (
                    <button
                      className="primary-btn"
                      disabled={updatingId === request._id}
                      onClick={() =>
                        updateServiceRequestStatus(
                          request._id,
                          "completed"
                        )
                      }
                    >
                      {updatingId === request._id
                        ? "Updating..."
                        : "Mark Completed"}
                    </button>
                  )}

                  {request.status === "completed" && (
                    <span className="status-pill">
                      Job Completed
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Earnings */}
          <div className="dash-card earnings-card" id="earnings">
            <span>Completed booking value</span>

            <h2>₹{earnings.toLocaleString("en-IN")}</h2>

            <p className="muted-text">
              Calculated from completed bookings; this is not a verified payout.
            </p>
          </div>

          {/* Normal Pending Bookings */}
          <div className="dash-card" id="requests">
            <h3>New booking requests</h3>

            {loading && (
              <p className="empty-state">Loading requests...</p>
            )}

            {!loading && pendingBookings.length === 0 && (
              <p className="empty-state">No new booking requests.</p>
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
                    {Number(booking.price || 0).toLocaleString("en-IN")}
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
                    {updatingId === booking._id ? "Updating..." : "Accept"}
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

          {/* Normal Accepted Jobs */}
          <div className="dash-card" id="accepted">
            <h3>Accepted jobs</h3>

            {acceptedBookings.length === 0 &&
              acceptedServiceRequests.length === 0 &&
              !loading &&
              !serviceRequestLoading && (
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

            {acceptedServiceRequests.map((request) => (
              <div className="request-row" key={request._id}>
                <div>
                  <strong>{request.category}</strong>

                  <p>
                    {request.customer?.name || "Customer"} ·{" "}
                    {formatDate(request.scheduledDate)}
                  </p>

                  <span className={getStatusClass(request.status)}>
                    {getRequestStatus(request.status)}
                  </span>
                </div>

                <div className="action-row">
                  {request.status === "accepted" && (
                    <button
                      className="primary-btn"
                      disabled={updatingId === request._id}
                      onClick={() =>
                        updateServiceRequestStatus(
                          request._id,
                          "on_the_way"
                        )
                      }
                    >
                      {updatingId === request._id
                        ? "Updating..."
                        : "Mark as On the Way"}
                    </button>
                  )}

                  {request.status === "on_the_way" && (
                    <button
                      className="primary-btn"
                      disabled={updatingId === request._id}
                      onClick={() =>
                        updateServiceRequestStatus(
                          request._id,
                          "completed"
                        )
                      }
                    >
                      {updatingId === request._id
                        ? "Updating..."
                        : "Mark Completed"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Completed Jobs History */}
          <div className="dash-card" id="completed">
            <h3>Completed jobs</h3>

            {completedBookings.length === 0 &&
              completedServiceRequests.length === 0 &&
              !loading &&
              !serviceRequestLoading && (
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
                </div>

                <span className="status-pill">Completed</span>
              </div>
            ))}

            {completedServiceRequests.map((request) => (
              <div className="request-row" key={request._id}>
                <div>
                  <strong>{request.category}</strong>

                  <p>
                    {request.customer?.name || "Customer"} ·{" "}
                    {formatDate(request.scheduledDate)}
                  </p>

                  <p>{request.address}</p>
                </div>

                <span className="status-pill">Completed</span>
              </div>
            ))}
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
