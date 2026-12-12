
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../services/api";

const CATEGORY_IMAGES = {
  plumber:
    "https://ik.imagekit.io/swzbgzjq4/plumber.jpg",

  electrician:
    "https://ik.imagekit.io/swzbgzjq4/electrician.jpg",

  carpenter:
    "https://ik.imagekit.io/swzbgzjq4/carpenter.jpg",

  cleaning:
    "https://ik.imagekit.io/swzbgzjq4/cleaning.jpg",
  mason:
     "https://ik.imagekit.io/swzbgzjq4/mason.jpg",
};

function getCategoryImage(category) {
  const text = [
    category.name || "",
    category.slug || "",
    category.description || "",
  ]
    .join(" ")
    .toLowerCase();

  // Plumbing
  if (
    text.includes("plumb") ||
    text.includes("pipe") ||
    text.includes("tap") ||
    text.includes("water")
  ) {
    return CATEGORY_IMAGES.plumber;
  }

  // Electrical
  if (
    text.includes("electric") ||
    text.includes("electrical") ||
    text.includes("wiring") ||
    text.includes("light") ||
    text.includes("fan")
  ) {
    return CATEGORY_IMAGES.electrician;
  }

  // Carpentry and furniture
  if (
    text.includes("carpent") ||
    text.includes("furniture") ||
    text.includes("wood") ||
    text.includes("door") ||
    text.includes("repair") ||
    text.includes("maintenance") ||
    text.includes("painting") ||
    text.includes("paint") ||
    text.includes("home repair") ||
    text.includes("appliance")
  ) {
    return CATEGORY_IMAGES.carpenter;
  }

  // Cleaning and household services
  if (
    text.includes("clean") ||
    text.includes("housekeeping") ||
    text.includes("wash") ||
    text.includes("maid") ||
    text.includes("home")
  ) {
    return CATEGORY_IMAGES.cleaning;
  }

  // Default fallback
  return CATEGORY_IMAGES.cleaning;
}

function Categories() {
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [requestMode, setRequestMode] = useState("choose");

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const response = await api.get("/services");

        const data =
          response.data.services || response.data;

        setCategories(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(
          err.response?.data?.message ||
            "Unable to load categories."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchCategories();
  }, []);

  // Search categories
  const filteredCategories = categories.filter(
    (category) => {
      const searchTerm = search.trim().toLowerCase();

      const categoryName = category.name || "";
      const description = category.description || "";

      return `${categoryName} ${description}`
        .toLowerCase()
        .includes(searchTerm);
    }
  );

  // System matching
  const handleSystemMatching = () => {
    navigate("/request-service");
  };

  return (
    <div className="service-page">

      {/* Navbar */}
      <header className="service-nav">
        <Link to="/" className="service-logo">
          <span />
          Nearlink
        </Link>

        <nav>
          <Link to="/">Home</Link>

          <Link to="/providers">
            Find services
          </Link>

          <Link to="/signup">
            Become a provider
          </Link>

          <Link to="/login" className="nav-login">
            Log in
          </Link>

          <Link to="/signup" className="nav-signup">
            Sign up
          </Link>
        </nav>
      </header>

      {/* Main Content */}
      <main className="service-container">

        {/* Breadcrumb */}
        <p className="service-breadcrumb">
          <Link to="/">Home</Link> › All categories
        </p>

        {/* Heading */}
        <h1 className="service-heading">
          All service categories
        </h1>

        <p>
          Find the right service for your needs.
        </p>

        {/* Service Request Options */}
        <section className="service-mode-section">

          <h2>
            How would you like to find a provider?
          </h2>

          <div className="service-mode-grid">

            {/* System Matching */}
            <button
              type="button"
              className={`service-mode-card ${
                requestMode === "matching"
                  ? "selected"
                  : ""
              }`}
              onClick={() =>
                setRequestMode("matching")
              }
            >
              <span className="service-mode-icon">
                ⚡
              </span>

              <span className="service-mode-content">
                <strong>System Matching</strong>

                <small>
                  Tell us what you need. Nearlink will
                  find an available provider for you.
                </small>
              </span>

              <span className="service-mode-radio">
                {requestMode === "matching"
                  ? "●"
                  : "○"}
              </span>
            </button>

            {/* Choose Provider */}
            <button
              type="button"
              className={`service-mode-card ${
                requestMode === "choose"
                  ? "selected"
                  : ""
              }`}
              onClick={() =>
                setRequestMode("choose")
              }
            >
              <span className="service-mode-icon">
                👥
              </span>

              <span className="service-mode-content">
                <strong>Choose Provider</strong>

                <small>
                  Browse provider profiles, compare
                  ratings and choose someone yourself.
                </small>
              </span>

              <span className="service-mode-radio">
                {requestMode === "choose"
                  ? "●"
                  : "○"}
              </span>
            </button>

          </div>

          {/* Continue */}
          {requestMode === "matching" && (
            <button
              type="button"
              className="service-mode-continue"
              onClick={handleSystemMatching}
            >
              Continue with System Matching
            </button>
          )}

        </section>

        {/* Search */}
        <form
          className="category-search"
          onSubmit={(e) => e.preventDefault()}
        >
          <input
            type="text"
            placeholder="Search services (e.g. Cleaning, Plumbing)"
            value={search}
            onChange={(e) =>
              setSearch(e.target.value)
            }
          />

          <button type="submit">
            Search
          </button>
        </form>

        {/* Loading */}
        {loading && (
          <p>Loading categories...</p>
        )}

        {/* Error */}
        {error && (
          <p className="no-providers">
            {error}
          </p>
        )}

        {/* Category Cards */}
        {!loading && !error && (
          <div className="category-grid">

            {filteredCategories.map((category) => (
              <Link
                to={`/providers?category=${encodeURIComponent(
                  category.slug || category.name
                )}`}
                className="category-card"
                key={category._id}
              >

                {/* Category Image */}
                <div className="category-image">
                  <img
                    src={getCategoryImage(category)}
                    alt={category.name}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.src =
                        CATEGORY_IMAGES.cleaning;
                    }}
                  />
                </div>

                {/* Category Name */}
                <h3>{category.name}</h3>

                {/* Description */}
                <p>
                  {category.description ||
                    "Explore available providers"}
                </p>

                <span className="category-card-link">
                  Explore services →
                </span>

              </Link>
            ))}

            {/* No Results */}
            {filteredCategories.length === 0 && (
              <p>
                No matching categories found.
              </p>
            )}

          </div>
        )}

      </main>

      {/* Footer */}
      <ServiceFooter />

    </div>
  );
}

function ServiceFooter() {
  return (
    <footer className="service-footer">
      <strong>
        Nearlink · Trusted local services
      </strong>

      <span>
        About · Contact · Privacy Policy · Terms
      </span>
    </footer>
  );
}

export default Categories;
