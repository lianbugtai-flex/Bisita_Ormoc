import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { places } from "../data/ormocPlaces.js";

function initials(username = "") {
  return username
    .split(/[ ._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function ProfileDialog({ user, onClose, onSave }) {
  const [username, setUsername] = useState(user.username || "");
  const [email, setEmail] = useState(user.email || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      await onSave({ username, email });
      onClose();
    } catch (requestError) {
      setError(requestError.message || "Unable to update your profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog title="Edit profile" onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm font-semibold text-[#25425d]">
          Username
          <input className="mt-1.5 w-full rounded-xl border border-[#d7e3f0] bg-[#f7f9fc] px-4 py-3 outline-none focus:border-[#3182bd] focus:ring-2 focus:ring-[#3182bd]/15" minLength={3} onChange={(event) => setUsername(event.target.value)} required value={username} />
        </label>
        <label className="block text-sm font-semibold text-[#25425d]">
          Email
          <input className="mt-1.5 w-full rounded-xl border border-[#d7e3f0] bg-[#f7f9fc] px-4 py-3 outline-none focus:border-[#3182bd] focus:ring-2 focus:ring-[#3182bd]/15" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
        </label>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
        <div className="flex justify-end gap-3 pt-2">
          <button className="rounded-xl border border-[#d7e3f0] px-4 py-2.5 font-semibold text-[#25425d]" onClick={onClose} type="button">Cancel</button>
          <button className="rounded-xl bg-[#0b579f] px-5 py-2.5 font-semibold text-white disabled:opacity-60" disabled={saving} type="submit">{saving ? "Saving…" : "Save changes"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function PasswordDialog({ onClose, onSave }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      await onSave({ currentPassword, newPassword });
      onClose();
    } catch (requestError) {
      setError(requestError.message || "Unable to change your password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog title="Change password" onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm font-semibold text-[#25425d]">
          Current password
          <input autoComplete="current-password" className="mt-1.5 w-full rounded-xl border border-[#d7e3f0] bg-[#f7f9fc] px-4 py-3 outline-none focus:border-[#3182bd]" onChange={(event) => setCurrentPassword(event.target.value)} required type="password" value={currentPassword} />
        </label>
        <label className="block text-sm font-semibold text-[#25425d]">
          New password
          <input autoComplete="new-password" className="mt-1.5 w-full rounded-xl border border-[#d7e3f0] bg-[#f7f9fc] px-4 py-3 outline-none focus:border-[#3182bd]" minLength={8} onChange={(event) => setNewPassword(event.target.value)} required type="password" value={newPassword} />
        </label>
        <label className="block text-sm font-semibold text-[#25425d]">
          Confirm new password
          <input autoComplete="new-password" className="mt-1.5 w-full rounded-xl border border-[#d7e3f0] bg-[#f7f9fc] px-4 py-3 outline-none focus:border-[#3182bd]" minLength={8} onChange={(event) => setConfirmPassword(event.target.value)} required type="password" value={confirmPassword} />
        </label>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
        <div className="flex justify-end gap-3 pt-2">
          <button className="rounded-xl border border-[#d7e3f0] px-4 py-2.5 font-semibold text-[#25425d]" onClick={onClose} type="button">Cancel</button>
          <button className="rounded-xl bg-[#0b579f] px-5 py-2.5 font-semibold text-white disabled:opacity-60" disabled={saving} type="submit">{saving ? "Updating…" : "Update password"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function Dialog({ title, children, onClose }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#10263d]/55 p-4" onClick={onClose} role="presentation">
      <section
        aria-labelledby="account-dialog-title"
        aria-modal="true"
        className="max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-8"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <h2 className="text-2xl font-bold text-[#173c5d]" id="account-dialog-title">{title}</h2>
          <button aria-label="Close dialog" className="rounded-lg px-2 py-1 text-xl text-[#71839a] hover:bg-[#f2f6fa]" onClick={onClose} type="button">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}

export default function AccountPage() {
  const { user, updateProfile, changePassword, removeSavedPlace, logout } = useAuth();
  const [dialog, setDialog] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const savedPlaces = places.filter((place) => user?.savedPlaces?.includes(place.id));
  const explorerSince = user?.createdAt
    ? new Date(user.createdAt).getFullYear()
    : new Date().getFullYear();

  const removePlace = async (placeId) => {
    setError("");
    setNotice("");
    try {
      await removeSavedPlace(placeId);
      setNotice("Place removed from My Places.");
    } catch (requestError) {
      setError(requestError.message || "Unable to remove this place.");
    }
  };

  return (
    <div className="mx-auto max-w-[1240px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.17em] text-[#3383c1]">Your account</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#162e47] sm:text-4xl">
            Good day, {user?.username || "Explorer"}
          </h1>
          <p className="mt-2 text-sm text-[#71839a]">Manage your profile and revisit your Ormoc adventures.</p>
        </div>
        <button className="w-fit rounded-xl border border-[#cbdbea] bg-white px-5 py-2.5 text-sm font-bold text-[#0b579f] hover:bg-[#eff5fb]" onClick={() => setDialog("profile")} type="button">
          Edit profile
        </button>
      </div>

      {notice && <p className="mb-4 text-sm font-medium text-emerald-700" role="status">{notice}</p>}
      {error && <p className="mb-4 text-sm font-medium text-rose-700" role="alert">{error}</p>}

      <section className="flex flex-col items-start gap-4 rounded-2xl bg-gradient-to-r from-[#07599f] to-[#287cb8] p-5 text-white shadow-lg shadow-blue-900/10 sm:flex-row sm:items-center sm:px-7 sm:py-6">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white text-lg font-extrabold text-[#07599f]">{initials(user?.username) || "U"}</span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-bold">{user?.username}</h2>
          <p className="mt-1 truncate text-sm text-white/80">{user?.email}</p>
          <p className="mt-2 text-[11px] text-white/70">Explorer since {explorerSince}</p>
        </div>
        <span className="rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold">User</span>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.6fr_0.9fr]">
        <section className="rounded-2xl border border-[#e0e8f0] bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#19364f]">My Places</h2>
              <p className="mt-1 text-xs text-[#71839a]">Your saved Ormoc favorites</p>
            </div>
            <span className="text-[11px] font-bold text-[#3383c1]">{savedPlaces.length} saved</span>
          </div>
          {savedPlaces.length ? (
            <div className="divide-y divide-[#e7edf3]">
              {savedPlaces.map((place) => (
                <div className="flex items-center gap-3 py-3" key={place.id}>
                  <img alt="" className="size-12 shrink-0 rounded-xl object-cover" loading="lazy" src={place.image} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#19364f]">{place.name}</p>
                    <p className="mt-1 text-xs text-[#71839a]">{place.category} · Ormoc City</p>
                  </div>
                  <Link aria-label={`Find ${place.name} on the map`} className="rounded-lg px-2 py-1 text-lg text-[#3383c1] hover:bg-[#f0f6fb]" to="/home/map">›</Link>
                  <button aria-label={`Remove ${place.name} from My Places`} className="rounded-lg px-2 py-1 text-sm text-[#71839a] hover:bg-rose-50 hover:text-rose-700" onClick={() => removePlace(place.id)} type="button">×</button>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-[#f6f9fc] px-5 py-10 text-center">
              <p className="font-semibold text-[#40556c]">No saved places yet</p>
              <p className="mt-1 text-sm text-[#71839a]">Save a recommendation and it will appear here.</p>
              <Link className="mt-4 inline-block text-sm font-bold text-[#0b579f] hover:underline" to="/home/recommendation">Explore recommendations</Link>
            </div>
          )}
        </section>

        <div className="space-y-5">
          <section className="rounded-2xl border border-[#e0e8f0] bg-white p-5 shadow-sm">
            <span className="grid size-10 place-items-center rounded-xl bg-[#eef4ff] text-lg text-[#0b579f]">⌖</span>
            <h2 className="mt-4 font-bold text-[#19364f]">About Bisita Ormoc</h2>
            <p className="mt-2 text-sm leading-6 text-[#71839a]">Your local travel and navigation companion for discovering the best of Ormoc City.</p>
            <p className="mt-3 text-[10px] text-[#9aa9b9]">Bisita Ormoc · Explore locally</p>
          </section>
          <section className="overflow-hidden rounded-2xl border border-[#e0e8f0] bg-white shadow-sm">
            <button className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-bold text-[#25425d] hover:bg-[#f8fafc]" onClick={() => setDialog("password")} type="button">
              <span><span aria-hidden="true" className="mr-3">♙</span>Change password</span>
              <span aria-hidden="true" className="text-lg text-[#71839a]">›</span>
            </button>
            <div className="border-t border-[#e7edf3] px-5 py-3 text-right">
              <button className="text-sm font-bold text-[#cc5656] hover:underline" onClick={logout} type="button">↪ &nbsp;Log out</button>
            </div>
          </section>
        </div>
      </div>

      {dialog === "profile" && (
        <ProfileDialog
          onClose={() => setDialog("")}
          onSave={async (profile) => {
            await updateProfile(profile);
            setNotice("Your profile was updated.");
          }}
          user={user}
        />
      )}
      {dialog === "password" && (
        <PasswordDialog
          onClose={() => setDialog("")}
          onSave={async (passwords) => {
            await changePassword(passwords);
            setNotice("Your password was changed.");
          }}
        />
      )}
    </div>
  );
}
