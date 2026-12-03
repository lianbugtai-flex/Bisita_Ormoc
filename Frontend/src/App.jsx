import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import Welcome from "./pages/Welcome.jsx";
import SignIn from "./pages/SignIn.jsx";
import CreateAccount from "./pages/CreateAccount.jsx";
import VerifyEmail from "./pages/VerifyEmail.jsx";
import UserPages from "./pages/UserPages.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";

function UserOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="grid min-h-screen place-items-center text-ocean">Loading…</div>;
  if (!user) return <Navigate to="/signin" replace />;
  return user.role === "user" ? children : <Navigate to="/admin/users" replace />;
}

function AdminOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="grid min-h-screen place-items-center text-ocean">Loading…</div>;
  if (!user) return <Navigate to="/signin" replace />;
  return user.role === "admin" ? children : <Navigate to="/home" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Welcome />} />
      <Route path="/signin" element={<SignIn />} />
      <Route path="/create-account" element={<CreateAccount />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/home/*" element={<UserOnly><UserPages /></UserOnly>} />
      <Route path="/admin/*" element={<AdminOnly><AdminDashboard /></AdminOnly>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
