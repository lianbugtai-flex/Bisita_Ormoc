import { Link, NavLink } from "react-router-dom";
import HelpButton from "./HelpButton.jsx";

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
            <span className="rounded border border-[#d2ddeb] bg-white px-1.5 text-xs">⌘ K</span>
          </label>
        </div>
        <Link
          aria-label={`Open ${user?.username || "user"} account`}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-[#dcecf6] font-bold text-[#07599f]"
          to="/home/account"
        >
          {initials(user?.username) || "U"}
        </Link>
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

          <div className="mt-auto hidden rounded-2xl bg-gradient-to-br from-[#07599f] to-[#3188bd] p-4 text-white shadow-lg shadow-blue-900/15 md:block">
            <p className="text-xs font-bold uppercase tracking-wide text-white/75">Explore locally</p>
            <p className="mt-2 text-sm font-bold">Ormoc City</p>
            <p className="mt-1 text-[11px] text-white/80">Discover places around your city</p>
          </div>
        </aside>

        <main className={`min-w-0 flex-1 ${isMapPage ? "" : "pb-20 md:pb-0"}`}>{children}</main>
      </div>
      <HelpButton />
    </div>
  );
}
