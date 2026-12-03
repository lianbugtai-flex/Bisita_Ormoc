import { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import SplitLayout from "../components/SplitLayout.jsx";
import Field from "../components/Field.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const token = searchParams.get("token");
  const [email, setEmail] = useState(location.state?.email || "");
  const [verified, setVerified] = useState(searchParams.get("verified") === "1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(
    location.state?.deliveryError
      ? location.state.deliveryError
      : ""
  );
  const { verifyEmail, resendVerificationEmail } = useAuth();

  const confirmEmail = async () => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await verifyEmail(token);
      setVerified(true);
      navigate("/verify-email?verified=1", { replace: true });
    } catch (verificationError) {
      setError(verificationError.message);
    } finally {
      setBusy(false);
    }
  };

  const resendEmail = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await resendVerificationEmail(email);
      setNotice(result.message);
    } catch (resendError) {
      setError(resendError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SplitLayout>
      {verified ? (
        <>
          <h1 className="font-display text-3xl font-bold">Gmail verified</h1>
          <p className="mt-2 text-deep-sea/70">
            Your Bisita Ormoc account is ready. You can now sign in with your Gmail or username.
          </p>
          <Link
            to="/signin"
            className="mt-8 block w-full rounded-xl bg-deep-sea px-5 py-3 text-center font-semibold text-white transition hover:bg-ocean"
          >
            Go to sign in
          </Link>
        </>
      ) : (
        <>
          <h1 className="font-display text-3xl font-bold">
            {token ? "Confirm your Gmail" : "Check your Gmail"}
          </h1>
          <p className="mt-2 text-deep-sea/70">
            {token
              ? "Press the button to verify your email address and activate your account."
              : `We sent a verification link${email ? ` to ${email}` : ""}. Open the message and press Verify Gmail to activate your account.`}
          </p>

          {token && (
            <button
              type="button"
              onClick={confirmEmail}
              disabled={busy}
              className="mt-8 w-full rounded-xl bg-deep-sea px-5 py-3 font-semibold text-white transition hover:bg-ocean disabled:opacity-60"
            >
              {busy ? "Verifying…" : "Verify Gmail"}
            </button>
          )}

          {notice && (
            <p role="status" className="mt-5 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}

          <form onSubmit={resendEmail} className="mt-6 space-y-4">
            <Field
              label="Gmail"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl border border-ocean px-5 py-3 font-semibold text-deep-sea transition hover:bg-mist disabled:opacity-60"
            >
              {busy ? "Please wait…" : "Resend verification email"}
            </button>
          </form>
        </>
      )}

      <p className="mt-6 text-center text-sm text-deep-sea/70">
        <Link to="/signin" className="font-semibold text-deep-sea underline">
          Back to sign in
        </Link>
      </p>
    </SplitLayout>
  );
}
