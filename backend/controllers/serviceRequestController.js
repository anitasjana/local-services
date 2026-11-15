
const mongoose = require("mongoose");

const ServiceRequest = require("../models/ServiceRequest");
const Service = require("../models/Service");
const ProviderProfile = require("../models/ProviderProfile");

// CUSTOMER: Create a new service request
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

    const request = await ServiceRequest.create({
      customer: req.user._id,
      category: category.trim(),
      description: description.trim(),
      address: address.trim(),
      scheduledDate,
      phone: phone.trim(),
      location:
        location?.latitude != null && location?.longitude != null
          ? {
              latitude: location.latitude,
              longitude: location.longitude,
            }
          : undefined,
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


// ADMIN: View all customer requests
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


// ADMIN: Find matching approved and available providers
const findMatchingProviders = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid request ID.",
      });
    }

    const request = await ServiceRequest.findById(id);

    if (!request) {
      return res.status(404).json({
        message: "Service request not found.",
      });
    }

    if (["accepted", "cancelled"].includes(request.status)) {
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

    // Location word matching score
    const getLocationMatchScore = (customerAddress, providerLocation) => {
      const customerWords = new Set(
        (customerAddress || "")
          .toLowerCase()
          .split(/[\s,]+/)
          .filter((word) => word.length > 2)
      );

      const providerWords = (providerLocation || "")
        .toLowerCase()
        .split(/[\s,]+/)
        .filter((word) => word.length > 2)
        .filter((word) => !/^\d+$/.test(word));

      return providerWords.filter((word) =>
        customerWords.has(word)
      ).length;
    };

    // Ranking: location match → experience → lower price
    providers.sort((a, b) => {
      const locationA = getLocationMatchScore(
        request.address,
        a.location
      );

      const locationB = getLocationMatchScore(
        request.address,
        b.location
      );

      if (locationA !== locationB) {
        return locationB - locationA;
      }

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


// ADMIN: Assign selected provider
const assignProvider = async (req, res) => {
  try {
    const { id } = req.params;
    const { providerId } = req.body;

    if (
      !mongoose.Types.ObjectId.isValid(id) ||
      !mongoose.Types.ObjectId.isValid(providerId)
    ) {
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

    if (["accepted", "cancelled"].includes(request.status)) {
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


// PROVIDER: View all requests assigned to logged-in provider
const getProviderServiceRequests = async (req, res) => {
  try {
    const provider = await ProviderProfile.findOne({
      user: req.user._id,
      approvalStatus: "approved",
    });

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
    console.error("Get provider service requests error:", error);

    return res.status(500).json({
      message: "Failed to load assigned service requests.",
    });
  }
};


// PROVIDER: View one job assigned to own profile
const getProviderServiceRequest = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid request ID.",
      });
    }

    const provider = await ProviderProfile.findOne({
      user: req.user._id,
      approvalStatus: "approved",
    });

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
        populate: {
          path: "service",
          select: "name slug",
        },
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


// PROVIDER: Accept or reject assigned job
const respondToServiceRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { response, rejectionReason } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid request ID.",
      });
    }

    if (!["accepted", "rejected"].includes(response)) {
      return res.status(400).json({
        message: "Response must be accepted or rejected.",
      });
    }

    const provider = await ProviderProfile.findOne({
      user: req.user._id,
      approvalStatus: "approved",
    });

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
        (item) =>
          item.provider.toString() === provider._id.toString()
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

      // Return request to admin for reassignment
      request.assignedProvider = null;
      request.status = "reviewing";
    } else {
      request.status = "accepted";
    }

    await request.save();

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

// PROVIDER: Update accepted job progress
const updateServiceRequestStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid request ID.",
      });
    }

    if (!["on_the_way", "completed"].includes(status)) {
      return res.status(400).json({
        message: "Invalid status update.",
      });
    }

    const provider = await ProviderProfile.findOne({
      user: req.user._id,
      approvalStatus: "approved",
    });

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

    // Only accepted jobs can move to on_the_way.
    if (status === "on_the_way" && request.status !== "accepted") {
      return res.status(400).json({
        message: "Only accepted jobs can be marked as on the way.",
      });
    }

    // Only on-the-way jobs can be completed.
    if (status === "completed" && request.status !== "on_the_way") {
      return res.status(400).json({
        message: "Mark the job as on the way before completing it.",
      });
    }

    request.status = status;
    await request.save();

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

    return res.status(200).json({
      message:
        status === "on_the_way"
          ? "Job marked as on the way."
          : "Job marked as completed.",
      request,
    });
  } catch (error) {
    console.error("Update service request status error:", error);

    return res.status(500).json({
      message: "Failed to update service request status.",
    });
  }
};

// CUSTOMER: View own service requests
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
};
