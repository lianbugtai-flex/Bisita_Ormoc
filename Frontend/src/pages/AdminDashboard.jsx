import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { places } from "../data/ormocPlaces.js";
import api from "../api.js";

const pageSize = 5;

const sections = [
  { id: "overview", label: "Overview", icon: "▦", eyebrow: "Workspace" },
  { id: "users", label: "User management", icon: "♧", eyebrow: "Management" },
  { id: "notifications", label: "Notifications", icon: "♧", eyebrow: "Communications" },
  { id: "support", label: "Support inbox", icon: "➤", eyebrow: "User care" },
  { id: "photo-approval", label: "Photo approval", icon: "▧", eyebrow: "Content" },
  { id: "account", label: "Account", icon: "♙", eyebrow: "Administrator" },
];

function initials(username = "") {
  return username
    .split(/[ ._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function downloadCsv(users) {
  const rows = [
    ["Username", "Email", "Status", "Joined"],
    ...users.map((user) => [
      user.username,
      user.email,
      user.status,
      formatDate(user.createdAt),
    ]),
  ];
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const value = String(cell);
          const safeValue = /^[=+\-@]/.test(value) ? `'${value}` : value;
          return `"${safeValue.replaceAll('"', '""')}"`;
        })
        .join(",")
    )
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  link.download = "bisita-ormoc-users.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

function UserManagement() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [openActions, setOpenActions] = useState("");

  const loadUsers = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const { data } = await api.get("/admin/users");
      setUsers(data.users);
    } catch (error) {
      setLoadError(error.response?.data?.message || "Unable to load users.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((user) => {
      const matchesSearch =
        !query ||
        user.username.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query);
      return matchesSearch && (statusFilter === "all" || user.status === statusFilter);
    });
  }, [users, search, statusFilter]);
  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const visibleUsers = filteredUsers.slice((page - 1) * pageSize, page * pageSize);
  const firstPageNumber = Math.max(1, Math.min(page - 2, pageCount - 4));
  const pageNumbers = Array.from(
    { length: Math.min(pageCount, 5) },
    (_, index) => firstPageNumber + index
  );

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const changeStatus = async (user) => {
    const status = user.status === "active" ? "deactivated" : "active";
    try {
      const { data } = await api.patch(`/admin/users/${user.id}`, { status });
      setUsers((current) => current.map((item) => item.id === user.id ? data.user : item));
      setNotice(`User ${status === "active" ? "activated" : "deactivated"}.`);
      setOpenActions("");
    } catch (error) {
      setNotice(error.response?.data?.message || "Unable to update user status.");
    }
  };

  return (
    <>
      <div className="mb-6">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-ocean">Management</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">User management</h1>
        <p className="mt-2 text-sm text-slate-500">Search, review, and manage registered user accounts.</p>
      </div>

      {notice && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-mist bg-white px-4 py-3 text-sm" role="status">
          <span>{notice}</span>
          <button aria-label="Dismiss message" className="text-deep-sea/60" onClick={() => setNotice("")} type="button">×</button>
        </div>
      )}

      <section className="overflow-visible rounded-2xl border border-[#dce6f0] bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
          <label className="flex min-w-0 flex-1 items-center gap-3 rounded-lg border border-mist bg-cloud px-3 py-2.5 text-sm text-deep-sea/50 sm:max-w-md">
            <span aria-hidden="true">⌕</span>
            <input
              aria-label="Search users"
              className="w-full bg-transparent outline-none placeholder:text-deep-sea/40"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search users…"
              value={search}
            />
          </label>
          <select
            aria-label="Filter by status"
            className="rounded-lg border border-mist bg-white px-3 py-2.5 text-sm font-semibold text-deep-sea outline-none focus:border-ocean"
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            value={statusFilter}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="deactivated">Deactivated</option>
          </select>
          <button
            className="rounded-lg border border-mist px-4 py-2.5 text-sm font-semibold text-deep-sea hover:bg-cloud"
            onClick={() => downloadCsv(filteredUsers)}
            type="button"
          >
            Export
          </button>
        </div>

        {loadError && (
          <div className="m-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {loadError}{" "}
            <button className="font-semibold underline" onClick={loadUsers} type="button">Retry</button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="bg-[#f5f8fb] text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3.5">User</th>
                <th className="px-4 py-3.5">Email</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Joined</th>
                <th className="px-4 py-3.5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-600">
              {loading ? (
                <tr><td className="px-4 py-10 text-center" colSpan="5">Loading users…</td></tr>
              ) : visibleUsers.length ? (
                visibleUsers.map((user) => (
                  <tr className="hover:bg-cloud/50" key={user.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#e1eef7] text-[10px] font-semibold text-ocean">
                          {initials(user.username)}
                        </span>
                        <span className="font-bold text-slate-800">{user.username}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">{user.email}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        user.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                      }`}>
                        {user.status === "active" ? "Active" : "Deactivated"}
                      </span>
                    </td>
                    <td className="px-4 py-3">{formatDate(user.createdAt)}</td>
                    <td className="relative px-4 py-3 text-center">
                      <button
                        aria-expanded={openActions === user.id}
                        aria-label={`Actions for ${user.username}`}
                        className="rounded-lg px-3 py-1 text-lg text-slate-500 hover:bg-cloud"
                        onClick={() => setOpenActions(openActions === user.id ? "" : user.id)}
                        type="button"
                      >
                        •••
                      </button>
                      {openActions === user.id && (
                        <div className="absolute right-8 top-10 z-10 w-40 rounded-xl border border-mist bg-white p-1 text-left shadow-lg">
                          <button
                            className="w-full rounded-lg px-3 py-2 text-left hover:bg-cloud"
                            onClick={() => changeStatus(user)}
                            type="button"
                          >
                            {user.status === "active" ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="px-4 py-12 text-center text-sm text-slate-500" colSpan="5">
                    {users.length ? "No users match your search." : "No registered users yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 text-[10px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Showing {filteredUsers.length ? (page - 1) * pageSize + 1 : 0}–
            {Math.min(page * pageSize, filteredUsers.length)} of {filteredUsers.length}
          </span>
          <div aria-label="Pagination" className="flex items-center justify-end gap-1">
            <button
              aria-label="Previous page"
              className="size-7 rounded border border-slate-200 disabled:opacity-40"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              type="button"
            >
              ‹
            </button>
            {pageNumbers.map((pageNumber) => (
              <button
                aria-current={pageNumber === page ? "page" : undefined}
                className={`size-7 rounded border ${
                  pageNumber === page ? "border-ocean bg-ocean font-bold text-white" : "border-slate-200 hover:bg-cloud"
                }`}
                key={pageNumber}
                onClick={() => setPage(pageNumber)}
                type="button"
              >
                {pageNumber}
              </button>
            ))}
            <button
              aria-label="Next page"
              className="size-7 rounded border border-slate-200 disabled:opacity-40"
              disabled={page >= pageCount}
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              type="button"
            >
              ›
            </button>
          </div>
        </div>
      </section>
    </>
  );
}

function PendingPhotoCard({ photo, processing, onApprove, onReject }) {
  const [imageUrl, setImageUrl] = useState("");
  const [imageError, setImageError] = useState("");
  const placeName = places.find((place) => place.id === photo.placeId)?.name || photo.placeId;

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    api.get(`/admin/photos/${photo.id}/image`, { responseType: "blob" })
      .then(({ data }) => {
        objectUrl = URL.createObjectURL(data);
        if (active) setImageUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch((error) => {
        if (active) {
          setImageError(error.response?.data?.message || "Unable to load this photo.");
        }
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photo.id]);

  return (
    <article className="overflow-hidden rounded-2xl border border-[#dce6f0] bg-white shadow-sm">
      {imageUrl ? (
        <img alt={`Photo submitted for ${placeName}`} className="aspect-[4/3] w-full bg-cloud object-cover" src={imageUrl} />
      ) : (
        <div className="grid aspect-[4/3] place-items-center bg-cloud px-4 text-center text-xs text-slate-500">
          {imageError || "Loading photo…"}
        </div>
      )}
      <div className="p-4">
        <h2 className="font-bold text-slate-800">{placeName}</h2>
        <p className="mt-1 text-xs text-slate-500">
          Submitted by {photo.username} · {formatDate(photo.createdAt)}
        </p>
        <div className="mt-4 flex gap-2">
          <button
            className="flex-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            disabled={processing || Boolean(imageError)}
            onClick={() => onApprove(photo)}
            type="button"
          >
            Approve
          </button>
          <button
            className="flex-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
            disabled={processing}
            onClick={() => onReject(photo)}
            type="button"
          >
            Reject & delete
          </button>
        </div>
      </div>
    </article>
  );
}

function PhotoApproval() {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [processingId, setProcessingId] = useState("");

  const loadPhotos = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/admin/photos/pending");
      setPhotos(data.photos);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load pending photos.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPhotos();
  }, []);

  const reviewPhoto = async (photo, action) => {
    setProcessingId(photo.id);
    setError("");
    setNotice("");
    try {
      if (action === "approve") {
        await api.post(`/admin/photos/${photo.id}/approve`);
        setNotice("Photo approved and now visible at its place.");
      } else {
        await api.delete(`/admin/photos/${photo.id}`);
        setNotice("Photo rejected and permanently deleted.");
      }
      setPhotos((current) => current.filter((item) => item.id !== photo.id));
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to review this photo.");
    } finally {
      setProcessingId("");
    }
  };

  return (
    <>
      <div className="mb-6">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-ocean">Content</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">Photo approval</h1>
        <p className="mt-2 text-sm text-slate-500">Review visitor submissions before they appear in place galleries.</p>
      </div>
      {notice && <p className="mb-4 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm text-emerald-800" role="status">{notice}</p>}
      {error && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          <span>{error}</span>
          <button className="shrink-0 font-semibold underline" onClick={loadPhotos} type="button">Retry</button>
        </div>
      )}
      {loading ? (
        <p className="rounded-2xl border border-[#dce6f0] bg-white p-10 text-center text-sm text-slate-500">Loading photo submissions…</p>
      ) : photos.length ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {photos.map((photo) => (
            <PendingPhotoCard
              key={photo.id}
              onApprove={(item) => reviewPhoto(item, "approve")}
              onReject={(item) => reviewPhoto(item, "reject")}
              photo={photo}
              processing={processingId === photo.id}
            />
          ))}
        </div>
      ) : (
        <section className="grid min-h-56 place-items-center rounded-2xl border border-[#dce6f0] bg-white p-8 text-center shadow-sm">
          <div>
            <span aria-hidden="true" className="text-3xl text-ocean">▧</span>
            <p className="mt-3 font-semibold text-deep-sea">No photos waiting for approval</p>
            <p className="mt-1 text-sm text-slate-500">New visitor submissions will appear here.</p>
          </div>
        </section>
      )}
    </>
  );
}

function NotificationManagement() {
  const [notifications, setNotifications] = useState([]);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadNotifications = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/admin/notifications");
      setNotifications(data.notifications);
    } catch (loadError) {
      setError(loadError.response?.data?.message || "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const sendNotification = async (event) => {
    event.preventDefault();
    setSending(true);
    setError("");
    setSuccess("");
    try {
      await api.post("/admin/notifications", { title, message });
      setTitle("");
      setMessage("");
      setSuccess("Notification sent to all users.");
      await loadNotifications();
    } catch (sendError) {
      setError(sendError.response?.data?.message || "Unable to send notification.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mb-6">
      <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-ocean">Communications</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">Notifications</h1>

      <form className="mt-6 rounded-2xl border border-[#dce6f0] bg-white p-5 shadow-sm" onSubmit={sendNotification}>
        <h2 className="font-bold text-deep-sea">Send an update to all users</h2>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-semibold text-[#25425d]">Title</span>
          <input
            className="w-full rounded-xl border border-[#d7e3f0] px-4 py-3 text-sm outline-none focus:border-ocean focus:ring-2 focus:ring-ocean/15"
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Notification title"
            required
            value={title}
          />
        </label>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-semibold text-[#25425d]">Message</span>
          <textarea
            className="min-h-28 w-full resize-y rounded-xl border border-[#d7e3f0] px-4 py-3 text-sm outline-none focus:border-ocean focus:ring-2 focus:ring-ocean/15"
            maxLength={1000}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Share an update with all regular users..."
            required
            value={message}
          />
        </label>
        {error && <p className="mt-3 text-sm font-medium text-red-600" role="alert">{error}</p>}
        {success && <p className="mt-3 text-sm font-medium text-emerald-700" role="status">{success}</p>}
        <button
          className="mt-4 rounded-xl bg-deep-sea px-5 py-3 text-sm font-bold text-white transition hover:bg-ocean disabled:cursor-not-allowed disabled:opacity-60"
          disabled={sending}
          type="submit"
        >
          {sending ? "Sending..." : "Send notification"}
        </button>
      </form>

      <section className="mt-6 rounded-2xl border border-[#dce6f0] bg-white shadow-sm">
        <div className="border-b border-[#e8eef4] px-5 py-4">
          <h2 className="font-bold text-deep-sea">Sent notifications</h2>
        </div>
        {loading ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">Loading notifications...</p>
        ) : notifications.length ? (
          notifications.map((notification) => (
            <article className="border-b border-[#edf2f6] px-5 py-4 last:border-b-0" key={notification.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-bold text-deep-sea">{notification.title}</p>
                <time className="text-xs text-slate-500">{new Date(notification.createdAt).toLocaleString()}</time>
              </div>
              <p className="mt-1 text-sm leading-6 text-[#52677e]">{notification.message}</p>
              <p className="mt-2 text-[11px] font-semibold text-ocean">Sent by {notification.sentBy}</p>
            </article>
          ))
        ) : (
          <p className="px-5 py-10 text-center text-sm text-slate-500">No notifications sent yet.</p>
        )}
      </section>
    </div>
  );
}

function AdminAccount({ user, updateProfile, changePassword, onSignOut }) {
  const [username, setUsername] = useState(user?.username || "");
  const [email, setEmail] = useState(user?.email || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const saveProfile = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setSavingProfile(true);
    try {
      await updateProfile({ username, email });
      setNotice("Account details updated.");
    } catch (saveError) {
      setError(saveError.message || "Unable to update account details.");
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setNotice("Password updated.");
    } catch (saveError) {
      setError(saveError.message || "Unable to change password.");
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-ocean">Administrator</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">Account</h1>
      <p className="mt-2 text-sm text-slate-600">Manage your administrator profile and sign-in security.</p>

      {error && <p className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</p>}
      {notice && <p className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700" role="status">{notice}</p>}

      <form className="mt-6 rounded-2xl border border-[#dce6f0] bg-white p-5 shadow-sm sm:p-6" onSubmit={saveProfile}>
        <h2 className="text-lg font-bold text-deep-sea">Profile details</h2>
        <label className="mt-4 block text-sm font-semibold text-[#25425d]">
          Username
          <input className="mt-1.5 w-full rounded-xl border border-[#d7e3f0] px-4 py-3 outline-none focus:border-ocean" minLength={3} onChange={(event) => setUsername(event.target.value)} required value={username} />
        </label>
        <label className="mt-4 block text-sm font-semibold text-[#25425d]">
          Email
          <input className="mt-1.5 w-full rounded-xl border border-[#d7e3f0] px-4 py-3 outline-none focus:border-ocean" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
        </label>
        <p className="mt-3 text-xs text-slate-500">Role: Administrator</p>
        <button className="mt-5 rounded-xl bg-deep-sea px-5 py-3 text-sm font-bold text-white hover:bg-ocean disabled:opacity-60" disabled={savingProfile} type="submit">
          {savingProfile ? "Saving..." : "Save profile"}
        </button>
      </form>

      <form className="mt-5 rounded-2xl border border-[#dce6f0] bg-white p-5 shadow-sm sm:p-6" onSubmit={savePassword}>
        <h2 className="text-lg font-bold text-deep-sea">Change password</h2>
        <label className="mt-4 block text-sm font-semibold text-[#25425d]">
          Current password
          <input autoComplete="current-password" className="mt-1.5 w-full rounded-xl border border-[#d7e3f0] px-4 py-3 outline-none focus:border-ocean" onChange={(event) => setCurrentPassword(event.target.value)} required type="password" value={currentPassword} />
        </label>
        <label className="mt-4 block text-sm font-semibold text-[#25425d]">
          New password
          <input autoComplete="new-password" className="mt-1.5 w-full rounded-xl border border-[#d7e3f0] px-4 py-3 outline-none focus:border-ocean" minLength={8} onChange={(event) => setNewPassword(event.target.value)} required type="password" value={newPassword} />
        </label>
        <label className="mt-4 block text-sm font-semibold text-[#25425d]">
          Confirm new password
          <input autoComplete="new-password" className="mt-1.5 w-full rounded-xl border border-[#d7e3f0] px-4 py-3 outline-none focus:border-ocean" minLength={8} onChange={(event) => setConfirmPassword(event.target.value)} required type="password" value={confirmPassword} />
        </label>
        <button className="mt-5 rounded-xl border border-[#cbdbea] px-5 py-3 text-sm font-bold text-deep-sea hover:bg-cloud disabled:opacity-60" disabled={savingPassword} type="submit">
          {savingPassword ? "Updating..." : "Update password"}
        </button>
      </form>

      <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#f1d8d8] bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-bold text-slate-900">Sign out</h2>
          <p className="mt-1 text-sm text-slate-600">You’ll be asked to confirm before your session ends.</p>
        </div>
        <button className="rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-bold text-rose-700 hover:bg-rose-50" onClick={onSignOut} type="button">
          Sign out
        </button>
      </section>
    </div>
  );
}

function SignOutConfirmation({ onCancel, onConfirm }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#10263d]/55 p-4" onClick={onCancel} role="presentation">
      <section
        aria-labelledby="sign-out-title"
        aria-modal="true"
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <h2 className="text-lg font-bold text-slate-900" id="sign-out-title">Sign out of your account?</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">You will need to sign in again to access the admin dashboard.</p>
        <div className="mt-6 flex justify-end gap-3">
          <button className="rounded-xl border border-[#d7e3f0] px-4 py-2.5 text-sm font-semibold text-[#25425d] hover:bg-cloud" onClick={onCancel} type="button">Cancel</button>
          <button className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700" onClick={onConfirm} type="button">Sign out</button>
        </div>
      </section>
    </div>
  );
}

function EmptySection({ section }) {
  return (
    <div className="mb-6">
      <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-ocean">{section.eyebrow}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{section.label}</h1>
      <section className="mt-6 grid min-h-64 place-items-center rounded-2xl border border-[#dce6f0] bg-white p-8 text-center shadow-sm">
        <div>
          <span aria-hidden="true" className="text-3xl text-ocean">{section.icon}</span>
          <p className="mt-3 font-semibold text-deep-sea">{section.label} is not set up yet</p>
          <p className="mt-1 text-sm text-slate-500">This section is ready for a future update.</p>
        </div>
      </section>
    </div>
  );
}

export default function AdminDashboard() {
  const { user, logout, updateProfile, changePassword } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const sectionId = location.pathname.split("/")[2] || "users";
  const activeSection = sections.find((section) => section.id === sectionId) || sections[1];

  useEffect(() => {
    if (!sections.some((section) => section.id === sectionId)) {
      navigate("/admin/users", { replace: true });
    }
  }, [navigate, sectionId]);

  return (
    <div className="min-h-screen bg-cloud text-deep-sea">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-mist bg-white px-4 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <img alt="" className="size-10 shrink-0 rounded-xl object-cover" src="/images/bisita-ormoc-logo.png" />
          <span className="whitespace-nowrap text-lg font-bold">
            Bisita <span className="font-normal text-ocean">Ormoc</span>
          </span>
        </div>
        <div className="flex items-center">
          <Link
            aria-label="Open admin account"
            className="grid size-10 place-items-center rounded-full bg-mist font-bold text-deep-sea"
            title={`Open ${user?.username || "admin"} account`}
            to="/admin/account"
          >
            {initials(user?.username) || "AD"}
          </Link>
        </div>
      </header>

      <div className="flex min-h-[calc(100vh-4rem)] flex-col md:flex-row">
        <aside className="w-full shrink-0 border-b border-mist bg-white px-3 py-4 md:sticky md:top-16 md:h-[calc(100vh-4rem)] md:self-start md:overflow-y-auto md:w-60 md:border-b-0 md:border-r md:px-3 md:py-6">
          <div className="mb-4 flex items-center gap-3 border-b border-mist px-2 pb-4">
            <span className="grid size-10 place-items-center rounded-full bg-mist font-bold">{initials(user?.username) || "AD"}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{user?.username || "Admin"}</p>
              <span className="mt-1 inline-block rounded-full bg-[#e1eef7] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ocean">
                Admin
              </span>
            </div>
          </div>
          <nav aria-label="Admin navigation" className="grid grid-cols-2 gap-1 md:block">
            {sections.map((section) => (
              <Link
                aria-current={activeSection.id === section.id ? "page" : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium ${
                  activeSection.id === section.id
                    ? "bg-[#e6f0f9] font-bold text-deep-sea"
                    : "text-deep-sea/70 hover:bg-cloud"
                }`}
                key={section.id}
                to={`/admin/${section.id}`}
              >
                <span aria-hidden="true" className="w-5 text-center text-base">{section.icon}</span>
                <span>{section.label}</span>
              </Link>
            ))}
          </nav>
          <div className="mt-5 hidden rounded-xl bg-[#eef2ff] p-4 md:block">
            <span aria-hidden="true" className="text-lg">⬡</span>
            <p className="mt-2 text-xs font-bold">Admin workspace</p>
            <p className="mt-1 text-[10px] text-deep-sea/60">Management portal</p>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-7 sm:px-7 lg:px-10 lg:py-10">
          <div className="mx-auto max-w-7xl">
            {activeSection.id === "users" ? (
              <UserManagement />
            ) : activeSection.id === "photo-approval" ? (
              <PhotoApproval />
            ) : activeSection.id === "notifications" ? (
              <NotificationManagement />
            ) : activeSection.id === "account" ? (
              <AdminAccount
                changePassword={changePassword}
                onSignOut={() => setConfirmSignOut(true)}
                updateProfile={updateProfile}
                user={user}
              />
            ) : (
              <EmptySection section={activeSection} />
            )}
          </div>
        </main>
      </div>
      {confirmSignOut && (
        <SignOutConfirmation
          onCancel={() => setConfirmSignOut(false)}
          onConfirm={logout}
        />
      )}
    </div>
  );
}
