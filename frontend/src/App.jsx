import { BrowserRouter, Routes, Route } from "react-router-dom";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Categories from "./pages/Categories";
import Providers from "./pages/Providers";
import ProviderProfile from "./pages/ProviderProfile";
import Booking from "./pages/Booking";
import CustomerDashboard from "./pages/CustomerDashboard";
import ProviderDashboard from "./pages/ProviderDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import Chat from "./pages/Chat";
import WriteReview from "./pages/WriteReview";
import ProviderOnboarding from "./pages/ProviderOnboarding";
import AddService from "./pages/AddService";
import RequestService from "./pages/RequestService";
import MatchingStatus from "./pages/MatchingStatus";
import ProviderJobRequest from "./pages/ProviderJobRequest";
import ProviderOnTheWay from "./pages/ProviderOnTheWay";
import ServiceRequestPayment from "./pages/ServiceRequestPayment.jsx";
import ProviderBillDetails from "./pages/ProviderBillDetails";
import ProviderCommissionPayment from "./pages/ProviderCommissionPayment";



function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/categories" element={<Categories />} />
        <Route path="/providers" element={<Providers />} />
        <Route path="/provider/:id" element={<ProviderProfile />} />
        <Route path="/booking" element={<Booking />} />
        <Route path="/customer-dashboard" element={<CustomerDashboard />} />
        <Route path="/provider-dashboard" element={<ProviderDashboard />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/write-review" element={<WriteReview />} />
        <Route path="/provider-onboarding" element={<ProviderOnboarding />} />
        <Route path="/admin/add-service" element={<AddService />} />
        <Route path="/request-service" element={<RequestService />} />
        <Route path="/matching-status/:id" element={<MatchingStatus />} />
        <Route path="/provider/job-request/:id" element={<ProviderJobRequest />} />
        <Route path="/provider/on-the-way/" element={<ProviderOnTheWay />} />
        <Route path="/service-request-payment/:id" element={<ServiceRequestPayment />}/>
        <Route path="/provider/request/:id/bill" element={<ProviderBillDetails />} />
        <Route path="/provider/request/:id/commission-payment" element={<ProviderCommissionPayment />}/>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
