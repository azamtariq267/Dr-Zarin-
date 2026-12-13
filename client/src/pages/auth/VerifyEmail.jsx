import { useSearchParams, useNavigate } from "react-router-dom";
import AuthShell from "../../components/AuthShell";
import EmailVerificationStep from "../../components/EmailVerificationStep";

const LOGIN = { patient: "/login", doctor: "/doctor-login", trainee: "/trainee-login", admin: "/admin-login" };

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const requestedRole = params.get("role");
  const role = Object.hasOwn(LOGIN, requestedRole) ? requestedRole : "patient";

  const onVerified = () => navigate(LOGIN[role], { replace: true });

  return <AuthShell><EmailVerificationStep role={role} onVerified={onVerified} allowMissingUser /></AuthShell>;
}
