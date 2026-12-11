import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import SplitLayout from "../components/SplitLayout.jsx";
import Field from "../components/Field.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { getPasswordStrength } from "../utils/passwordStrength.js";

export default function CreateAccount() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", username: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const passwordStrength = getPasswordStrength(form.password);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await register(form.email, form.username, form.password);
      navigate("/verify-email", { state: { email: form.email.trim() } });
    } catch (err) {
      if (err.code === "EMAIL_DELIVERY_FAILED") {
        navigate("/verify-email", {
          state: { email: form.email.trim(), deliveryError: err.message },
        });
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <SplitLayout>
      <h1 className="font-display text-3xl font-bold">Create account</h1>
      <p className="mt-2 text-deep-sea/70">Save places and track your visits around Ormoc.</p>

      <form onSubmit={submit} className="mt-8 space-y-4">
        <Field label="Gmail" type="email" value={form.email} onChange={set("email")} autoComplete="email" required />
        <Field label="Username" value={form.username} onChange={set("username")} autoComplete="username" minLength={3} required />
        <Field label="Password" type="password" value={form.password} onChange={set("password")} autoComplete="new-password" minLength={8} required />
        <div className="-mt-2 space-y-1.5">
          <div
            aria-label={`Password strength: ${passwordStrength.label}`}
            aria-valuemax={3}
            aria-valuemin={1}
            aria-valuenow={passwordStrength.value}
            className="flex gap-1.5"
            role="meter"
          >
            {["weak", "fair", "strong"].map((level, index) => (
              <span
                key={level}
                aria-hidden="true"
                className={`h-1.5 flex-1 rounded-full ${
                  index < passwordStrength.value
                    ? passwordStrength.color
                    : "bg-mist/60"
                }`}
              />
            ))}
          </div>
          <p aria-live="polite" className={`text-xs ${passwordStrength.textColor}`} role="status">
            {form.password
              ? `Password strength: ${passwordStrength.label}. ${passwordStrength.message}`
              : "Use at least 8 characters. Longer passwords are stronger."}
          </p>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-deep-sea px-5 py-3 font-semibold text-white transition hover:bg-ocean disabled:opacity-60">
          {busy ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-deep-sea/70">
        Already have an account?{" "}
        <Link to="/signin" className="font-semibold text-deep-sea underline">Sign in</Link>
      </p>
    </SplitLayout>
  );
}
