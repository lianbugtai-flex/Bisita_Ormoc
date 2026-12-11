import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getWeatherCondition } from "../utils/weatherConditions.js";

const WEATHER_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=11.005&longitude=124.607&current=temperature_2m%2Cweather_code%2Cis_day&timezone=Asia%2FManila";
const REFRESH_INTERVAL_MS = 15 * 60 * 1000;

export default function WeatherCard({ isMapPage }) {
  const [weather, setWeather] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadWeather = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(WEATHER_URL, { signal: controller.signal });
        if (!response.ok) {
          throw new Error(`Weather service returned HTTP ${response.status}.`);
        }

        const data = await response.json();
        const current = data.current;
        if (
          !Number.isFinite(current?.temperature_2m) ||
          !Number.isInteger(current?.weather_code) ||
          ![0, 1].includes(current?.is_day)
        ) {
          throw new Error("Weather service returned incomplete current conditions.");
        }

        const condition = getWeatherCondition(current.weather_code, current.is_day === 1);
        if (!condition) {
          throw new Error(`Weather service returned unsupported code ${current.weather_code}.`);
        }

        setWeather({
          temperature: Math.round(current.temperature_2m * 10) / 10,
          ...condition,
        });
      } catch (requestError) {
        if (controller.signal.aborted) return;
        console.error("Could not load current weather:", requestError);
        setError("Weather is temporarily unavailable.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadWeather();
    const intervalId = window.setInterval(loadWeather, REFRESH_INTERVAL_MS);
    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [refreshKey]);

  return (
    <>
      <section
        aria-busy={loading}
        aria-label="Current weather in Ormoc City"
        className="mt-auto hidden rounded-2xl bg-gradient-to-br from-[#07599f] to-[#3188bd] p-4 text-white shadow-lg shadow-blue-900/15 md:block"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-white/75">Explore locally</p>
            <p className="mt-2 text-sm font-bold">Ormoc City</p>
          </div>
          <button
            aria-label="Refresh weather"
            className="grid size-8 shrink-0 place-items-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50"
            disabled={loading}
            onClick={() => setRefreshKey((key) => key + 1)}
            type="button"
          >
            <svg
              aria-hidden="true"
              className={loading ? "animate-spin" : ""}
              fill="none"
              height="16"
              viewBox="0 0 24 24"
              width="16"
            >
              <path
                d="M20 7v5h-5M4 17v-5h5m10.5-2A7.5 7.5 0 0 0 6.8 5.7L4 8m16 8-2.8 2.3A7.5 7.5 0 0 1 4.5 14"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
              />
            </svg>
          </button>
        </div>

        {weather ? (
          <div className="mt-3 flex items-center gap-3">
            <span aria-hidden="true" className="text-3xl leading-none">{weather.icon}</span>
            <div>
              <p className="text-2xl font-bold leading-none">{weather.temperature}°C</p>
              <p className="mt-1 text-xs text-white/85">{weather.label}</p>
            </div>
          </div>
        ) : loading ? (
          <p aria-live="polite" className="mt-3 text-xs text-white/85" role="status">
            Loading current weather…
          </p>
        ) : null}

        {error && (
          <div className="mt-3 text-xs text-white/90" role="status">
            <p>{weather ? "Could not refresh weather. Showing the last update." : error}</p>
            <button
              className="mt-1 font-bold underline underline-offset-2 hover:text-white"
              onClick={() => setRefreshKey((key) => key + 1)}
              type="button"
            >
              Try again
            </button>
          </div>
        )}

        <p className="mt-3 text-[10px] text-white/70">
          Updates every 15 minutes ·{" "}
          <a
            className="underline underline-offset-2 hover:text-white"
            href="https://open-meteo.com/"
            rel="noreferrer"
            target="_blank"
          >
            Open-Meteo
          </a>
        </p>
      </section>

      {isMapPage && createPortal(
        <section
          aria-busy={loading}
          aria-label="Current weather in Ormoc City"
          className="fixed left-4 top-[10.5rem] z-[500] flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-xl bg-gradient-to-br from-[#07599f] to-[#3188bd] px-3 py-2 text-white shadow-lg shadow-blue-900/25 md:hidden"
        >
          <span aria-hidden="true" className="shrink-0 text-xl leading-none">
            {weather?.icon || "🌤️"}
          </span>
          <div className="min-w-0">
            <p className="whitespace-nowrap text-sm font-bold">
              {weather ? `${weather.temperature}°C` : loading ? "Loading…" : "Unavailable"}
            </p>
            <p className="truncate text-[10px] text-white/85">
              {weather?.label || (error ? "Weather unavailable" : "Ormoc City")}
            </p>
          </div>
          {!weather && error && (
            <button
              aria-label="Retry loading weather"
              className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
              onClick={() => setRefreshKey((key) => key + 1)}
              type="button"
            >
              ↻
            </button>
          )}
        </section>,
        document.body
      )}
    </>
  );
}
