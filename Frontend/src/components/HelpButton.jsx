import { useState } from "react";

const FAQ = [
  ["How do I create an account?", "Tap “Create free account” and enter your Gmail, a username and a password (8+ characters)."],
  ["Can I sign in with my username?", "Yes. The sign in field accepts either your Gmail or your username."],
  ["I forgot my password.", "Use “Forgot password?” on the sign in page and enter your Gmail."],
  ["Are my saved places private?", "Yes. Your saved places and visits are tied to your account."],
];

export default function HelpButton({ iconOnly = false }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative shrink-0">
      {open && (
        <div className="absolute right-0 top-[calc(100%+0.75rem)] z-[60] w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-[#dce6f0] bg-white p-4 text-[#25425d] shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <b className="text-sm">Need help?</b>
            <button className="rounded-lg px-2 py-1 text-[#71839a] hover:bg-[#f2f6fa]" onClick={() => setOpen(false)} aria-label="Close" type="button">✕</button>
          </div>
          <div className="space-y-2">
            {FAQ.map(([q, a]) => (
              <details className="rounded-lg bg-[#f5f8fc] px-3 py-2 text-xs" key={q}>
                <summary className="cursor-pointer font-semibold">{q}</summary>
                <p className="mt-2 leading-5 text-[#71839a]">{a}</p>
              </details>
            ))}
          </div>
        </div>
      )}
      <button
        aria-expanded={open}
        aria-label="Need help?"
        className={
          iconOnly
            ? "grid size-11 place-items-center rounded-xl bg-[#07599f] text-base font-bold text-white shadow-lg shadow-blue-900/20 transition hover:bg-[#08477f]"
            : "flex items-center gap-1.5 rounded-full bg-[#07599f] px-3 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-900/20 transition hover:bg-[#08477f] sm:px-4"
        }
        onClick={() => setOpen(!open)}
        type="button"
      >
        {iconOnly ? (
          <span aria-hidden="true">?</span>
        ) : (
          <>
            <span aria-hidden="true">☏</span>
            <span className="max-[380px]:hidden">Need help?</span>
          </>
        )}
      </button>
    </div>
  );
}
