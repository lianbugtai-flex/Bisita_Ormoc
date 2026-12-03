import { createContext, useContext, useEffect, useState } from "react";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

async function request(path, options = {}) {
  const res = await fetch(`/api/auth${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(
      data.message || `The server returned HTTP ${res.status}. Check that the backend is running and up to date.`
    );
    error.code = data.code;
    throw error;
  }
  return data;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return setLoading(false);
    request("/me", { headers: { Authorization: `Bearer ${token}` } })
      .then((d) => setUser(d.user))
      .catch(() => localStorage.removeItem("token"))
      .finally(() => setLoading(false));
  }, []);

  const finish = ({ token, user }) => {
    localStorage.setItem("token", token);
    setUser(user);
    return user;
  };

  const login = async (identifier, password) =>
    finish(await request("/login", { method: "POST", body: JSON.stringify({ identifier, password }) }));

  const register = (email, username, password) =>
    request("/register", { method: "POST", body: JSON.stringify({ email, username, password }) });

  const verifyEmail = (token) =>
    request("/verify-email", { method: "POST", body: JSON.stringify({ token }) });

  const resendVerificationEmail = (email) =>
    request("/resend-verification", { method: "POST", body: JSON.stringify({ email }) });

  const authenticatedRequest = (path, options = {}) =>
    request(path, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
      },
    });

  const updateProfile = async (profile) => {
    const data = await authenticatedRequest("/profile", {
      method: "PATCH",
      body: JSON.stringify(profile),
    });
    setUser(data.user);
    return data.user;
  };

  const changePassword = (passwords) =>
    authenticatedRequest("/change-password", {
      method: "POST",
      body: JSON.stringify(passwords),
    });

  const savePlace = async (placeId) => {
    const data = await authenticatedRequest("/saved-places", {
      method: "POST",
      body: JSON.stringify({ placeId }),
    });
    setUser((current) => ({ ...current, savedPlaces: data.savedPlaces }));
    return data.savedPlaces;
  };

  const removeSavedPlace = async (placeId) => {
    const data = await authenticatedRequest(`/saved-places/${encodeURIComponent(placeId)}`, {
      method: "DELETE",
    });
    setUser((current) => ({ ...current, savedPlaces: data.savedPlaces }));
    return data.savedPlaces;
  };

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        verifyEmail,
        resendVerificationEmail,
        updateProfile,
        changePassword,
        savePlace,
        removeSavedPlace,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
