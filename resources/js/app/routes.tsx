import { createBrowserRouter, Navigate } from "react-router";

// Layouts
import AuthLayout from "./layouts/AuthLayout";
import UserLayout from "./layouts/UserLayout";
import AdminLayout from "./layouts/AdminLayout";

// Auth Pages
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import EmailVerified from "./pages/auth/EmailVerified";
import GoogleComplete from "./pages/auth/GoogleComplete";

// User Pages
import UserDashboard from "./pages/user/Dashboard";
import FacilityBooking from "./pages/user/FacilityBooking";
import BookingConfirm from "./pages/user/BookingConfirm";
import Payment from "./pages/user/Payment";
import PaymentSuccess from "./pages/user/PaymentSuccess";
import PaymentCancelled from "./pages/user/PaymentCancelled";
import MyBookings from "./pages/user/MyBookings";
import MatchLobby from "./pages/user/MatchLobby";
import CreateMatch from "./pages/user/CreateMatch";
import MatchDetails from "./pages/user/MatchDetails";
import Rewards from "./pages/user/Rewards";
import Profile from "./pages/user/Profile";
import Notifications from "./pages/user/Notifications";
import VerifyEmail from "./pages/user/VerifyEmail";
import Assistant from "./pages/user/Assistant";
import { ASSISTANT_ON } from "./features";

// Admin Pages
import AdminDashboard from "./pages/admin/Dashboard";
import UserManagement from "./pages/admin/UserManagement";
import FacilityManagement from "./pages/admin/FacilityManagement";
import BookingManagement from "./pages/admin/BookingManagement";
import VoucherCounter from "./pages/admin/VoucherCounter";
import Reports from "./pages/admin/Reports";
import Schedule from "./pages/admin/Schedule";
import PricingManagement from "./pages/admin/PricingManagement";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AuthLayout />,
    children: [
      { index: true, element: <Login /> },
      { path: "register", element: <Register /> },
      { path: "forgot-password", element: <ForgotPassword /> },
      { path: "reset-password", element: <ResetPassword /> }, // link in the reset email
      { path: "email/verified", element: <EmailVerified /> }, // link in the verification email lands here
      { path: "auth/google/complete", element: <GoogleComplete /> }, // after Google sign-in
    ],
  },
  {
    path: "/user",
    element: <UserLayout />,
    children: [
      { index: true, element: <Navigate to="/user/dashboard" replace /> },
      { path: "dashboard", element: <UserDashboard /> },
      { path: "assistant", element: ASSISTANT_ON ? <Assistant /> : <Navigate to="/user/dashboard" replace /> },
      { path: "booking", element: <FacilityBooking /> },
      { path: "booking/confirm", element: <BookingConfirm /> },
      { path: "payment", element: <Payment /> },
      { path: "payment/success", element: <PaymentSuccess /> },
      { path: "payment/cancelled", element: <PaymentCancelled /> },
      { path: "my-bookings", element: <MyBookings /> },
      { path: "matches", element: <MatchLobby /> },
      { path: "matches/create", element: <CreateMatch /> },
      { path: "matches/:id", element: <MatchDetails /> },
      { path: "rewards", element: <Rewards /> },
      { path: "profile", element: <Profile /> },
      { path: "notifications", element: <Notifications /> },
      { path: "verify-email", element: <VerifyEmail /> },
    ],
  },
  {
    path: "/admin",
    children: [
      { index: true, element: <Navigate to="/admin/dashboard" replace /> },
      { path: "login", element: <Navigate to="/" replace /> }, // old link: staff use the normal login
      {
        path: "dashboard",
        element: <AdminLayout />,
        children: [
          { index: true, element: <AdminDashboard /> },
          { path: "users", element: <UserManagement /> },
          { path: "facilities", element: <FacilityManagement /> },
          { path: "bookings", element: <BookingManagement /> },
          { path: "reports", element: <Reports /> },
          { path: "vouchers", element: <VoucherCounter /> },
          { path: "schedule", element: <Schedule /> },
          { path: "pricing", element: <PricingManagement /> },
        ]
      }
    ],
  },
  {
    path: "*",
    element: <Navigate to="/" replace />
  }
]);
