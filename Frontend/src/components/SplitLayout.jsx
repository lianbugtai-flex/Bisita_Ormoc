import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { places } from "../data/ormocPlaces.js";

const heroSlideIds = ["lake-danao", "ormoc-baywalk", "ormoc-plaza"];
const heroSlides = heroSlideIds.map((id) => places.find((place) => place.id === id));

export default function SplitLayout({ children }) {
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const activeSlide = heroSlides[activeSlideIndex];

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setActiveSlideIndex((index) => (index + 1) % heroSlides.length);
    }, 8000);

    return () => window.clearInterval(intervalId);
  }, [activeSlideIndex]);

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside
        className="relative isolate flex h-56 items-end overflow-hidden bg-deep-sea p-6 sm:h-72 lg:h-auto lg:p-12"
      >
        {heroSlides.map((slide, index) => (
          <img
            key={slide.id}
            src={slide.image}
            alt=""
            aria-hidden="true"
            className={`absolute inset-0 z-0 h-full w-full object-cover transition-opacity duration-1000 ${
              index === activeSlideIndex ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}
        <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[#08345f]/90 via-[#08519c]/35 to-[#08519c]/5" />
        <div className="relative z-20 flex w-full max-w-md items-end justify-between gap-5 text-white">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/85">
              Explore {activeSlide.name}
            </p>
            <Link to="/" className="font-display text-2xl font-bold sm:text-3xl lg:text-5xl">
              Bisita Ormoc
            </Link>
            <p className="mt-2 text-sm text-white/90 sm:text-base">
              Find places around Ormoc City, save the ones you love, and keep track of your visits.
            </p>
          </div>
          <div className="mb-1 flex shrink-0 items-center gap-2" aria-label="Slideshow controls">
            {heroSlides.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                aria-label={`Show photo ${index + 1}: ${slide.name}`}
                aria-pressed={index === activeSlideIndex}
                onClick={() => setActiveSlideIndex(index)}
                className={`h-2.5 rounded-full transition-all focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                  index === activeSlideIndex ? "w-6 bg-white" : "w-2.5 bg-white/60 hover:bg-white/90"
                }`}
              />
            ))}
          </div>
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
