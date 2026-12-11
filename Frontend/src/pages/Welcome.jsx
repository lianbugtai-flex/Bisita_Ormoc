import { Link } from "react-router-dom";
import SplitLayout from "../components/SplitLayout.jsx";

export default function Welcome() {
  return (
    <SplitLayout>
      <div className="flex items-center gap-3">
        <img
          alt=""
          aria-hidden="true"
          className="h-12 w-12 shrink-0 rounded-xl object-cover"
          src="/images/bisita-ormoc-logo.png"
        />
        <h1 className="font-display text-3xl font-bold sm:text-4xl">Welcome to Bisita Ormoc</h1>
      </div>
      <p className="mt-3 text-deep-sea/70">
        Your local guide to Ormoc City. Explore places, save your favorites, and see where you have been.
      </p>
      <div className="mt-8 grid gap-3">
        <Link to="/signin" className="rounded-xl bg-deep-sea px-5 py-3 text-center font-semibold text-white transition hover:bg-ocean">
          Sign in
        </Link>
        <Link to="/create-account" className="rounded-xl border border-ocean px-5 py-3 text-center font-semibold text-deep-sea transition hover:bg-mist">
          Create account
        </Link>
      </div>
    </SplitLayout>
  );
}
