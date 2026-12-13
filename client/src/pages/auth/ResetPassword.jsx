import { Link, useSearchParams } from "react-router-dom";
import AuthShell from "../../components/AuthShell";
import { Alert, btnPrimary } from "../../components/ui";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const firebaseReset = params.get("firebase") === "1";
  return (
    <AuthShell>
      <h2 className="text-xl font-semibold sm:text-2xl">Password reset</h2>
      {firebaseReset ? (
        <div className="mt-5 space-y-4"><Alert tone="green">Firebase has processed the password-reset link. You can now sign in with your new password.</Alert><Link to="/login" className={`${btnPrimary} w-full`}>Go to login</Link></div>
      ) : (
        <div className="mt-5 space-y-4"><Alert>This page only handles password resets completed through Firebase's email link. Request a new link if needed.</Alert><Link to="/forgot-password" className={`${btnPrimary} w-full`}>Request reset link</Link></div>
      )}
    </AuthShell>
  );
}
