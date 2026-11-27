import { Link } from "react-router-dom";

// Left: photo (add your image at Frontend/public/ormoc.jpg). Right: page content.
// On mobile the photo becomes a banner on top.
export default function SplitLayout({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside
        className="relative flex h-56 items-end bg-deep-sea bg-cover bg-center p-6 sm:h-72 lg:h-auto lg:p-12"
        style={{
          backgroundImage:
            "linear-gradient(to top, rgba(8,81,156,.85), rgba(8,81,156,.15)), url('/ormoc.jpg')",
        }}
      >
        <div className="max-w-md text-white">
          <Link to="/" className="font-display text-2xl font-bold sm:text-3xl lg:text-5xl">
            Bisita Ormoc
          </Link>
          <p className="mt-2 text-sm text-white/85 sm:text-base">
            Find places around Ormoc City, save the ones you love, and keep track of your visits.
          </p>
        </div>
      </aside>

      <main className="relative flex items-center justify-center px-5 py-10 pb-24 sm:px-10">
        <div className="w-full max-w-md">{children}</div>
        <button
          type="button"
          className="fixed bottom-4 right-4 rounded-full bg-sky px-5 py-3 text-sm font-semibold text-deep-sea shadow-lg transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-deep-sea"
          onClick={() => alert("Need help? Email support@bisitaormoc.ph")}
        >
          Need help?
        </button>
      </main>
    </div>
  );
}
