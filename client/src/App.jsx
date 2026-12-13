import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Building2, Globe, ImageIcon, CalendarDays, CreditCard, FileText, FlaskConical, GraduationCap, LayoutDashboard, Bell, Pill, Radio, Settings as Cog, MessageSquare, Clock, User, Users, UserCheck } from "lucide-react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import Home from "./pages/public/Home";
import About from "./pages/public/About";
import Gallery from "./pages/public/Gallery";
import Testimonials from "./pages/public/Testimonials";
import Availability from "./pages/public/Availability";
import Contact from "./pages/public/Contact";
import Live from "./pages/public/Live";
import Auth from "./pages/auth/Auth";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import VerifyEmail from "./pages/auth/VerifyEmail";
import DoctorRegister, { DoctorPending } from "./pages/auth/DoctorRegister";
import AdminApprovals from "./pages/admin/AdminApprovals";
import AOverview from "./pages/admin/Overview";
import AccountProfile from "./pages/admin/AccountProfile";
import WebsiteContent from "./pages/admin/WebsiteContent";
import MediaLibrary from "./pages/admin/MediaLibrary";
import PortalLayout from "./layouts/PortalLayout";
import { useAuth } from "./context/AuthContext";
import { Spinner } from "./components/ui";
import POverview from "./pages/patient/Overview";
import PAppointments from "./pages/patient/Appointments";
import MedicalLog from "./pages/patient/MedicalLog";
import Prescriptions from "./pages/patient/Prescriptions";
import TestResults from "./pages/patient/TestResults";
import PPayments from "./pages/patient/Payments";
import PProfile from "./pages/patient/Profile";
import DDashboard from "./pages/doctor/Dashboard";
import DPatients from "./pages/doctor/Patients";
import DAppointments from "./pages/doctor/Appointments";
import Schedule from "./pages/doctor/Schedule";
import DTestimonials from "./pages/doctor/Testimonials";
import DPayments from "./pages/doctor/Payments";
import DProfile from "./pages/doctor/Profile";
import Notifications from "./pages/doctor/Notifications";
import DSettings from "./pages/doctor/Settings";
import DCenters from "./pages/doctor/Centers";
import DSessions from "./pages/doctor/Sessions";
import DTrainees from "./pages/doctor/Trainees";
import TraineeRegister, { TraineePending } from "./pages/auth/TraineeRegister";
import TOverview from "./pages/trainee/Overview";
import TSessions from "./pages/trainee/Sessions";
import TProfile from "./pages/trainee/Profile";

const Chat = lazy(() => import("./pages/public/Chat"));
const LiveSession = lazy(() => import("./pages/public/LiveSession"));

const PATIENT_LINKS = [
  { to: "/patient", label: "Overview", icon: LayoutDashboard, end: true }, { to: "/patient/appointments", label: "Appointments", icon: CalendarDays },
  { to: "/patient/medical-log", label: "Medical Log", icon: FileText }, { to: "/patient/prescriptions", label: "Prescriptions", icon: Pill },
  { to: "/patient/test-results", label: "Test Results", icon: FlaskConical }, { to: "/patient/payments", label: "Payments", icon: CreditCard },
];
const PATIENT_BOTTOM = [{ to: "/patient/notifications", label: "Notifications", icon: Bell }, { to: "/patient/profile", label: "Profile", icon: User }];
const TRAINEE_LINKS = [
  { to: "/trainee", label: "Overview", icon: LayoutDashboard, end: true }, { to: "/trainee/sessions", label: "Sessions", icon: GraduationCap },
  { to: "/trainee/appointments", label: "Appointments", icon: CalendarDays }, { to: "/trainee/payments", label: "Payments", icon: CreditCard },
];
const TRAINEE_BOTTOM = [{ to: "/trainee/notifications", label: "Notifications", icon: Bell }, { to: "/trainee/profile", label: "Profile", icon: User }];
const ADMIN_LINKS = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true }, { to: "/admin/website", label: "Website content", icon: Globe },
  { to: "/admin/media", label: "Media library", icon: ImageIcon }, { to: "/admin/trainees", label: "Trainees", icon: UserCheck },
  { to: "/admin/approvals", label: "Doctor approvals", icon: Users },
];
const ADMIN_BOTTOM = [{ to: "/admin/notifications", label: "Notifications", icon: Bell }, { to: "/admin/profile", label: "Profile", icon: User }];
const HOME = { doctor: "/doctor", trainee: "/trainee", patient: "/patient", admin: "/admin" };
const LOGIN = { doctor: "/doctor-login", trainee: "/trainee-login", patient: "/login", admin: "/admin-login" };
const DOCTOR_LINKS = [
  { to: "/doctor", label: "Dashboard", icon: LayoutDashboard, end: true }, { to: "/doctor/appointments", label: "Appointments", icon: CalendarDays },
  { to: "/doctor/patients", label: "Patients", icon: Users }, { to: "/doctor/schedule", label: "Schedule", icon: Clock }, { to: "/doctor/centers", label: "Centers", icon: Building2 }, { to: "/doctor/media", label: "Media library", icon: ImageIcon }, { to: "/doctor/website", label: "Website content", icon: Globe }, { to: "/doctor/sessions", label: "Live sessions", icon: Radio }, { to: "/doctor/trainees", label: "Trainees", icon: UserCheck },
  { to: "/doctor/testimonials", label: "Testimonials", icon: MessageSquare }, { to: "/doctor/payments", label: "Payments", icon: CreditCard },
  { to: "/doctor/profile", label: "Profile", icon: User }, { to: "/doctor/notifications", label: "Notifications", icon: Bell }, { to: "/doctor/settings", label: "Settings", icon: Cog },
];

function Guard({ role, children }) {
  const { user, ready } = useAuth();
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to={LOGIN[role]} replace />;
  if (user.role !== role) return <Navigate to={HOME[user.role] || "/"} replace />;
  return children;
}

const BARE = ["/login", "/register", "/doctor-login", "/doctor-register", "/doctor-pending", "/trainee-login", "/trainee-register", "/trainee-pending", "/forgot-password", "/reset-password", "/verify-email", "/admin-login", "/admin-approvals"];

// Scroll to top on route change, or to the #section when the URL has a hash
function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) { requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView()); return; }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

export default function App() {
  const { pathname } = useLocation();
  const bare = BARE.includes(pathname) || pathname.startsWith("/patient") || pathname.startsWith("/doctor") || pathname.startsWith("/trainee") || pathname.startsWith("/live-session/") || pathname === "/admin" || pathname.startsWith("/admin/");
  return (
    <div className="min-h-screen bg-white text-slate-800 transition-colors dark:bg-gray-950 dark:text-white">
      <ScrollManager />
      {!bare && <Navbar />}
      <Routes>
        <Route path="/login" element={<Auth />} /><Route path="/register" element={<Auth />} /><Route path="/doctor-login" element={<Auth />} />
        <Route path="/trainee-login" element={<Auth />} /><Route path="/trainee-register" element={<TraineeRegister />} /><Route path="/trainee-pending" element={<TraineePending />} />
        <Route path="/doctor-register" element={<DoctorRegister />} /><Route path="/doctor-pending" element={<DoctorPending />} />
        <Route path="/forgot-password" element={<ForgotPassword />} /><Route path="/reset-password" element={<ResetPassword />} /><Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/admin-approvals" element={<AdminApprovals />} /><Route path="/admin-login" element={<Auth />} />
        <Route path="/admin" element={<Guard role="admin"><PortalLayout role="admin" links={ADMIN_LINKS} bottom={ADMIN_BOTTOM} /></Guard>}>
          <Route index element={<AOverview />} /><Route path="website" element={<WebsiteContent />} /><Route path="media" element={<MediaLibrary />} /><Route path="trainees" element={<DTrainees />} /><Route path="approvals" element={<AdminApprovals />} /><Route path="notifications" element={<Notifications />} /><Route path="profile" element={<AccountProfile />} />
        </Route>
        <Route path="/" element={<Home />} /><Route path="/about" element={<About />} /><Route path="/gallery" element={<Gallery />} />
        <Route path="/chat" element={<Suspense fallback={<Spinner />}><Chat /></Suspense>} />
        <Route path="/live-session/:id" element={<Suspense fallback={<Spinner />}><LiveSession /></Suspense>} />
        <Route path="/testimonials" element={<Testimonials />} /><Route path="/availability" element={<Availability />} /><Route path="/contact" element={<Contact />} /><Route path="/live" element={<Live />} />

        <Route path="/patient" element={<Guard role="patient"><PortalLayout role="patient" links={PATIENT_LINKS} bottom={PATIENT_BOTTOM} /></Guard>}>
          <Route index element={<POverview />} /><Route path="appointments" element={<PAppointments />} /><Route path="medical-log" element={<MedicalLog />} />
          <Route path="prescriptions" element={<Prescriptions />} /><Route path="test-results" element={<TestResults />} /><Route path="payments" element={<PPayments />} /><Route path="profile" element={<PProfile />} /><Route path="notifications" element={<Notifications />} />
        </Route>
        <Route path="/trainee" element={<Guard role="trainee"><PortalLayout role="trainee" links={TRAINEE_LINKS} bottom={TRAINEE_BOTTOM} /></Guard>}>
          <Route index element={<TOverview />} /><Route path="sessions" element={<TSessions />} /><Route path="appointments" element={<PAppointments />} /><Route path="payments" element={<PPayments />} /><Route path="notifications" element={<Notifications />} /><Route path="profile" element={<TProfile />} />
        </Route>
        <Route path="/doctor" element={<Guard role="doctor"><PortalLayout role="doctor" links={DOCTOR_LINKS} /></Guard>}>
          <Route index element={<DDashboard />} /><Route path="appointments" element={<DAppointments />} /><Route path="patients" element={<DPatients />} /><Route path="schedule" element={<Schedule />} /><Route path="media" element={<MediaLibrary />} /><Route path="website" element={<WebsiteContent />} /><Route path="sessions" element={<DSessions />} /><Route path="trainees" element={<DTrainees />} /><Route path="centers" element={<DCenters />} />
          <Route path="testimonials" element={<DTestimonials />} /><Route path="payments" element={<DPayments />} /><Route path="profile" element={<DProfile />} /><Route path="notifications" element={<Notifications />} /><Route path="settings" element={<DSettings />} />
        </Route>
        <Route path="*" element={<div className="flex min-h-[60vh] items-center justify-center text-center"><div><h1 className="text-3xl font-semibold">Page not found</h1></div></div>} />
      </Routes>
      {!bare && <Footer />}
    </div>
  );
}
