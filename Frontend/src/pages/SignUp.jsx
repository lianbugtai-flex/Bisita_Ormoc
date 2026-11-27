import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import PasswordInput from "../components/PasswordInput";
import { useAuth } from "../context/AuthContext";

export default function SignUp() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", username: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await register(form.email, form.username, form.password);
      navigate("/home");
    } catch (err) {
      setError(err.response?.data?.message || "Cannot reach the server");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout image="/images/signup.jpg" badge="JOIN THE COMMUNITY" headline="Your Ormoc adventure starts here." showBack>
      <h2>Create your account</h2>
      <p className="muted">A few details and you’re ready to explore.</p>
      <form onSubmit={submit}>
        <label>Gmail</label>
        <input type="email" name="email" placeholder="you@gmail.com" onChange={change} required />
        <label>Username</label>
        <input name="username" placeholder="Choose a username" onChange={change} required />
        <label>Password</label>
        <PasswordInput name="password" minLength={8} onChange={change} required />
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={loading}>{loading ? "Creating..." : "Create Account"}</button>
      </form>
      <p className="switch">Already have an account? <Link to="/signin">Sign in</Link></p>
    </AuthLayout>
  );
}
