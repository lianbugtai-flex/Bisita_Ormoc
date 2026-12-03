import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import SplitLayout from "../components/SplitLayout.jsx";
import Field from "../components/Field.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export default function SignIn() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setVerificationRequired(false);
    setBusy(true);
    try {
      const user = await login(identifier, password);
      navigate(user.role === "admin" ? "/admin/users" : "/home/map");
    } catch (err) {
      if (err.code === "EMAIL_NOT_VERIFIED") {
        setVerificationRequired(true);
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <SplitLayout>
      <h1 className="font-display text-3xl font-bold">Sign in</h1>
      <p className="mt-2 text-deep-sea/70">Use your Gmail or username.</p>

      <form onSubmit={submit} className="mt-8 space-y-4">
        <Field label="Gmail or username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" required />
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Password</span>
          <span className="relative block">
            <input
              autoComplete="current-password"
              className="w-full rounded-xl border border-mist bg-white px-4 py-3 pr-12 text-base outline-none transition placeholder:text-deep-sea/40 focus:border-ocean focus:ring-2 focus:ring-ocean/20"
              onChange={(e) => setPassword(e.target.value)}
              required
              type={showPassword ? "text" : "password"}
              value={password}
            />
            <button
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-3 flex items-center text-deep-sea/60 hover:text-ocean focus-visible:outline-2 focus-visible:outline-ocean"
              onClick={() => setShowPassword((visible) => !visible)}
              type="button"
            >
              <svg aria-hidden="true" fill="none" height="20" viewBox="0 0 24 24" width="20">
                {showPassword ? (
                  <>
                    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
                    <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
                  </>
                ) : (
                  <>
                    <path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
                    <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a15.7 15.7 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.2 0 2.3-.3 3.3-.7" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
                  </>
                )}
              </svg>
            </button>
          </span>
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        {verificationRequired && (
          <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Verify your Gmail before signing in.{" "}
            <Link to="/verify-email" className="font-semibold underline">
              Resend verification email
            </Link>
          </p>
        )}
        <button disabled={busy} className="w-full rounded-xl bg-deep-sea px-5 py-3 font-semibold text-white transition hover:bg-ocean disabled:opacity-60">
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-deep-sea/70">
        New to Bisita Ormoc?{" "}
        <Link to="/create-account" className="font-semibold text-deep-sea underline">Create account</Link>
      </p>
    </SplitLayout>
  );
}
