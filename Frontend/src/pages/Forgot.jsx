import { useState } from "react";
import { Link } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import api from "../api";

export default function Forgot() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    try {
      setMsg((await api.post("/auth/forgot", { email })).data.message);
    } catch {
      setMsg("Cannot reach the server");
    }
  };

  return (
    <AuthLayout image="/images/signin.jpg" badge="WELCOME BACK" headline="Pick up where you left off." showBack>
      <h2>Reset password</h2>
      <p className="muted">Enter your Gmail and we’ll send instructions.</p>
      <form onSubmit={submit}>
        <label>Gmail</label>
        <input type="email" placeholder="you@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        {msg && <p className="muted" style={{ marginTop: 12 }}>{msg}</p>}
        <button className="btn primary">Send instructions</button>
      </form>
      <p className="switch"><Link to="/signin">Back to sign in</Link></p>
    </AuthLayout>
  );
}
