
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";

const checklistItems = [
  "Clear pending verifications",
  "Resolve reported issues",
  "Check refunds and escrow",
  "Review revenue",
];

const months = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function AdminContent() {
  const [adminStats, setAdminStats] = useState({
    totalCustomers: 0,
    totalProviders: 0,
    totalProviderProfiles: 0,
    pendingProviders: 0,
    approvedProviders: 0,
    rejectedProviders: 0,
  });

  const [bookingStats, setBookingStats] = useState({
    totalBookings: 0,
    completedBookings: 0,
    cancelledBookings: 0,
    pendingBookings: 0,
    acceptedBookings: 0,
    rejectedBookings: 0,
    inProgressBookings: 0,
    bookingsByMonth: Array(12).fill(0),
  });

  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingBookingStats, setLoadingBookingStats] = useState(true);

  const [pendingProviders, setPendingProviders] = useState([]);
  const [services, setServices] = useState([]);

  const [loadingProviders, setLoadingProviders] = useState(true);
  const [loadingServices, setLoadingServices] = useState(true);

  const [processingId, setProcessingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [checkedTasks, setCheckedTasks] = useState([]);

  const [systemRequests, setSystemRequests] = useState([]);
  const [loadingSystemRequests, setLoadingSystemRequests] = useState(true);
  const [systemRequestError, setSystemRequestError] = useState("");

  const [matchingRequestId, setMatchingRequestId] = useState("");
  const [matchingProviders, setMatchingProviders] = useState([]);
  const [selectedProviders, setSelectedProviders] = useState({});
  const [loadingMatches, setLoadingMatches] = useState(false);

  // Fetch pending provider applications
  const fetchPendingProviders = useCallback(async () => {
    try {
      setLoadingProviders(true);

      const response = await api.get("/providers/admin/pending");

      const providerList = Array.isArray(response.data)
        ? response.data
        : response.data.providers || [];

      setPendingProviders(providerList);
    } catch (err) {
      console.error("Pending providers loading error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load provider applications."
      );
    } finally {
      setLoadingProviders(false);
    }
  }, []);

  // Fetch System Matching service requests
  const fetchSystemRequests = useCallback(async (showLoading = false) => {
    try {
      if (showLoading) {
        setLoadingSystemRequests(true);
      }

      setSystemRequestError("");

      const response = await api.get("/service-requests/admin");

      const requests = Array.isArray(response.data)
        ? response.data
        : response.data.requests || [];

      setSystemRequests(requests);
    } catch (err) {
      console.error("System requests loading error:", err);

      setSystemRequestError(
        err.response?.data?.message ||
          "Failed to load system service requests."
      );
    } finally {
      if (showLoading) {
        setLoadingSystemRequests(false);
      }
    }
  }, []);

  // Find eligible providers for a request
  const handleFindProviders = async (requestId) => {
    try {
      setMatchingRequestId(requestId);
      setMatchingProviders([]);
      setLoadingMatches(true);
      setSystemRequestError("");

      const response = await api.get(
        `/service-requests/admin/${requestId}/providers`
      );

      setMatchingProviders(response.data.providers || []);
    } catch (err) {
      console.error("Matching providers error:", err);

      setSystemRequestError(
        err.response?.data?.message ||
          "Unable to find matching providers."
      );
    } finally {
      setLoadingMatches(false);
    }
  };

  // Assign selected provider
  const handleAssignProvider = async (requestId) => {
    const providerId = selectedProviders[requestId];

    if (!providerId) {
      setSystemRequestError("Please select a provider first.");
      return;
    }

    try {
      setProcessingId(requestId);
      setSystemRequestError("");
      setSuccess("");

      const response = await api.patch(
        `/service-requests/admin/${requestId}/assign`,
        { providerId }
      );

      setSuccess(
        response.data.message || "Provider assigned successfully."
      );

      setMatchingRequestId("");
      setMatchingProviders([]);

      setSelectedProviders((previous) => {
        const updated = { ...previous };
        delete updated[requestId];
        return updated;
      });

      await fetchSystemRequests();
    } catch (err) {
      console.error("Provider assignment error:", err);

      setSystemRequestError(
        err.response?.data?.message ||
          "Unable to assign provider."
      );
    } finally {
      setProcessingId("");
    }
  };

  // Fetch admin account statistics
  const fetchAdminStats = useCallback(async () => {
    try {
      setLoadingStats(true);

      const response = await api.get("/providers/admin/stats");

      setAdminStats(response.data.stats || response.data);
    } catch (err) {
      console.error("Admin statistics loading error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load dashboard statistics."
      );
    } finally {
      setLoadingStats(false);
    }
  }, []);

  // Fetch booking statistics
  const fetchBookingStats = useCallback(async () => {
    try {
      setLoadingBookingStats(true);

      const response = await api.get("/bookings/admin/stats");

      setBookingStats(response.data.stats || response.data);
    } catch (err) {
      console.error("Booking statistics loading error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load booking statistics."
      );
    } finally {
      setLoadingBookingStats(false);
    }
  }, []);

  // Fetch service categories
  const fetchServices = useCallback(async () => {
    try {
      setLoadingServices(true);

      const response = await api.get("/services");

      const serviceList = Array.isArray(response.data)
        ? response.data
        : response.data.services || [];

      setServices(serviceList);
    } catch (err) {
      console.error("Services loading error:", err);
    } finally {
      setLoadingServices(false);
    }
  }, []);

  // Initial dashboard loading and automatic request refresh
  useEffect(() => {
    fetchPendingProviders();
    fetchServices();
    fetchAdminStats();
    fetchBookingStats();
    fetchSystemRequests(true);

    const intervalId = setInterval(() => {
      fetchSystemRequests(false);
    }, 10000);

    return () => clearInterval(intervalId);
  }, [
    fetchPendingProviders,
    fetchServices,
    fetchAdminStats,
    fetchBookingStats,
    fetchSystemRequests,
  ]);

  // Approve or reject provider
  const handleApproval = async (providerId, status) => {
    let rejectionReason = "";

    if (status === "rejected") {
      rejectionReason = window.prompt(
        "Please enter the reason for rejecting this application:"
      );

      if (rejectionReason === null) return;

      if (!rejectionReason.trim()) {
        setError("A rejection reason is required.");
        return;
      }
    }

    try {
      setProcessingId(providerId);
      setError("");
      setSuccess("");

      const response = await api.patch(
        `/providers/admin/${providerId}/approval`,
        {
          status,
          ...(status === "rejected" && {
            rejectionReason: rejectionReason.trim(),
          }),
        }
      );

      setSuccess(
        response.data.message ||
          `Provider application ${status} successfully.`
      );

      await Promise.all([
        fetchPendingProviders(),
        fetchAdminStats(),
      ]);
    } catch (err) {
      console.error("Provider approval error:", err);

      setError(
        err.response?.data?.message ||
          "Failed to update provider application."
      );
    } finally {
      setProcessingId("");
    }
  };

  // Daily checklist
  const toggleTask = (task) => {
    setCheckedTasks((previous) =>
      previous.includes(task)
        ? previous.filter((item) => item !== task)
        : [...previous, task]
    );
  };

  const activeServices = useMemo(
    () => services.filter((service) => service.isActive !== false),
    [services]
  );

  // System request counts
  const systemRequestCounts = useMemo(() => {
    return {
      total: systemRequests.length,

      active: systemRequests.filter((request) =>
        ["pending", "reviewing", "assigned", "accepted", "on_the_way"].includes(
          request.status
        )
      ).length,

      completed: systemRequests.filter(
        (request) => request.status === "completed"
      ).length,
    };
  }, [systemRequests]);

  // Dynamic chart calculations (legacy bookings)
  const chartData = bookingStats.bookingsByMonth || Array(12).fill(0);

  const chartMax = Math.max(
    5,
    Math.ceil(Math.max(...chartData) / 5) * 5
  );

  const chartPoints = chartData.map((value, index) => ({
    x: (index / 11) * 700,
    y: 170 - (value / chartMax) * 150,
  }));

  const chartLinePath = chartPoints
    .map((point, index) =>
      `${index === 0 ? "M" : "L"}${point.x} ${point.y}`
    )
    .join(" ");

  const chartAreaPath = chartLinePath
    ? `${chartLinePath} L700 190 L0 190 Z`
    : "";

  const maxPointIndex = chartData.indexOf(Math.max(...chartData));

  // Booking status calculations (legacy bookings only)
  const completed = bookingStats.completedBookings || 0;
  const inProgress = bookingStats.inProgressBookings || 0;
  const cancelled = bookingStats.cancelledBookings || 0;
  const rejected = bookingStats.rejectedBookings || 0;

  const statusTotal =
    completed + inProgress + cancelled + rejected;

  const completedPercent = statusTotal
    ? (completed / statusTotal) * 100
    : 0;

  const inProgressPercent = statusTotal
    ? (inProgress / statusTotal) * 100
    : 0;

  const cancelledPercent = statusTotal
    ? (cancelled / statusTotal) * 100
    : 0;

  const rejectedPercent = statusTotal
    ? (rejected / statusTotal) * 100
    : 0;

  const donutStyle = {
    background:
      statusTotal === 0
        ? "#e5eeee"
        : `conic-gradient(
            #087f7b 0% ${completedPercent}%,
            #f59e0b ${completedPercent}% ${completedPercent + inProgressPercent}%,
            #dc3f32 ${completedPercent + inProgressPercent}% ${completedPercent + inProgressPercent + cancelledPercent}%,
            #64748b ${completedPercent + inProgressPercent + cancelledPercent}% 100%
          )`,
  };

  // Dashboard cards
  const stats = [
    {
      icon: "C",
      title: "Total customers",
      value: loadingStats ? "..." : adminStats.totalCustomers,
      description: "Customer accounts",
      color: "mint",
    },
    {
      icon: "P",
      title: "Total providers",
      value: loadingStats ? "..." : adminStats.totalProviders,
      description: "Registered provider accounts",
      color: "yellow",
    },
    {
      icon: "B",
      title: "Total bookings & requests",
      value: loadingBookingStats || loadingSystemRequests
        ? "..."
        : (bookingStats.totalBookings || 0) + systemRequestCounts.total,
      description: "Platform activity",
      color: "blue",
    },
    {
      icon: "✓",
      title: "Completed jobs",
      value: loadingBookingStats || loadingSystemRequests
        ? "..."
        : (bookingStats.completedBookings || 0) + systemRequestCounts.completed,
      description: "Bookings and system requests",
      color: "mint",
    },
    {
      icon: "V",
      title: "Pending verifications",
      value: loadingStats ? "..." : adminStats.pendingProviders,
      description: "Applications awaiting review",
      color: "yellow",
    },
    {
      icon: "S",
      title: "Active service requests",
      value: loadingSystemRequests ? "..." : systemRequestCounts.active,
      description: "System matching workflow",
      color: "blue",
    },
    {
      icon: "R",
      title: "Reported issues",
      value: "—",
      description: "Reviews and disputes",
      color: "pink",
    },
    {
      icon: "₹",
      title: "Platform revenue",
      value: "—",
      description: "Commission earned",
      color: "mint",
    },
  ];

  // Readable service request status
  const getRequestStatusLabel = (status) => {
    const labels = {
      pending: "Pending review",
      reviewing: "Finding another provider",
      assigned: "Waiting for provider",
      accepted: "Accepted",
      on_the_way: "Provider on the way",
      completed: "Completed",
      cancelled: "Cancelled",
    };

    return labels[status] || status;
  };

  // Provider name for assigned requests
  const getRequestProviderName = (request) => {
    if (
      ["assigned", "accepted", "on_the_way", "completed"].includes(
        request.status
      )
    ) {
      return (
        request.assignedProvider?.user?.name ||
        request.assignedProvider?.name ||
        "Provider assigned"
      );
    }

    if (request.status === "reviewing") {
      return "Choose another provider";
    }

    return "Not assigned";
  };

  return (
    <main className="admin-content">
      {/* Page heading */}
      <div className="admin-page-heading" id="overview">
        <div>
          <h1>Platform overview</h1>
          <p>
            Everything you need to keep Nearlink trusted and growing.
          </p>
        </div>

        <select defaultValue="30">
          <option value="30">Last 30 days</option>
          <option value="7">Last 7 days</option>
          <option value="90">Last 90 days</option>
          <option value="365">This year</option>
        </select>
      </div>

      {error && (
        <div className="admin-alert admin-alert-error">
          {error}
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      {success && (
        <div className="admin-alert admin-alert-success">
          {success}
          <button onClick={() => setSuccess("")}>×</button>
        </div>
      )}

      {/* Statistics cards */}
      <section className="admin-stats-grid">
        {stats.map((item) => (
          <article className="admin-stat-card" key={item.title}>
            <div className={`admin-stat-icon ${item.color}`}>
              {item.icon}
            </div>

            <div className="admin-stat-info">
              <span>{item.title}</span>
              <h2>{item.value}</h2>
              <small>{item.description}</small>
            </div>
          </article>
        ))}

        <article className="admin-checklist-summary">
          <h3>Daily checklist</h3>
          <p>
            {checkedTasks.length} of {checklistItems.length} tasks completed today
          </p>
        </article>
      </section>

      {/* Booking charts - legacy bookings only */}
      <section className="admin-chart-grid" id="bookings">
        <article className="admin-panel admin-booking-chart">
          <div className="admin-panel-heading">
            <h2>Bookings this year</h2>
            <span>
              {loadingBookingStats
                ? "Loading analytics..."
                : "Live booking data"}
            </span>
          </div>

          <div className="admin-chart-placeholder">
            <div className="chart-y-labels">
              {[4, 3, 2, 1, 0].map((step) => (
                <span key={step}>
                  {Math.round((chartMax * step) / 4)}
                </span>
              ))}
            </div>

            <div className="admin-line-chart">
              <div className="chart-grid-lines">
                {[1, 2, 3, 4, 5].map((n) => (
                  <span key={n}></span>
                ))}
              </div>

              <svg
                viewBox="0 0 700 190"
                preserveAspectRatio="none"
                className="admin-chart-svg"
              >
                <path d={chartAreaPath} className="chart-area" />
                <path d={chartLinePath} className="chart-line" />

                {chartData.some((value) => value > 0) && (
                  <circle
                    cx={chartPoints[maxPointIndex].x}
                    cy={chartPoints[maxPointIndex].y}
                    r="6"
                    className="chart-point"
                  />
                )}
              </svg>

              <div className="chart-months">
                {months.map((month) => (
                  <span key={month}>{month}</span>
                ))}
              </div>
            </div>
          </div>

          <p className="admin-chart-note">
            Monthly booking count for the current year.
          </p>
        </article>

        <article className="admin-panel admin-booking-status">
          <h2>Booking status</h2>

          <div className="admin-donut-placeholder">
            <div className="admin-donut" style={donutStyle}>
              <div></div>
            </div>
          </div>

          <div className="admin-chart-legend">
            <span>
              Completed <strong>{completed}</strong>
            </span>
            <span>
              In progress <strong>{inProgress}</strong>
            </span>
            <span>
              Cancelled <strong>{cancelled}</strong>
            </span>
            <span>
              Rejected <strong>{rejected}</strong>
            </span>
          </div>

          <p className="admin-chart-note">
            {loadingBookingStats
              ? "Loading booking status..."
              : `Total ${statusTotal} bookings by status.`}
          </p>
        </article>
      </section>

      {/* System Service Requests */}
      <section className="admin-system-requests">
        <div className="admin-system-requests-header">
          <div>
            <h2>System Service Requests</h2>
            <p>
              Review customer requests and assign suitable service providers.
            </p>
          </div>

          <span className="admin-request-count">
            {systemRequests.length} Requests
          </span>
        </div>

        {systemRequestError && (
          <p className="admin-request-error">{systemRequestError}</p>
        )}

        {loadingSystemRequests ? (
          <p className="admin-request-message">
            Loading service requests...
          </p>
        ) : systemRequests.length === 0 ? (
          <p className="admin-request-message">
            No system service requests received yet.
          </p>
        ) : (
          <div className="admin-request-table-wrapper">
            <table className="admin-request-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Service / Problem</th>
                  <th>Preferred Date</th>
                  <th>Address</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Provider</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {systemRequests.map((request) => (
                  <Fragment key={request._id}>
                    <tr>
                      <td>
                        <strong>
                          {request.customer?.name || "Unknown"}
                        </strong>
                        <small>{request.customer?.email || ""}</small>
                        <small>{request.phone}</small>
                      </td>

                      <td>
                        <strong>{request.category}</strong>
                        <small>{request.description}</small>
                      </td>

                      <td>
                        {request.scheduledDate
                          ? new Date(request.scheduledDate).toLocaleString("en-IN")
                          : "—"}
                      </td>

                      <td>{request.address}</td>

                      <td>
                        {request.paymentMethod === "online" ? "Online" : "Cash"}
                      </td>

                      <td>
                        <span
                          className={`admin-request-status ${request.status}`}
                        >
                          {getRequestStatusLabel(request.status)}
                        </span>
                      </td>

                      <td>{getRequestProviderName(request)}</td>

                      <td>
                        {["pending", "reviewing"].includes(request.status) ? (
                          <button
                            className="admin-approve-btn"
                            disabled={
                              loadingMatches ||
                              processingId === request._id
                            }
                            onClick={() => handleFindProviders(request._id)}
                          >
                            Find Providers
                          </button>
                        ) : request.status === "assigned" ? (
                          <span>Waiting for provider</span>
                        ) : request.status === "accepted" ? (
                          <span>Accepted</span>
                        ) : request.status === "on_the_way" ? (
                          <span>Job in progress</span>
                        ) : request.status === "completed" ? (
                          <span>Job completed</span>
                        ) : request.status === "cancelled" ? (
                          <span>Cancelled</span>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                    </tr>

                    {matchingRequestId === request._id && (
                      <tr>
                        <td colSpan="8">
                          <div className="admin-matching-providers">
                            <h3>
                              Matching providers for {request.category}
                            </h3>

                            <p>
                              Customer address: {request.address}
                            </p>

                            {loadingMatches ? (
                              <p>
                                Searching approved and available providers...
                              </p>
                            ) : matchingProviders.length === 0 ? (
                              <p>
                                No eligible providers found for this service.
                              </p>
                            ) : (
                              <>
                                <div className="admin-table-scroll">
                                  <table>
                                    <thead>
                                      <tr>
                                        <th>Select</th>
                                        <th>Provider</th>
                                        <th>Experience</th>
                                        <th>Provider Location</th>
                                        <th>Price</th>
                                      </tr>
                                    </thead>

                                    <tbody>
                                      {matchingProviders.map((provider) => (
                                        <tr key={provider._id}>
                                          <td>
                                            <input
                                              type="radio"
                                              name={`provider-${request._id}`}
                                              checked={
                                                selectedProviders[request._id] ===
                                                provider._id
                                              }
                                              onChange={() =>
                                                setSelectedProviders((previous) => ({
                                                  ...previous,
                                                  [request._id]: provider._id,
                                                }))
                                              }
                                            />
                                          </td>

                                          <td>
                                            <strong>
                                              {provider.user?.name || "Provider"}
                                            </strong>
                                            <small>
                                              {provider.user?.email || ""}
                                            </small>
                                          </td>

                                          <td>
                                            {provider.experience} years
                                          </td>

                                          <td>
                                            {provider.location || "—"}
                                          </td>

                                          <td>
                                            ₹{provider.price ?? "—"}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>

                                <div className="admin-verification-actions">
                                  <button
                                    className="admin-approve-btn"
                                    disabled={
                                      !selectedProviders[request._id] ||
                                      processingId === request._id
                                    }
                                    onClick={() =>
                                      handleAssignProvider(request._id)
                                    }
                                  >
                                    {processingId === request._id
                                      ? "Assigning..."
                                      : "Assign Provider"}
                                  </button>

                                  <button
                                    className="admin-reject-btn"
                                    onClick={() => {
                                      setMatchingRequestId("");
                                      setMatchingProviders([]);
                                    }}
                                  >
                                    Close
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Provider verification */}
      <section
        className="admin-panel admin-verification-panel"
        id="provider-verification"
      >
        <div className="admin-panel-heading">
          <h2>Provider verification</h2>

          <span className="admin-tag">
            {pendingProviders.length} pending applications
          </span>
        </div>

        {loadingProviders ? (
          <p className="admin-empty-message">
            Loading provider applications...
          </p>
        ) : pendingProviders.length === 0 ? (
          <div className="admin-empty-message">
            <strong>No pending applications</strong>
            <p>All provider applications have been reviewed.</p>
          </div>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-verification-table">
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Category</th>
                  <th>Experience</th>
                  <th>Location</th>
                  <th>Price</th>
                  <th>Remarks</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {pendingProviders.map((provider) => (
                  <tr key={provider._id}>
                    <td>
                      <strong>
                        {provider.user?.name || "Unknown"}
                      </strong>
                      <small>
                        {provider.user?.email || "—"}
                      </small>
                    </td>

                    <td>{provider.service?.name || "—"}</td>
                    <td>{provider.experience} years</td>
                    <td>{provider.location || "—"}</td>
                    <td>₹{provider.price}</td>

                    <td>
                      <span className="admin-no-documents">
                        Not submitted
                      </span>
                    </td>

                    <td>
                      <div className="admin-verification-actions">
                        <button
                          className="admin-approve-btn"
                          disabled={processingId === provider._id}
                          onClick={() =>
                            handleApproval(provider._id, "approved")
                          }
                        >
                          {processingId === provider._id
                            ? "Please wait..."
                            : "Approve"}
                        </button>

                        <button
                          className="admin-reject-btn"
                          disabled={processingId === provider._id}
                          onClick={() =>
                            handleApproval(provider._id, "rejected")
                          }
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Reports and revenue */}
      <section className="admin-bottom-grid">
        <article
          className="admin-panel admin-reports-panel"
          id="reviews-and-disputes"
        >
          <div className="admin-panel-heading">
            <h2>Reviews and disputes</h2>
            <span className="admin-tag muted-tag">
              API not connected
            </span>
          </div>

          <div className="admin-placeholder-row">
            <div>
              <strong>Reported reviews</strong>
              <small>
                Review moderation data is not available yet.
              </small>
            </div>

            <span className="admin-status-pill">—</span>
          </div>

          <div className="admin-placeholder-row">
            <div>
              <strong>Customer disputes</strong>
              <small>
                Dispute management API is not available yet.
              </small>
            </div>

            <span className="admin-status-pill warning-pill">—</span>
          </div>
        </article>

        <article
          className="admin-panel admin-revenue-panel"
          id="revenue"
        >
          <h2>Revenue</h2>

          <div className="admin-revenue-item">
            <span>Monthly revenue</span>
            <strong>—</strong>
          </div>

          <div className="admin-revenue-item">
            <span>Commission rate</span>
            <strong>—</strong>
          </div>

          <div className="admin-revenue-item">
            <span>Held in escrow</span>
            <strong>—</strong>
          </div>

          <small className="admin-chart-note">
            Revenue API not connected yet.
          </small>
        </article>
      </section>

      {/* Service categories */}
      <section
        className="admin-panel admin-categories-panel"
        id="categories"
      >
        <div className="admin-panel-heading">
          <h2>Service categories</h2>

          <div className="admin-service-actions">
            <span className="admin-tag">
              {activeServices.length} active services
            </span>

            <Link
              to="/admin/add-service"
              className="admin-add-service-btn"
            >
              + Add Services
            </Link>
          </div>
        </div>

        {loadingServices ? (
          <p className="admin-empty-message">
            Loading categories...
          </p>
        ) : services.length === 0 ? (
          <p className="admin-empty-message">
            No service categories found.
          </p>
        ) : (
          <div className="admin-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Management</th>
                </tr>
              </thead>

              <tbody>
                {services.map((service) => (
                  <tr key={service._id}>
                    <td>{service.name}</td>

                    <td>
                      <span
                        className={`admin-category-status ${
                          service.isActive === false
                            ? "disabled"
                            : "enabled"
                        }`}
                      >
                        {service.isActive === false
                          ? "Disabled"
                          : "Enabled"}
                      </span>
                    </td>

                    <td>
                      <span className="admin-not-available">
                        Management API not connected
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Daily checklist */}
      <section
        className="admin-daily-checklist"
        id="daily-checklist"
      >
        <h2>Daily checklist</h2>

        <div className="admin-checklist-items">
          {checklistItems.map((task) => (
            <label key={task}>
              <input
                type="checkbox"
                checked={checkedTasks.includes(task)}
                onChange={() => toggleTask(task)}
              />

              <span>{task}</span>
            </label>
          ))}
        </div>
      </section>
    </main>
  );
}

export default AdminContent;
