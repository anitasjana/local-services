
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
  const [pendingPayouts, setPendingPayouts] = useState([]);
  const [payoutUpis, setPayoutUpis] = useState({});
  const [payoutReferences, setPayoutReferences] = useState({});
  const [loadingPayouts, setLoadingPayouts] = useState(true);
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

  const handleDemoProviderPayout = async (request) => {
    const amount = Number(request.billing?.providerAmount || 0);
    if (amount <= 0) {
      setSystemRequestError("Provider payout amount is invalid.");
      return;
    }
    if (!window.confirm(`Simulate a payout of ₹${amount.toFixed(2)}? This is DEMO ONLY. No money will be transferred.`)) return;
    try {
      setProcessingId(request._id);
      setSystemRequestError("");
      setSuccess("");
      const response = await api.post(`/payments/service-request/${request._id}/provider-payout/demo`);
      setSuccess(response.data.message || "Demo payout recorded. No actual transfer was made.");
      await Promise.all([fetchPendingPayouts(), fetchSystemRequests()]);
    } catch (err) {
      setSystemRequestError(err.response?.data?.message || "Unable to record demo payout.");
    } finally {
      setProcessingId("");
    }
  };

  const handleProviderPayout = async (request) => {
    const upiId = String(payoutUpis[request._id] || request.assignedProvider?.payoutUpiId || request.providerPayoutUpiId || "").trim();
    if (!upiId) {
      setSystemRequestError("Enter the provider's UPI ID before initiating payout.");
      return;
    }
    const amount = Number(request.billing?.providerAmount || 0);
    if (amount <= 0) {
      setSystemRequestError("Provider payout amount is invalid.");
      return;
    }
    if (!window.confirm(`Initiate RazorpayX Test Mode payout of ₹${amount.toFixed(2)} to ${upiId}?`)) return;
    try {
      setProcessingId(request._id);
      setSystemRequestError("");
      setSuccess("");
      const response = await api.post(`/payments/service-request/${request._id}/provider-payout/initiate`, { upiId });
      setSuccess(response.data.message || "Payout request sent to RazorpayX.");
      await Promise.all([fetchPendingPayouts(), fetchSystemRequests()]);
    } catch (err) {
      console.error("Provider payout initiation error:", err);
      setSystemRequestError(err.response?.data?.message || "Unable to initiate RazorpayX payout.");
      await fetchPendingPayouts();
    } finally {
      setProcessingId("");
    }
  };

  const handleSaveProviderUpi = async (request) => {
    const upiId = String(payoutUpis[request._id] ?? request.assignedProvider?.payoutUpiId ?? request.providerPayoutUpiId ?? "").trim();
    const profileId = request.assignedProvider?._id;
    if (!profileId) { setSystemRequestError("Assigned provider profile is unavailable."); return; }
    if (!/^[\w.\-]{2,}@[\w]{2,}$/.test(upiId)) { setSystemRequestError("Enter a valid provider UPI ID first."); return; }
    try {
      setProcessingId(request._id); setSystemRequestError(""); setSuccess("");
      const response = await api.patch(`/providers/admin/${profileId}/payout-upi`, { payoutUpiId: upiId });
      setSuccess(response.data.message || "Provider UPI ID saved.");
      setPayoutUpis((prev) => ({ ...prev, [request._id]: upiId }));
      await Promise.all([fetchPendingPayouts(), fetchSystemRequests()]);
    } catch (err) {
      setSystemRequestError(err.response?.data?.message || "Unable to save provider UPI ID.");
    } finally { setProcessingId(""); }
  };

  const handleManualProviderPayout = async (request) => {
    const upiId = String(payoutUpis[request._id] || request.assignedProvider?.payoutUpiId || request.providerPayoutUpiId || "").trim();
    const transferReference = String(payoutReferences[request._id] || "").trim();
    const amount = Number(request.billing?.providerAmount || 0);
    if (!upiId) { setSystemRequestError("Enter the provider's UPI ID."); return; }
    if (!transferReference) { setSystemRequestError("Enter the UPI transaction reference after transferring the money."); return; }
    if (amount <= 0) { setSystemRequestError("Provider payout amount is invalid."); return; }
    if (!window.confirm(`Confirm that you transferred ₹${amount.toFixed(2)} to ${upiId}? This will mark the provider as PAID.`)) return;
    try {
      setProcessingId(request._id); setSystemRequestError(""); setSuccess("");
      const response = await api.post(`/payments/service-request/${request._id}/provider-payout/manual-confirm`, { upiId, transferReference });
      setSuccess(response.data.message || "Manual provider transfer recorded.");
      setPayoutReferences((prev) => ({ ...prev, [request._id]: "" }));
      await Promise.all([fetchPendingPayouts(), fetchSystemRequests()]);
    } catch (err) {
      console.error("Manual provider payout confirmation error:", err);
      setSystemRequestError(err.response?.data?.message || "Could not record manual provider payout.");
    } finally { setProcessingId(""); }
  };

  const handleSyncProviderPayout = async (request) => {
    try {
      setProcessingId(request._id);
      setSystemRequestError("");
      setSuccess("");
      const response = await api.post(`/payments/service-request/${request._id}/provider-payout/sync`);
      setSuccess(response.data.message || "Payout status synced.");
      await Promise.all([fetchPendingPayouts(), fetchSystemRequests()]);
    } catch (err) {
      setSystemRequestError(err.response?.data?.message || "Unable to sync payout status.");
    } finally {
      setProcessingId("");
    }
  };

  // Fetch provider payouts waiting for admin transfer
const fetchPendingPayouts = useCallback(async (showLoading = false) => {
  try {
    if (showLoading) {
      setLoadingPayouts(true);
    }

    const response = await api.get("/payments/provider-payouts");

    setPendingPayouts(response.data.requests || []);
  } catch (err) {
    console.error("Pending payouts loading error:", err);

    setSystemRequestError(
      err.response?.data?.message ||
        "Unable to load pending provider payouts."
    );
  } finally {
    if (showLoading) {
      setLoadingPayouts(false);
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
    fetchPendingPayouts(true);

    const intervalId = setInterval(() => {
      fetchSystemRequests(false);
      fetchPendingPayouts(false);
    }, 10000);

    return () => clearInterval(intervalId);
  }, [
    fetchPendingProviders,
    fetchServices,
    fetchAdminStats,
    fetchBookingStats,
    fetchSystemRequests,
    fetchPendingPayouts,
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

  // Verify provider platform commission payment
  const handleVerifyCommission = async (requestId) => {
    const confirmVerify = window.confirm(
      "Have you verified the provider's UPI transaction? Confirm commission payment?"
    );

    if (!confirmVerify) return;

    try {
      setProcessingId(requestId);
      setSystemRequestError("");
      setSuccess("");

      const response = await api.patch(
        `/service-requests/${requestId}/payment/commission-verify`,
        {}
      );

      setSuccess(
        response.data.message ||
          "Platform commission verified successfully."
      );

      await fetchSystemRequests();
    } catch (err) {
      console.error("Commission verification error:", err);

      setSystemRequestError(
        err.response?.data?.message ||
          "Unable to verify commission payment."
      );
    } finally {
      setProcessingId("");
    }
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
                  <th>Platform Commission</th>
                  <th>Provider Payout</th>
                  <th>Status</th>
                  <th>Provider</th>
                  <th>Action</th>
                  {/* <th>Platform Commission</th>
                  <th>Provider Payout</th> */}
                </tr>
              </thead>

              <tbody>
                {systemRequests.map((request) => (
                  <Fragment key={request._id}>
                    <tr>
                      {/* Customer */}
                      <td>
                        <strong>
                          {request.customer?.name || "Unknown"}
                        </strong>
                        <small>{request.customer?.email || ""}</small>
                        <small>{request.phone}</small>
                      </td>

                      {/* Service / Problem */}
                      <td>
                        <strong>{request.category}</strong>
                        <small>{request.description}</small>
                      </td>

                      {/* Preferred Date */}
                      <td>
                        {request.scheduledDate
                          ? new Date(request.scheduledDate).toLocaleString("en-IN")
                          : "—"}
                      </td>

                      {/* Address */}
                      <td>{request.address}</td>

                      {/* Payment Details */}
                      <td>
                        <div>
                          <strong>
                            {request.paymentMethod === "online"
                              ? "Online"
                              : "Cash"}
                          </strong>

                          <br />

                          {request.billing?.billStatus === "paid" ? (
                            <span className="status-pill">
                              CUSTOMER PAID
                            </span>
                          ) : request.billing?.billStatus ===
                            "pending_customer_confirmation" ? (
                            <span className="status-pill warning">
                              PAYMENT PENDING
                            </span>
                          ) : request.billing?.billStatus ===
                            "pending_cash_confirmation" ? (
                            <span className="status-pill warning">
                              CASH CONFIRMATION PENDING
                            </span>
                          ) : (
                            <span className="status-pill warning">
                              NOT GENERATED
                            </span>
                          )}

                          {request.billing?.totalAmount != null && (
                            <div>
                              <strong>
                                ₹
                                {Number(
                                  request.billing.totalAmount
                                ).toFixed(2)}
                              </strong>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Platform Commission */}
                      <td>
                        <div>
                          <strong>
                            ₹
                            {Number(
                              request.billing?.commissionAmount || 0
                            ).toFixed(2)}
                          </strong>

                          <br />

                          {request.paymentMethod === "cash" &&
                          request.billing?.billStatus === "paid" ? (
                            <>
                              {request.platformCommissionStatus ===
                                "pending" && (
                                <span className="status-pill warning">
                                  DUE FROM PROVIDER
                                </span>
                              )}

                              {request.platformCommissionStatus ===
                                "submitted" && (
                                <span className="status-pill warning">
                                  SUBMITTED · VERIFY
                                </span>
                              )}

                              {request.platformCommissionStatus ===
                                "verified" && (
                                <span className="status-pill">
                                  VERIFIED
                                </span>
                              )}
                            </>
                          ) : request.paymentMethod === "online" &&
                            request.billing?.billStatus === "paid" ? (
                            <span className="status-pill">
                              PLATFORM COMMISSION RETAINED
                            </span>
                          ) : (
                            <span className="status-pill warning">
                              NOT DUE
                            </span>
                          )}

                          {request.platformCommissionReference && (
                            <small>
                              Ref: {request.platformCommissionReference}
                            </small>
                          )}
                        </div>
                      </td>

                                            {/* Provider Payout */}
                      <td>
                        {request.paymentMethod === "online" &&
                        request.billing?.billStatus === "paid" ? (
                          <>
                            {request.providerPayoutStatus ===
                            "settled" ? (
                              <span className="status-pill">
                                PAID · SETTLED
                              </span>
                            ) : ["pending", "queued", "processing"].includes(request.providerPayoutStatus) ? (
                              <span className="status-pill warning">
                                {request.providerPayoutStatus === "queued" ? "PAYOUT QUEUED" : request.providerPayoutStatus === "processing" ? "PAYOUT PROCESSING" : "PROVIDER DUE"}
                              </span>
                            ) : ["failed", "reversed"].includes(request.providerPayoutStatus) ? (
                              <span className="status-pill warning">PAYOUT {request.providerPayoutStatus.toUpperCase()}</span>
                            ) : (
                              <span className="status-pill">NOT DUE</span>
                            )}

                            {request.providerPayoutReference && (
                              <small>
                                UTR: {request.providerPayoutReference}
                              </small>
                            )}

                            {request.providerPaidAt && (
                              <small>
                                Paid:{" "}
                                {new Date(
                                  request.providerPaidAt
                                ).toLocaleDateString("en-IN")}
                              </small>
                            )}
                            {request.providerPayoutStatus !== "settled" && Number(request.billing?.providerAmount || 0) > 0 && (
                              <div className="admin-verification-actions" style={{ display: "grid", gap: 6, marginTop: 8 }}>
                                <input
                                  type="text"
                                  aria-label={`Provider UPI ID for request ${request._id}`}
                                  placeholder="Provider UPI ID (e.g. name@upi)"
                                  value={payoutUpis[request._id] ?? request.assignedProvider?.payoutUpiId ?? request.providerPayoutUpiId ?? ""}
                                  onChange={(e) => setPayoutUpis((prev) => ({ ...prev, [request._id]: e.target.value }))}
                                  style={{ minWidth: 150, padding: "7px", border: "1px solid #ccd4df", borderRadius: 6 }}
                                />
                                <button className="admin-reject-btn" disabled={processingId === request._id} onClick={() => handleSaveProviderUpi(request)}>
                                  {processingId === request._id ? "Saving..." : "Save UPI ID"}
                                </button>
                                {(["not_due", "pending", "failed", "reversed"].includes(request.providerPayoutStatus || "not_due")) && (
                                  <button className="admin-approve-btn" disabled={processingId === request._id} onClick={() => handleDemoProviderPayout(request)}>
                                    {processingId === request._id ? "Sending..." : (request.providerPayoutStatus === "failed" || request.providerPayoutStatus === "reversed" ? "Retry Demo Payout" : "Demo Pay Provider")}
                                  </button>
                                )}
                                {request.providerRazorpayPayoutId && (
                                  <button className="admin-reject-btn" disabled={processingId === request._id} onClick={() => handleSyncProviderPayout(request)}>
                                    {processingId === request._id ? "Syncing..." : "Verify / Sync"}
                                  </button>
                                )}
                              </div>
                            )}
                          </>
                        ) : (
                          <span>—</span>
                        )}
                      </td>

                      {/* Request Status */}
                      <td>
                        <span
                          className={`admin-request-status ${request.status}`}
                        >
                          {request.billing?.billStatus === "paid" &&
                          request.paymentMethod === "cash" &&
                          request.platformCommissionStatus === "pending"
                            ? "Completed · Commission Due"

                            : request.billing?.billStatus === "paid" &&
                              request.paymentMethod === "cash" &&
                              request.platformCommissionStatus === "submitted"
                            ? "Commission Verification Pending"

                            : request.billing?.billStatus === "paid" &&
                              request.paymentMethod === "cash" &&
                              request.platformCommissionStatus === "verified"
                            ? "Completed · Commission Verified"

                            : request.billing?.billStatus === "paid" &&
                              request.paymentMethod === "online"
                            ? "Completed · Paid"

                            : request.status === "completed" &&
                              request.billing?.billStatus ===
                                "pending_customer_confirmation"
                            ? "Completed · Payment Pending"

                            : request.status === "completed" &&
                              request.billing?.billStatus ===
                                "pending_cash_confirmation"
                            ? "Completed · Cash Confirmation Pending"

                            : getRequestStatusLabel(request.status)}
                        </span>
                      </td>

                      {/* Provider */}
                      <td>
                        {getRequestProviderName(request)}
                      </td>

                      {/* Admin Actions */}
                      <td>
                        <div className="admin-verification-actions">

                          {/* Find Providers */}
                          {["pending", "reviewing"].includes(
                            request.status
                          ) && (
                            <button
                              className="admin-approve-btn"
                              disabled={
                                loadingMatches ||
                                processingId === request._id
                              }
                              onClick={() =>
                                handleFindProviders(request._id)
                              }
                            >
                              Find Providers
                            </button>
                          )}

                          {/* Verify Cash Commission */}
                          {request.platformCommissionStatus ===
                            "submitted" && (
                            <button
                              className="admin-approve-btn"
                              disabled={
                                processingId === request._id
                              }
                              onClick={() =>
                                handleVerifyCommission(request._id)
                              }
                            >
                              {processingId === request._id
                                ? "Verifying..."
                                : "Verify Commission"}
                            </button>
                          )}

                          {/* Commission Verified */}
                          {request.platformCommissionStatus ===
                            "verified" && (
                            <span className="status-pill">
                              Verified
                            </span>
                          )}

                          {/* Other request statuses */}
                          {request.status === "assigned" && (
                            <span>Waiting for provider</span>
                          )}

                          {request.status === "accepted" && (
                            <span>Accepted</span>
                          )}

                          {request.status === "on_the_way" && (
                            <span>Job in progress</span>
                          )}

                          {request.status === "completed" &&
                            request.platformCommissionStatus ===
                              "pending" && (
                            <span className="status-pill warning">
                              Commission Due
                            </span>
                          )}

                          {request.status === "completed" &&
                            request.platformCommissionStatus !==
                              "pending" &&
                            request.platformCommissionStatus !==
                              "submitted" &&
                            request.platformCommissionStatus !==
                              "verified" && (
                            <span>Job completed</span>
                          )}

                          {request.status === "cancelled" && (
                            <span>Cancelled</span>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* Matching Providers Expanded Row */}
                    {matchingRequestId === request._id && (
                      <tr>
                        <td colSpan="10">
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
                                      {matchingProviders.map(
                                        (provider) => (
                                          <tr key={provider._id}>
                                            <td>
                                              <input
                                                type="radio"
                                                name={`provider-${request._id}`}
                                                checked={
                                                  selectedProviders[
                                                    request._id
                                                  ] === provider._id
                                                }
                                                onChange={() =>
                                                  setSelectedProviders(
                                                    (previous) => ({
                                                      ...previous,
                                                      [request._id]:
                                                        provider._id,
                                                    })
                                                  )
                                                }
                                              />
                                            </td>

                                            <td>
                                              <strong>
                                                {provider.user?.name ||
                                                  "Provider"}
                                              </strong>

                                              <small>
                                                {provider.user?.email ||
                                                  ""}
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
                                        )
                                      )}
                                    </tbody>
                                  </table>
                                </div>

                               <div className="admin-verification-actions">

                                {/* Pay Provider Button */}
                                {request.paymentMethod === "online" &&
                                  request.billing?.billStatus === "paid" &&
                                  request.providerPayoutStatus === "pending" && (
                                    <button
                                      className="admin-approve-btn"
                                      disabled={processingId === request._id}
                                      onClick={() => handleDemoProviderPayout(request)}
                                    >
                                      {processingId === request._id
                                        ? "Processing..."
                                        : "Demo Pay Provider"}
                                    </button>
                                  )}

                                {/* Provider Payment Completed */}
                                {request.providerPayoutMode === "demo" ? (
                                  <span className="status-pill warning">
                                    Demo payout recorded — not transferred
                                  </span>
                                ) : request.providerPayoutStatus === "settled" ? (
                                  <span className="status-pill">
                                    Provider Paid
                                  </span>
                                ) : null}

                                <button
                                  className="admin-approve-btn"
                                  disabled={
                                    !selectedProviders[request._id] ||
                                    processingId === request._id
                                  }
                                  onClick={() => handleAssignProvider(request._id)}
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

      {/* Provider Payouts */}
      <section className="admin-system-requests">
        <div className="admin-system-requests-header">
          <div>
            <h2>Provider Payouts</h2>
            <p>Customer online payment is collected by Nearlink. Use Demo Payout for testing (no money moves), RazorpayX if activated, or transfer manually and confirm the transaction reference.</p>
          </div>
          <span className="admin-request-count">{pendingPayouts.length} Payouts</span>
        </div>
        {loadingPayouts ? <p className="admin-request-message">Loading provider payouts...</p> : pendingPayouts.length === 0 ? <p className="admin-request-message">No provider payouts waiting for action.</p> : (
          <div className="admin-request-table-wrapper">
            <table className="admin-request-table">
              <thead><tr><th>Provider</th><th>Customer</th><th>Service</th><th>Customer Paid</th><th>Commission</th><th>Provider Payable</th><th>UPI ID</th><th>Payout Status</th><th>Action</th></tr></thead>
              <tbody>{pendingPayouts.map((request) => {
                const payoutStatus = request.providerPayoutStatus || "pending";
                const activePayout = ["queued", "processing", "pending"].includes(payoutStatus) && request.providerRazorpayPayoutId;
                const canPay = (["pending", "failed", "reversed"].includes(payoutStatus) && !activePayout) || (payoutStatus === "processing" && !request.providerRazorpayPayoutId);
                return <tr key={request._id}>
                  <td><strong>{request.assignedProvider?.user?.name || "Provider"}</strong><small>{request.assignedProvider?.user?.email || ""}</small><small>{request.assignedProvider?.user?.phone || ""}</small></td>
                  <td><strong>{request.customer?.name || "Customer"}</strong><small>{request.customer?.email || ""}</small></td>
                  <td><strong>{request.category}</strong><small>#{String(request._id).slice(-6).toUpperCase()}</small></td>
                  <td>₹{Number(request.billing?.totalAmount || 0).toFixed(2)}</td>
                  <td>₹{Number(request.billing?.commissionAmount || 0).toFixed(2)}</td>
                  <td><strong>₹{Number(request.billing?.providerAmount || 0).toFixed(2)}</strong></td>
                  <td><input aria-label="Provider UPI ID" type="text" placeholder="provider@upi" value={payoutUpis[request._id] ?? request.assignedProvider?.payoutUpiId ?? request.providerPayoutUpiId ?? ""} onChange={(e) => setPayoutUpis((prev) => ({ ...prev, [request._id]: e.target.value }))} style={{ minWidth: 145, padding: "8px", border: "1px solid #ccd4df", borderRadius: 6 }} /></td>
                  <td><span className={`status-pill ${payoutStatus === "settled" ? "" : "warning"}`}>{request.providerPayoutMode === "demo" ? "DEMO — NOT TRANSFERRED" : payoutStatus === "settled" ? "PAID" : payoutStatus.toUpperCase()}</span>{request.providerRazorpayPayoutId && <small>{request.providerRazorpayPayoutId}</small>}{request.providerPayoutStatusDetails && <small>{request.providerPayoutStatusDetails}</small>}</td>
                  <td><div className="admin-verification-actions" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {request.providerPayoutStatus !== "settled" && <button className="admin-approve-btn" disabled={processingId === request._id} onClick={() => handleSaveProviderUpi(request)}>{processingId === request._id ? "Saving..." : "Save UPI ID"}</button>}
                    {canPay && <button className="admin-reject-btn" disabled={processingId === request._id} onClick={() => handleProviderPayout(request)}>{processingId === request._id ? "Sending..." : "RazorpayX Auto Payout"}</button>}
                    {canPay && <button className="admin-approve-btn" disabled={processingId === request._id} onClick={() => handleDemoProviderPayout(request)}>{processingId === request._id ? "Saving..." : "Demo Payout (No Transfer)"}</button>}
                    {request.providerRazorpayPayoutId && <button className="admin-reject-btn" disabled={processingId === request._id} onClick={() => handleSyncProviderPayout(request)}>{processingId === request._id ? "Syncing..." : "Verify / Sync"}</button>}
                    {payoutStatus !== "settled" && Number(request.billing?.providerAmount || 0) > 0 && <div style={{ display: "grid", gap: 5, minWidth: 190 }}>
                      <a href={`upi://pay?pa=${encodeURIComponent(payoutUpis[request._id] ?? request.assignedProvider?.payoutUpiId ?? request.providerPayoutUpiId ?? "")}&pn=${encodeURIComponent(request.assignedProvider?.user?.name || "Nearlink Provider")}&am=${Number(request.billing?.providerAmount || 0).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Nearlink payout ${String(request._id).slice(-6)}`)}`} style={{ display: "inline-block", padding: "7px 10px", borderRadius: 6, background: "#eef4ff", textAlign: "center" }} onClick={(e) => { if (!(payoutUpis[request._id] ?? request.assignedProvider?.payoutUpiId ?? request.providerPayoutUpiId ?? "").trim()) { e.preventDefault(); setSystemRequestError("Enter provider UPI ID before opening UPI payment."); } }}>Open UPI payment</a>
                      <input aria-label="UPI transfer reference" placeholder="UPI transaction ID / reference" value={payoutReferences[request._id] || ""} onChange={(e) => setPayoutReferences((prev) => ({ ...prev, [request._id]: e.target.value }))} style={{ padding: "7px", border: "1px solid #ccd4df", borderRadius: 6 }} />
                      <button className="admin-approve-btn" disabled={processingId === request._id} onClick={() => handleManualProviderPayout(request)}>{processingId === request._id ? "Saving..." : "Confirm Manual Transfer"}</button>
                    </div>}
                  </div></td>
                </tr>;
              })}</tbody>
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
