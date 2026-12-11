import { useState } from "react";

export default function Field({ label, ...props }) {
  const isPassword = props.type === "password";
  const [showPassword, setShowPassword] = useState(false);

  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <span className="relative block">
        <input
          {...props}
          type={isPassword && showPassword ? "text" : props.type}
          className={`w-full rounded-xl border border-mist bg-white px-4 py-3 text-base outline-none transition placeholder:text-deep-sea/40 focus:border-ocean focus:ring-2 focus:ring-ocean/20 ${
            isPassword ? "pr-12" : ""
          }`}
        />
        {isPassword && (
          <button
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-3 flex items-center text-deep-sea/60 hover:text-ocean focus-visible:outline-2 focus-visible:outline-ocean"
            onClick={() => setShowPassword((visible) => !visible)}
            type="button"
          >
            <svg aria-hidden="true" fill="none" height="20" viewBox="0 0 24 24" width="20">
              {showPassword ? (
                <>
                  <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
                  <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
                </>
              ) : (
                <>
                  <path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
                  <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a15.7 15.7 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.2 0 2.3-.3 3.3-.7" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
                </>
              )}
            </svg>
          </button>
        )}
      </span>
    </label>
  );
}
