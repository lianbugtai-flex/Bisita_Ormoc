import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import HelpButton from "./HelpButton.jsx";
import WeatherCard from "./WeatherCard.jsx";
import api from "../api.js";

const navigation = [
  { path: "/home/map", label: "Map", icon: "◫" },
  { path: "/home/recommendation", label: "Recommendation", icon: "☆" },
  { path: "/home/account", label: "Account", icon: "♙" },
];

function initials(username = "") {
  return username
    .split(/[ ._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function UserLayout({ user, search, onSearchChange, children, isMapPage }) {
  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const loadNotifications = async () => {
      try {
        const { data } = await api.get("/notifications");
        if (active) setNotifications(data.notifications);
      } catch {
        if (active) setNotifications([]);
      }
    };
    loadNotifications();
    const interval = window.setInterval(loadNotifications, 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user]);

  const unreadCount = notifications.filter((notification) => !notification.read).length;

  const openNotifications = async () => {
    setNotificationsOpen((current) => !current);
  };

  const markAllRead = async () => {
    await Promise.all(
      notifications
        .filter((notification) => !notification.read)
        .map((notification) => api.patch(`/notifications/${notification.id}/read`))
    );
    setNotifications((current) =>
      current.map((notification) => ({ ...notification, read: true }))
    );
  };

  return (
    <div className="min-h-screen bg-[#f5f8fc] text-[#152b43]">
      <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-[#dce6f0] bg-white px-4 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <Link aria-label="Bisita Ormoc home" className="flex shrink-0 items-center gap-3" to="/home/map">
            <img alt="" className="size-10 rounded-xl object-cover shadow-lg shadow-blue-900/20" src="/images/bisita-ormoc-logo.png" />
            <span className="whitespace-nowrap text-lg font-bold text-[#124b7e]">
              Bisita <span className="font-normal text-[#287cb8]">Ormoc</span>
            </span>
          </Link>
          <label className="ml-5 hidden max-w-md flex-1 items-center gap-3 rounded-xl border border-[#d7e3f0] bg-[#f1f5ff] px-4 py-2.5 text-[#68809a] md:flex">
            <span aria-hidden="true">⌕</span>
            <input
              aria-label="Search Ormoc places"
              className="w-full bg-transparent text-sm outline-none placeholder:text-[#8fa0b4]"
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search Bisita Ormoc"
              value={search}
            />
          </label>
        </div>
        <div className="relative flex shrink-0 items-center gap-2">
          {!isMapPage && <HelpButton />}
          <button
            aria-expanded={notificationsOpen}
            aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
            className="relative grid size-10 shrink-0 place-items-center rounded-full border border-[#d7e3f0] bg-white text-lg text-[#07599f]"
            onClick={openNotifications}
            type="button"
          >
            <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 24 24">
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 20h4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
            </svg>
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-[#07599f] px-1 text-[10px] font-bold text-white">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>
          {notificationsOpen && (
            <div className="absolute right-12 top-[calc(100%+0.75rem)] z-[1100] w-[min(340px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[#dce6f0] bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#e8eef4] px-4 py-3">
                <b className="text-sm text-[#19364f]">Notifications</b>
                {unreadCount > 0 && (
                  <button className="text-xs font-bold text-[#07599f]" onClick={markAllRead} type="button">Mark all read</button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto">
                {notifications.length ? notifications.map((notification) => (
                  <div className={`border-b border-[#edf2f6] px-4 py-3 ${notification.read ? "" : "bg-[#eef5fb]"}`} key={notification.id}>
                    <p className="text-sm font-bold text-[#19364f]">{notification.title}</p>
                    <p className="mt-1 text-xs leading-5 text-[#63768a]">{notification.message}</p>
                    <p className="mt-1 text-[10px] text-[#8a9bad]">{new Date(notification.createdAt).toLocaleString()}</p>
                  </div>
                )) : (
                  <p className="px-4 py-8 text-center text-xs text-[#71839a]">No notifications yet.</p>
                )}
              </div>
            </div>
          )}
          <Link
            aria-label={`Open ${user?.username || "user"} account`}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-[#dcecf6] font-bold text-[#07599f]"
            to="/home/account"
          >
            {initials(user?.username) || "U"}
          </Link>
        </div>
      </header>

      <div className="flex min-h-[calc(100vh-72px)] flex-col md:flex-row">
        <aside className="fixed inset-x-0 bottom-0 z-40 flex w-full shrink-0 flex-col border-t border-[#dce6f0] bg-white px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgb(15_35_55/8%)] md:static md:min-h-[calc(100vh-72px)] md:w-[238px] md:border-r md:border-t-0 md:px-4 md:py-7 md:shadow-none">
          <div className="hidden px-3 pb-5 md:block">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.17em] text-[#3383c1]">Explore Ormoc</p>
            <p className="mt-2 text-sm text-[#40556c]">Your city companion</p>
          </div>

          <nav aria-label="Explore Ormoc" className="grid grid-cols-3 gap-1 md:block">
            {navigation.map((item) => (
              <NavLink
                className={({ isActive }) =>
                  `flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition md:flex-row md:gap-3 md:px-3 md:py-3 md:text-sm ${
                    isActive
                      ? "bg-[#e6f0f9] text-[#0b579f]"
                      : "text-[#61768e] hover:bg-[#f4f7fb]"
                  }`
                }
                key={item.path}
                to={item.path}
              >
                <span aria-hidden="true" className="w-5 text-center text-base md:text-lg">{item.icon}</span>
                <span className="max-w-full truncate">{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <Link
            className="mt-4 hidden items-center justify-between border-t border-[#e1e9f1] px-3 pt-5 text-xs font-semibold text-[#3383c1] hover:text-[#07599f] md:flex"
            to="/home/account"
          >
            Welcome &amp; account access <span aria-hidden="true">›</span>
          </Link>

          <WeatherCard isMapPage={isMapPage} />
        </aside>

        <main className={`min-w-0 flex-1 ${isMapPage ? "" : "pb-20 md:pb-0"}`}>{children}</main>
      </div>
    </div>
  );
}
