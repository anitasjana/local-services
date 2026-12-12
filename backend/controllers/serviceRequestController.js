
const mongoose = require("mongoose");

const ServiceRequest = require("../models/ServiceRequest");
const Service = require("../models/Service");
const ProviderProfile = require("../models/ProviderProfile");

// ================= HELPERS =================

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const getProviderForUser = (userId) =>
  ProviderProfile.findOne({
    user: userId,
    approvalStatus: "approved",
  });

const populateRequest = async (request) => {
  await request.populate([
    { path: "customer", select: "name email phone" },
    {
      path: "assignedProvider",
      populate: [
        { path: "user", select: "name email phone" },
        { path: "service", select: "name slug" },
      ],
    },
  ]);

  return request;
};

const validateCoordinates = (latitude, longitude) =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  latitude >= -90 &&
  latitude <= 90 &&
  longitude >= -180 &&
  longitude <= 180;

const calculateDistanceKm = (pointA, pointB) => {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371;

  const latDiff = toRadians(pointB.latitude - pointA.latitude);
  const lngDiff = toRadians(pointB.longitude - pointA.longitude);

  const a =
    Math.sin(latDiff / 2) ** 2 +
    Math.cos(toRadians(pointA.latitude)) *
      Math.cos(toRadians(pointB.latitude)) *
      Math.sin(lngDiff / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const calculateRouteDistance = (points) => {
  if (!Array.isArray(points) || points.length < 2) return 0;

  let distance = 0;

  for (let i = 1; i < points.length; i++) {
    distance += calculateDistanceKm(points[i - 1], points[i]);
  }

  return distance;
};

// ================= CUSTOMER =================

// Create service request
const createServiceRequest = async (req, res) => {
  try {
    const {
      category,
      description,
      address,
      date,
      time,
      phone,
      location,
      paymentMethod,
    } = req.body;

    if (
      !category?.trim() ||
      !description?.trim() ||
      !address?.trim() ||
      !date ||
      !time ||
      !phone?.trim()
    ) {
      return res.status(400).json({
        message: "Please complete all required fields.",
      });
    }

    if (!/^[0-9]{10}$/.test(phone.trim())) {
      return res.status(400).json({
        message: "Please enter a valid 10-digit phone number.",
      });
    }

    const selectedPaymentMethod = paymentMethod || "online";

    if (!["cash", "online"].includes(selectedPaymentMethod)) {
      return res.status(400).json({
        message: "Invalid payment method.",
      });
    }

    const scheduledDate = new Date(`${date}T${time}`);

    if (Number.isNaN(scheduledDate.getTime())) {
      return res.status(400).json({
        message: "Invalid preferred date or time.",
      });
    }

    let savedLocation;

    if (location?.latitude != null && location?.longitude != null) {
      const latitude = Number(location.latitude);
      const longitude = Number(location.longitude);

      if (!validateCoordinates(latitude, longitude)) {
        return res.status(400).json({
          message: "Invalid location coordinates.",
        });
      }

      savedLocation = { latitude, longitude };
    }

    const request = await ServiceRequest.create({
      customer: req.user._id,
      category: category.trim(),
      description: description.trim(),
      address: address.trim(),
      scheduledDate,
      phone: phone.trim(),
      location: savedLocation,
      paymentMethod: selectedPaymentMethod,
    });

    return res.status(201).json({
      message: "Service request submitted successfully.",
      request,
    });
  } catch (error) {
    console.error("Create service request error:", error);

    return res.status(500).json({
      message: "Failed to submit service request.",
    });
  }
};

// Customer's own requests
const getMyServiceRequests = async (req, res) => {
  try {
    const requests = await ServiceRequest.find({
      customer: req.user._id,
    })
      .populate({
        path: "assignedProvider",
        populate: [
          { path: "user", select: "name email phone" },
          { path: "service", select: "name slug" },
        ],
      })
      .sort({ createdAt: -1 });

    return res.status(200).json({ requests });
  } catch (error) {
    console.error("Get customer requests error:", error);

    return res.status(500).json({
      message: "Failed to load your service requests.",
    });
  }
};

// ================= ADMIN =================

// Admin views all requests
const getAdminServiceRequests = async (req, res) => {
  try {
    const requests = await ServiceRequest.find()
      .populate("customer", "name email phone")
      .populate({
        path: "assignedProvider",
        populate: [
          { path: "user", select: "name email phone" },
          { path: "service", select: "name slug" },
        ],
      })
      .sort({ createdAt: -1 });

    return res.status(200).json({
      count: requests.length,
      requests,
    });
  } catch (error) {
    console.error("Get admin service requests error:", error);

    return res.status(500).json({
      message: "Failed to fetch service requests.",
    });
  }
};

// Find matching providers
const findMatchingProviders = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid request ID." });
    }

    const request = await ServiceRequest.findById(id);

    if (!request) {
      return res.status(404).json({ message: "Service request not found." });
    }

    if (
      ["accepted", "on_the_way", "completed", "cancelled"].includes(
        request.status
      )
    ) {
      return res.status(400).json({
        message: "This request can no longer be assigned.",
      });
    }

    const normalizedCategory = request.category.trim();

    const escapedCategory = normalizedCategory.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );

    const service = await Service.findOne({
      isActive: true,
      $or: [
        {
          name: {
            $regex: `^${escapedCategory}$`,
            $options: "i",
          },
        },
        {
          slug: normalizedCategory.toLowerCase().replace(/\s+/g, "-"),
        },
      ],
    });

    if (!service) {
      return res.status(200).json({
        count: 0,
        providers: [],
        message: "No active service category matches this request.",
      });
    }

    const alreadyTried = (request.assignmentAttempts || []).map(
      (attempt) => attempt.provider
    );

    const providers = await ProviderProfile.find({
      service: service._id,
      approvalStatus: "approved",
      isAvailable: true,
      _id: { $nin: alreadyTried },
    })
      .populate("user", "name email phone")
      .populate("service", "name slug");

    const getLocationMatchScore = (customerAddress, providerLocation) => {
      const customerWords = new Set(
        (customerAddress || "")
          .toLowerCase()
          .split(/[\s,]+/)
          .filter((word) => word.length > 2)
      );

      return (providerLocation || "")
        .toLowerCase()
        .split(/[\s,]+/)
        .filter((word) => word.length > 2)
        .filter((word) => !/^\d+$/.test(word))
        .filter((word) => customerWords.has(word)).length;
    };

    providers.sort((a, b) => {
      const scoreA = getLocationMatchScore(request.address, a.location);
      const scoreB = getLocationMatchScore(request.address, b.location);

      if (scoreA !== scoreB) return scoreB - scoreA;

      if (a.experience !== b.experience) {
        return (b.experience || 0) - (a.experience || 0);
      }

      return (a.price || 0) - (b.price || 0);
    });

    return res.status(200).json({
      count: providers.length,
      providers,
    });
  } catch (error) {
    console.error("Find matching providers error:", error);

    return res.status(500).json({
      message: "Failed to find matching providers.",
    });
  }
};

// Admin assigns provider
const assignProvider = async (req, res) => {
  try {
    const { id } = req.params;
    const { providerId } = req.body;

    if (!isValidId(id) || !isValidId(providerId)) {
      return res.status(400).json({
        message: "Invalid request or provider ID.",
      });
    }

    const request = await ServiceRequest.findById(id);

    if (!request) {
      return res.status(404).json({
        message: "Service request not found.",
      });
    }

    if (
      ["accepted", "on_the_way", "completed", "cancelled"].includes(
        request.status
      )
    ) {
      return res.status(400).json({
        message: "This request cannot be reassigned.",
      });
    }

    const alreadyTried = (request.assignmentAttempts || []).some(
      (attempt) => attempt.provider.toString() === providerId
    );

    if (alreadyTried) {
      return res.status(400).json({
        message: "This provider has already received this request.",
      });
    }

    const provider = await ProviderProfile.findOne({
      _id: providerId,
      approvalStatus: "approved",
      isAvailable: true,
    }).populate("service", "name slug");

    if (!provider) {
      return res.status(404).json({
        message: "Provider is not approved or currently available.",
      });
    }

    const normalizedCategory = request.category.trim().toLowerCase();
    const providerServiceName = provider.service?.name?.trim().toLowerCase();
    const normalizedSlug = normalizedCategory.replace(/\s+/g, "-");

    if (
      normalizedCategory !== providerServiceName &&
      normalizedSlug !== provider.service?.slug
    ) {
      return res.status(400).json({
        message: "Selected provider does not match this service category.",
      });
    }

    request.assignedProvider = provider._id;
    request.status = "assigned";

    request.assignmentAttempts.push({
      provider: provider._id,
      response: "pending",
      assignedAt: new Date(),
    });

    await request.save();
    await populateRequest(request);

    return res.status(200).json({
      message: "Provider assigned successfully.",
      request,
    });
  } catch (error) {
    console.error("Assign provider error:", error);

    return res.status(500).json({
      message: "Failed to assign provider.",
    });
  }
};

// ================= PROVIDER =================

// Provider's assigned requests
const getProviderServiceRequests = async (req, res) => {
  try {
    const provider = await getProviderForUser(req.user._id);

    if (!provider) {
      return res.status(404).json({
        message: "Approved provider profile not found.",
      });
    }

    const requests = await ServiceRequest.find({
      assignedProvider: provider._id,
      status: {
        $in: ["assigned", "accepted", "on_the_way", "completed"],
      },
    })
      .populate("customer", "name email phone")
      .populate({
        path: "assignedProvider",
        populate: [
          { path: "user", select: "name email phone" },
          { path: "service", select: "name slug" },
        ],
      })
      .sort({ updatedAt: -1 });

    return res.status(200).json({
      count: requests.length,
      requests,
    });
  } catch (error) {
    console.error("Get provider requests error:", error);

    return res.status(500).json({
      message: "Failed to load assigned service requests.",
    });
  }
};

// Provider views one job
const getProviderServiceRequest = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid request ID." });
    }

    const provider = await getProviderForUser(req.user._id);

    if (!provider) {
      return res.status(404).json({
        message: "Approved provider profile not found.",
      });
    }

    const request = await ServiceRequest.findOne({
      _id: id,
      assignedProvider: provider._id,
    })
      .populate("customer", "name email phone")
      .populate({
        path: "assignedProvider",
        populate: { path: "service", select: "name slug" },
      });

    if (!request) {
      return res.status(404).json({
        message: "This job request is not assigned to you.",
      });
    }

    return res.status(200).json({ request });
  } catch (error) {
    console.error("Get provider request error:", error);

    return res.status(500).json({
      message: "Failed to load job request.",
    });
  }
};

// Provider accepts/rejects
const respondToServiceRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { response, rejectionReason } = req.body;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid request ID." });
    }

    if (!["accepted", "rejected"].includes(response)) {
      return res.status(400).json({
        message: "Response must be accepted or rejected.",
      });
    }

    const provider = await getProviderForUser(req.user._id);

    if (!provider) {
      return res.status(404).json({
        message: "Approved provider profile not found.",
      });
    }

    const request = await ServiceRequest.findOne({
      _id: id,
      assignedProvider: provider._id,
      status: "assigned",
    });

    if (!request) {
      return res.status(404).json({
        message: "No pending job request was found for you.",
      });
    }

    const attempt = (request.assignmentAttempts || [])
      .slice()
      .reverse()
      .find(
        (item) => item.provider.toString() === provider._id.toString()
      );

    if (!attempt || attempt.response !== "pending") {
      return res.status(400).json({
        message: "You have already responded to this request.",
      });
    }

    attempt.response = response;
    attempt.respondedAt = new Date();

    if (response === "rejected") {
      attempt.rejectionReason = (rejectionReason || "").trim();
      request.assignedProvider = null;
      request.status = "reviewing";
    } else {
      request.status = "accepted";
    }

    await request.save();
    await populateRequest(request);

    return res.status(200).json({
      message:
        response === "accepted"
          ? "Job request accepted successfully."
          : "Request returned to admin for reassignment.",
      request,
    });
  } catch (error) {
    console.error("Provider response error:", error);

    return res.status(500).json({
      message: "Failed to submit your response.",
    });
  }
};

// ================= JOURNEY =================

// Provider starts journey
const startJourney = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid request ID." });
    }

    const provider = await getProviderForUser(req.user._id);

    if (!provider) {
      return res.status(404).json({
        message: "Approved provider profile not found.",
      });
    }

    const request = await ServiceRequest.findOne({
      _id: id,
      assignedProvider: provider._id,
    });

    if (!request) {
      return res.status(404).json({
        message: "This request is not assigned to you.",
      });
    }

    if (request.status !== "accepted") {
      return res.status(400).json({
        message: "Only accepted jobs can start a journey.",
      });
    }

    if (request.journey?.startedAt) {
      return res.status(400).json({
        message: "Journey has already started.",
      });
    }

    const { latitude, longitude } = req.body;

    if (latitude != null && longitude != null) {
      const lat = Number(latitude);
      const lng = Number(longitude);

      if (!validateCoordinates(lat, lng)) {
        return res.status(400).json({
          message: "Invalid GPS coordinates.",
        });
      }

      request.journey.gpsPoints.push({
        latitude: lat,
        longitude: lng,
        recordedAt: new Date(),
      });
    }

    request.status = "on_the_way";
    request.journey.startedAt = new Date();

    await request.save();
    await populateRequest(request);

    return res.status(200).json({
      message: "Journey started.",
      request,
    });
  } catch (error) {
    console.error("Start journey error:", error);

    return res.status(500).json({
      message: "Failed to start journey.",
    });
  }
};

// Provider GPS update
const addJourneyLocation = async (req, res) => {
  try {
    const { id } = req.params;
    const { latitude, longitude } = req.body;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid request ID." });
    }

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (!validateCoordinates(lat, lng)) {
      return res.status(400).json({
        message: "Valid latitude and longitude are required.",
      });
    }

    const provider = await getProviderForUser(req.user._id);

    if (!provider) {
      return res.status(404).json({
        message: "Approved provider profile not found.",
      });
    }

    const request = await ServiceRequest.findOne({
      _id: id,
      assignedProvider: provider._id,
    });

    if (!request) {
      return res.status(404).json({
        message: "This request is not assigned to you.",
      });
    }

    if (
      request.status !== "on_the_way" ||
      !request.journey.startedAt ||
      request.journey.arrivedAt
    ) {
      return res.status(400).json({
        message: "GPS tracking is not active for this journey.",
      });
    }

    request.journey.gpsPoints.push({
      latitude: lat,
      longitude: lng,
      recordedAt: new Date(),
    });

    request.journey.distanceKm = calculateRouteDistance(
      request.journey.gpsPoints
    );

    await request.save();

    return res.status(200).json({
      message: "Location recorded.",
      distanceKm: request.journey.distanceKm,
    });
  } catch (error) {
    console.error("Journey location error:", error);

    return res.status(500).json({
      message: "Failed to record journey location.",
    });
  }
};

// Provider marks arrival
const arriveAtLocation = async (req, res) => {
  try {
    const { id } = req.params;
    const { latitude, longitude } = req.body;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid request ID." });
    }

    const provider = await getProviderForUser(req.user._id);

    if (!provider) {
      return res.status(404).json({
        message: "Approved provider profile not found.",
      });
    }

    const request = await ServiceRequest.findOne({
      _id: id,
      assignedProvider: provider._id,
    });

    if (!request) {
      return res.status(404).json({
        message: "This request is not assigned to you.",
      });
    }

    if (
      request.status !== "on_the_way" ||
      !request.journey.startedAt ||
      request.journey.arrivedAt
    ) {
      return res.status(400).json({
        message: "Journey must be active before marking arrival.",
      });
    }

    if (latitude != null && longitude != null) {
      const lat = Number(latitude);
      const lng = Number(longitude);

      if (!validateCoordinates(lat, lng)) {
        return res.status(400).json({
          message: "Invalid GPS coordinates.",
        });
      }

      request.journey.gpsPoints.push({
        latitude: lat,
        longitude: lng,
        recordedAt: new Date(),
      });
    }

    const arrivedAt = new Date();

    request.journey.arrivedAt = arrivedAt;

    request.journey.distanceKm = calculateRouteDistance(
      request.journey.gpsPoints
    );

    request.journey.travelDurationMinutes = Math.max(
      0,
      Math.round(
        (arrivedAt - request.journey.startedAt) / 60000
      )
    );

    await request.save();
    await populateRequest(request);

    return res.status(200).json({
      message: "Arrival recorded successfully.",
      request,
    });
  } catch (error) {
    console.error("Arrival error:", error);

    return res.status(500).json({
      message: "Failed to record arrival.",
    });
  }
};

// ================= SERVICE WORK =================

// Provider starts work
const startServiceWork = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid request ID." });
    }

    const provider = await getProviderForUser(req.user._id);

    if (!provider) {
      return res.status(404).json({
        message: "Approved provider profile not found.",
      });
    }

    const request = await ServiceRequest.findOne({
      _id: id,
      assignedProvider: provider._id,
    });

    if (!request) {
      return res.status(404).json({
        message: "This request is not assigned to you.",
      });
    }

    if (!request.journey?.arrivedAt) {
      return res.status(400).json({
        message: "Mark arrival before starting the service.",
      });
    }

    if (request.journey.serviceStartedAt) {
      return res.status(400).json({
        message: "Service work has already started.",
      });
    }

    if (request.status !== "on_the_way") {
      return res.status(400).json({
        message: "This service request is not active.",
      });
    }

    request.journey.serviceStartedAt = new Date();

    await request.save();
    await populateRequest(request);

    return res.status(200).json({
      message: "Service work started.",
      request,
    });
  } catch (error) {
    console.error("Start service error:", error);

    return res.status(500).json({
      message: "Failed to start service work.",
    });
  }
};

// Provider completes work and bill is calculated
const completeServiceWork = async (req, res) => {
  try {
    const { id } = req.params;
    const extraCharges = req.body.extraCharges || [];

    if (!isValidId(id)) {
      return res.status(400).json({ message: "Invalid request ID." });
    }

    if (!Array.isArray(extraCharges)) {
      return res.status(400).json({
        message: "Extra charges must be an array.",
      });
    }

    for (const charge of extraCharges) {
      if (
        !charge.description?.trim() ||
        !Number.isFinite(Number(charge.amount)) ||
        Number(charge.amount) < 0
      ) {
        return res.status(400).json({
          message: "Each extra charge needs a description and valid amount.",
        });
      }
    }

    const provider = await getProviderForUser(req.user._id);

    if (!provider) {
      return res.status(404).json({
        message: "Approved provider profile not found.",
      });
    }

    const request = await ServiceRequest.findOne({
      _id: id,
      assignedProvider: provider._id,
    });

    if (!request) {
      return res.status(404).json({
        message: "This request is not assigned to you.",
      });
    }

    if (
      request.status !== "on_the_way" ||
      !request.journey.arrivedAt ||
      !request.journey.serviceStartedAt
    ) {
      return res.status(400).json({
        message: "Arrival and service start must be recorded first.",
      });
    }

    if (request.journey.serviceCompletedAt) {
      return res.status(400).json({
        message: "Service has already been completed.",
      });
    }

    const completedAt = new Date();

    const serviceDurationMinutes = Math.max(
      0,
      Math.round(
        (completedAt - request.journey.serviceStartedAt) / 60000
      )
    );

    const basePrice = Math.max(0, Number(provider.price) || 0);

    const travelRatePerKm = Number(
      request.billing.travelRatePerKm || 0
    );

    const laborRatePerHour = Number(
      request.billing.laborRatePerHour || 0
    );

    const commissionRate = Number(
      request.billing.commissionRate ?? 0.1
    );

    const distanceKm = Number(request.journey.distanceKm || 0);

    const travelCharge = Number(
      (distanceKm * travelRatePerKm).toFixed(2)
    );

    const laborCharge = Number(
      ((serviceDurationMinutes / 60) * laborRatePerHour).toFixed(2)
    );

    const normalizedExtraCharges = extraCharges.map((charge) => ({
      description: charge.description.trim(),
      amount: Number(Number(charge.amount).toFixed(2)),
    }));

    const extraChargesTotal = Number(
      normalizedExtraCharges
        .reduce((sum, charge) => sum + charge.amount, 0)
        .toFixed(2)
    );

    const subtotal = Number(
      (
        basePrice +
        travelCharge +
        laborCharge +
        extraChargesTotal
      ).toFixed(2)
    );

    const commissionAmount = Number(
      (subtotal * commissionRate).toFixed(2)
    );

    const providerAmount = Number(
      (subtotal - commissionAmount).toFixed(2)
    );

    request.journey.serviceCompletedAt = completedAt;
    request.journey.serviceDurationMinutes = serviceDurationMinutes;

    request.billing.basePrice = basePrice;
    request.billing.travelRatePerKm = travelRatePerKm;
    request.billing.laborRatePerHour = laborRatePerHour;
    request.billing.travelCharge = travelCharge;
    request.billing.laborCharge = laborCharge;
    request.billing.extraCharges = normalizedExtraCharges;
    request.billing.extraChargesTotal = extraChargesTotal;
    request.billing.subtotal = subtotal;
    request.billing.totalAmount = subtotal;
    request.billing.commissionAmount = commissionAmount;
    request.billing.providerAmount = providerAmount;
    request.billing.calculatedAt = completedAt;
    request.billing.billStatus = "pending_customer_confirmation";

    request.status = "completed";

    await request.save();
    await populateRequest(request);

    return res.status(200).json({
      message: "Service completed. Bill is awaiting customer confirmation.",
      request,
      bill: request.billing,
    });
  } catch (error) {
    console.error("Complete service work error:", error);

    return res.status(500).json({
      message: "Failed to complete service and calculate bill.",
    });
  }
};

// ================= CASH PAYMENT =================

// Customer selects cash after reviewing the bill
const selectCashPayment = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid service request ID.",
      });
    }

    const request = await ServiceRequest.findOne({
      _id: id,
      customer: req.user._id,
    });

    if (!request) {
      return res.status(404).json({
        message: "Service request not found.",
      });
    }

    if (request.status !== "completed") {
      return res.status(400).json({
        message: "Service must be completed before payment.",
      });
    }

    if (
      request.paymentStatus === "paid" ||
      request.billing.billStatus === "paid"
    ) {
      return res.status(400).json({
        message: "Payment has already been completed.",
      });
    }

    if (
      ![
        "pending_customer_confirmation",
        "confirmed",
      ].includes(request.billing.billStatus)
    ) {
      return res.status(400).json({
        message: "Bill is not ready for cash payment.",
      });
    }

    request.paymentMethod = "cash";
    request.billing.billStatus = "pending_cash_confirmation";
    request.paymentStatus = "pending";

    await request.save();
    await populateRequest(request);

    return res.status(200).json({
      message: "Cash payment selected. Waiting for provider confirmation.",
      request,
    });
  } catch (error) {
    console.error("Select cash payment error:", error);

    return res.status(500).json({
      message: "Failed to select cash payment.",
    });
  }
};

// Provider confirms customer paid cash
const confirmCashReceived = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid service request ID.",
      });
    }

    const provider = await getProviderForUser(req.user._id);

    if (!provider) {
      return res.status(404).json({
        message: "Approved provider profile not found.",
      });
    }

    const request = await ServiceRequest.findOne({
      _id: id,
      assignedProvider: provider._id,
    });

    if (!request) {
      return res.status(404).json({
        message: "This request is not assigned to you.",
      });
    }

    if (request.status !== "completed") {
      return res.status(400).json({
        message: "Service is not completed yet.",
      });
    }

    if (request.paymentMethod !== "cash") {
      return res.status(400).json({
        message: "This request is not a cash payment.",
      });
    }

    if (
      request.billing.billStatus !== "pending_cash_confirmation"
    ) {
      return res.status(400).json({
        message: "Cash confirmation is not pending.",
      });
    }

    if (request.paymentStatus === "paid") {
      return res.status(400).json({
        message: "Payment has already been confirmed.",
      });
    }

    const confirmedAt = new Date();

    request.paymentStatus = "paid";
    request.billing.billStatus = "paid";
    request.billing.customerPaidAt = confirmedAt;
    request.billing.cashConfirmedAt = confirmedAt;

    // Provider already received the full amount directly.
    // No admin payout is required for cash transactions.
    request.providerPayoutStatus = "not_due";

    // Provider still owes the platform commission.
    request.platformCommissionStatus = "pending";

    await request.save();
    await populateRequest(request);

    return res.status(200).json({
      message: "Cash received successfully confirmed.",
      request,
    });
  } catch (error) {
    console.error("Confirm cash received error:", error);

    return res.status(500).json({
      message: "Failed to confirm cash received.",
    });
  }
};

// Provider submits platform commission remittance
const submitPlatformCommission = async (req, res) => {
  try {
    const { id } = req.params;
    const { reference } = req.body;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid service request ID.",
      });
    }

    if (!reference?.trim()) {
      return res.status(400).json({
        message: "Payment reference is required.",
      });
    }

    const provider = await getProviderForUser(req.user._id);

    if (!provider) {
      return res.status(404).json({
        message: "Approved provider profile not found.",
      });
    }

    const request = await ServiceRequest.findOne({
      _id: id,
      assignedProvider: provider._id,
    });

    if (!request) {
      return res.status(404).json({
        message: "This request is not assigned to you.",
      });
    }

    if (request.paymentMethod !== "cash" || request.paymentStatus !== "paid") {
      return res.status(400).json({
        message: "Only confirmed cash payments can remit commission.",
      });
    }

    if (request.platformCommissionStatus !== "pending") {
      return res.status(400).json({
        message:
          "Commission is not pending or has already been submitted.",
      });
    }

    request.platformCommissionStatus = "submitted";
    request.platformCommissionSubmittedAt = new Date();
    request.platformCommissionReference = reference.trim();

    await request.save();
    await populateRequest(request);

    return res.status(200).json({
      message: "Commission payment submitted for admin verification.",
      request,
    });
  } catch (error) {
    console.error("Submit commission error:", error);

    return res.status(500).json({
      message: "Failed to submit commission payment.",
    });
  }
};

// Admin verifies provider's commission remittance
const verifyPlatformCommission = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid service request ID.",
      });
    }

    const request = await ServiceRequest.findById(id);

    if (!request) {
      return res.status(404).json({
        message: "Service request not found.",
      });
    }

    if (request.platformCommissionStatus !== "submitted") {
      return res.status(400).json({
        message: "Commission has not been submitted for verification.",
      });
    }

    request.platformCommissionStatus = "verified";
    request.platformCommissionVerifiedAt = new Date();

    await request.save();
    await populateRequest(request);

    return res.status(200).json({
      message: "Platform commission verified successfully.",
      request,
    });
  } catch (error) {
    console.error("Verify commission error:", error);

    return res.status(500).json({
      message: "Failed to verify platform commission.",
    });
  }
};

// ================= LEGACY STATUS =================

const updateServiceRequestStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid request ID.",
      });
    }

    if (status === "on_the_way") {
      req.body = {};
      return startJourney(req, res);
    }

    if (status === "completed") {
      return res.status(400).json({
        message:
          "Use the complete-service endpoint after arrival and starting service.",
      });
    }

    return res.status(400).json({
      message: "Invalid status update.",
    });
  } catch (error) {
    console.error("Update service request status error:", error);

    return res.status(500).json({
      message: "Failed to update service request status.",
    });
  }
};

// ================= EXPORTS =================

module.exports = {
  createServiceRequest,
  getAdminServiceRequests,
  findMatchingProviders,
  assignProvider,
  getProviderServiceRequests,
  getProviderServiceRequest,
  respondToServiceRequest,
  updateServiceRequestStatus,
  getMyServiceRequests,
  startJourney,
  addJourneyLocation,
  arriveAtLocation,
  startServiceWork,
  completeServiceWork,
  selectCashPayment,
  confirmCashReceived,
  submitPlatformCommission,
  verifyPlatformCommission,
};
