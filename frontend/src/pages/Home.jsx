
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import api from "../services/api";
import "../App.css";

const categories = [
  { name: "Plumber", icon: "🔧" },
  { name: "Electrician", icon: "⚡" },
  { name: "Cleaner", icon: "🧹" },
  { name: "Tutor", icon: "📚" },
  { name: "Mechanic", icon: "🛠️" },
  { name: "Painter", icon: "🎨" },
];

const steps = [
  {
    number: "1",
    title: "Find a Service",
    description: "Search for the service you need and choose your location.",
  },
  {
    number: "2",
    title: "Submit a Request",
    description: "Tell us what you need and submit your service request.",
  },
  {
    number: "3",
    title: "Get Connected",
    description: "A suitable service provider can be assigned to your request.",
  },
  {
    number: "4",
    title: "Track Your Service",
    description: "Follow the request until the provider completes the job.",
  },
];

const SERVICE_IMAGES = {
  plumber: "https://ik.imagekit.io/swzbgzjq4/plumber.jpg",
  electrician: "https://ik.imagekit.io/swzbgzjq4/electrician.jpg",
  carpenter: "https://ik.imagekit.io/swzbgzjq4/carpenter.jpg",
  cleaning: "https://ik.imagekit.io/swzbgzjq4/cleaning.jpg",
  mason: "https://ik.imagekit.io/swzbgzjq4/mason.jpg",
};

function getProviderServiceText(provider) {
  return [
    provider.service?.name,
    provider.service?.title,
    provider.serviceName,
    provider.category?.name,
    provider.name,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function getProviderServiceImage(provider) {
  const text = getProviderServiceText(provider);

  if (
    text.includes("plumb") ||
    text.includes("pipe") ||
    text.includes("water")
  ) {
    return SERVICE_IMAGES.plumber;
  }

  if (
    text.includes("electric") ||
    text.includes("wiring") ||
    text.includes("light")
  ) {
    return SERVICE_IMAGES.electrician;
  }

  if (
    text.includes("mason") ||
    text.includes("brick") ||
    text.includes("construction") ||
    text.includes("cement") ||
    text.includes("tile") ||
    text.includes("concrete")
  ) {
    return SERVICE_IMAGES.mason;
  }

  if (
    text.includes("carpent") ||
    text.includes("furniture") ||
    text.includes("wood") ||
    text.includes("painting") ||
    text.includes("paint") ||
    text.includes("repair") ||
    text.includes("mechanic")
  ) {
    return SERVICE_IMAGES.carpenter;
  }

  if (
    text.includes("clean") ||
    text.includes("maid") ||
    text.includes("housekeeping")
  ) {
    return SERVICE_IMAGES.cleaning;
  }

  return SERVICE_IMAGES.cleaning;
}

function Home() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [area, setArea] = useState("");

  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Fetch providers
  useEffect(() => {
    const fetchProviders = async () => {
      try {
        setLoading(true);

        const response = await api.get("/providers");

        const data = response.data.providers || response.data;

        setProviders(Array.isArray(data) ? data : []);
        setError("");
      } catch (err) {
        setError(
          err.response?.data?.message ||
            "Unable to load service providers."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchProviders();
  }, []);

  // Provider name
  const getProviderName = (provider) =>
    provider.user?.name || provider.name || "Service Provider";

  // Service name
  const getServiceName = (provider) =>
    provider.service?.name ||
    provider.service?.title ||
    provider.serviceName ||
    provider.category?.name ||
    "Local Service";

  // Provider location
  const getLocation = (provider) => {
    if (typeof provider.location === "string") {
      return provider.location;
    }

    return (
      provider.location?.city ||
      provider.location?.name ||
      provider.city ||
      "Location not specified"
    );
  };

  // Provider's uploaded profile image
  const getProviderImage = (provider) =>
    provider.profileImage ||
    provider.profilePhoto ||
    provider.image ||
    provider.user?.profileImage ||
    provider.user?.avatar ||
    "";

  // Search providers
  const handleSearch = (e) => {
    e.preventDefault();

    const params = new URLSearchParams();

    if (search.trim()) {
      params.set("search", search.trim());
    }

    if (area.trim()) {
      params.set("area", area.trim());
    }

    navigate(`/providers?${params.toString()}`);
  };

  // Category navigation
  const handleCategoryClick = (category) => {
    navigate(`/providers?category=${encodeURIComponent(category)}`);
  };

  return (
    <div className="nearlink-page">
      <Navbar />

      <main>
        {/* HERO SECTION */}
        <section className="nl-hero" id="home">
          <div className="nl-hero-inner">
            <div className="nl-hero-content">
              <span className="nl-verified-label">
                Trusted Local Service Marketplace
              </span>

              <h1>
                Reliable Home Services
                <br />
                Booking <span>Marketplace</span>
              </h1>

              <p className="nl-hero-description">
                Find local service providers for plumbing, electrical work,
                cleaning, tutoring and more. Explore services and connect
                with providers near you.
              </p>

              {/* SEARCH */}
              <form
                className="nl-search-form"
                onSubmit={handleSearch}
              >
                <input
                  type="text"
                  placeholder="What service do you need?"
                  aria-label="Search service"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />

                <input
                  type="text"
                  placeholder="Enter your area"
                  aria-label="Your area"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                />

                <button type="submit">
                  Search
                </button>
              </form>

              <div className="nl-stats">
                <div>
                  <h2>3</h2>
                  <p>User Roles</p>
                </div>

                <div>
                  <h2>Easy</h2>
                  <p>Service Requests</p>
                </div>

                <div>
                  <h2>Simple</h2>
                  <p>Job Tracking</p>
                </div>
              </div>
            </div>

            {/* HERO IMAGES */}
            <div className="nl-hero-grid">
              <div className="nl-hero-image">
                <img
                  src={SERVICE_IMAGES.electrician}
                  alt="Electrician working"
                />
                <span>Electrical Services</span>
              </div>

              <div className="nl-hero-image">
                <img
                  src={SERVICE_IMAGES.cleaning}
                  alt="Professional cleaning"
                />
                <span>Cleaning Services</span>
              </div>

              <div className="nl-hero-image">
                <img
                  src={SERVICE_IMAGES.plumber}
                  alt="Plumbing service"
                />
                <span>Plumbing Services</span>
              </div>

              <div className="nl-hero-image">
                <img
                  src={SERVICE_IMAGES.mason}
                  alt="Mason working"
                />
                <span>Masonry Services</span>
              </div>
            </div>
          </div>
        </section>

        {/* POPULAR CATEGORIES */}
        <section
          className="nl-section nl-categories"
          id="categories"
        >
          <div className="nl-section-heading">
            <h2>Popular Categories</h2>

            <Link to="/categories" className="nl-outline-btn">
              All Categories
            </Link>
          </div>

          <div className="nl-category-grid">
            {categories.map((category) => (
              <button
                type="button"
                className="nl-category-card"
                key={category.name}
                onClick={() => handleCategoryClick(category.name)}
              >
                <span className="nl-category-icon">
                  {category.icon}
                </span>

                <div>
                  <h3>{category.name}</h3>
                  <p>Explore providers</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* SERVICE PROVIDERS */}
        <section
          className="nl-section nl-providers"
          id="providers"
        >
          <div className="nl-section-heading">
            <h2>Service Providers</h2>

            <Link to="/providers" className="nl-outline-btn">
              View All Providers
            </Link>
          </div>

          {loading && (
            <p className="no-providers">
              Loading service providers...
            </p>
          )}

          {error && (
            <div className="no-providers">
              <p>{error}</p>

              <button
                type="button"
                onClick={() => window.location.reload()}
              >
                Try Again
              </button>
            </div>
          )}

          {!loading && !error && (
            <>
              {providers.length > 0 ? (
                <div className="nl-provider-grid">
                  {providers.slice(0, 6).map((provider) => {
                    const profileImage = getProviderImage(provider);

                    const serviceImage =
                      getProviderServiceImage(provider);

                    return (
                      <article
                        className="nl-provider-card"
                        key={provider._id}
                      >
                        {/* PROVIDER IMAGE */}
                        <div className="nl-provider-image">
                          <img
                            src={profileImage || serviceImage}
                            alt={getProviderName(provider)}
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = serviceImage;
                            }}
                          />

                          <span>
                            {getServiceName(provider)}
                          </span>
                        </div>

                        {/* PROVIDER NAME */}
                        <h3>{getProviderName(provider)}</h3>

                        {/* LOCATION AND STATUS */}
                        <div className="nl-provider-rating">
                          <span>
                            📍 {getLocation(provider)}
                          </span>

                          <span>✓ Verified Provider</span>
                        </div>

                        {/* PRICE AND DETAILS */}
                        <div className="nl-provider-bottom">
                          <strong>
                            {provider.price != null
                              ? `From ₹${provider.price}`
                              : "Contact for price"}
                          </strong>

                          <Link to={`/provider/${provider._id}`}>
                            View Details
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="no-providers">
                  <p>
                    No service providers are available right now.
                  </p>

                  <Link to="/categories">
                    Explore Categories
                  </Link>
                </div>
              )}
            </>
          )}
        </section>

        {/* HOW IT WORKS */}
        <section
          className="nl-section nl-how"
          id="how-it-works"
        >
          <h2>How Nearlink Works</h2>

          <div className="nl-steps-grid">
            {steps.map((step) => (
              <div className="nl-step-card" key={step.number}>
                <span className="nl-step-number">
                  {step.number}
                </span>

                <h3>{step.title}</h3>

                <p>{step.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* TRUST SECTION */}
        <section className="nl-trust-section" id="about">
          <div>
            <h3>Provider Verification</h3>
            <p>
              Providers go through an administrator approval process.
            </p>
          </div>

          <div>
            <h3>Service Tracking</h3>
            <p>
              Customers can follow the progress of their service requests.
            </p>
          </div>

          <div>
            <h3>Three User Roles</h3>
            <p>
              Dedicated features for customers, providers and administrators.
            </p>
          </div>
        </section>

        {/* PROVIDER CTA */}
        <section
          className="nl-provider-cta"
          id="provider-cta"
        >
          <div>
            <h2>Offer Your Skills</h2>

            <p>
              Join Nearlink as a service provider and connect with
              customers in your local area.
            </p>
          </div>

          <Link to="/signup" className="nl-signup">
            Become a Provider
          </Link>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="nl-footer" id="contact">
        <strong>Nearlink · Trusted Local Services</strong>

        <div>
          <Link to="/">Home</Link>
          <span>·</span>
          <Link to="/categories">Find Services</Link>
          <span>·</span>
          <Link to="/login">Login</Link>
          <span>·</span>
          <Link to="/signup">Sign Up</Link>
          <span>·</span>
          <a href="#about">About</a>
          <span>·</span>
          <a href="#home">Back to Top</a>
        </div>

        <p>
          © {new Date().getFullYear()} Nearlink. All rights reserved.
        </p>
      </footer>
    </div>
  );
}

export default Home;
