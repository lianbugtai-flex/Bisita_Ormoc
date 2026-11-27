import { useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { places } from "../data/ormocPlaces.js";

const categories = ["All", "Restaurants", "Tourist Spots", "Cafes", "Parks"];

function PlaceDetails({ place, saved, onClose, onToggleSave }) {
  if (!place) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#10263d]/55 p-4" onClick={onClose} role="presentation">
      <section
        aria-labelledby="place-detail-title"
        aria-modal="true"
        className="max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <img alt="" className="h-56 w-full object-cover" src={place.image} />
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#3182bd]">{place.category}</p>
              <h2 className="mt-1 text-2xl font-bold text-[#173c5d]" id="place-detail-title">{place.name}</h2>
              <p className="mt-1 text-sm text-[#71839a]">⌖ Ormoc City, Leyte · ★ {place.rating}</p>
            </div>
            <button aria-label="Close place details" className="rounded-lg px-2 py-1 text-xl text-[#71839a] hover:bg-[#f2f6fa]" onClick={onClose} type="button">×</button>
          </div>
          <p className="mt-5 text-sm leading-6 text-[#586e83]">{place.description}</p>
          <button
            className="mt-6 w-full rounded-xl bg-[#0b579f] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#08477f]"
            onClick={() => onToggleSave(place)}
            type="button"
          >
            {saved ? "Remove from my places" : "Save to my places"}
          </button>
        </div>
      </section>
    </div>
  );
}

export default function RecommendationPage({ search }) {
  const { user, savePlace, removeSavedPlace } = useAuth();
  const [category, setCategory] = useState("All");
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [savingPlace, setSavingPlace] = useState("");

  const filteredPlaces = useMemo(() => {
    const query = search.trim().toLowerCase();
    return places.filter((place) => {
      const categoryMatches = category === "All" || place.category === category;
      const searchMatches =
        !query ||
        place.name.toLowerCase().includes(query) ||
        place.category.toLowerCase().includes(query);
      return categoryMatches && searchMatches;
    });
  }, [category, search]);

  const toggleSavedPlace = async (place) => {
    setError("");
    setNotice("");
    setSavingPlace(place.id);
    try {
      const saved = user?.savedPlaces?.includes(place.id);
      if (saved) {
        await removeSavedPlace(place.id);
        setNotice(`${place.name} removed from My Places.`);
      } else {
        await savePlace(place.id);
        setNotice(`${place.name} saved to My Places.`);
      }
    } catch (requestError) {
      setError(requestError.message || "Unable to update My Places.");
    } finally {
      setSavingPlace("");
    }
  };

  return (
    <div className="mx-auto max-w-[1240px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.17em] text-[#3383c1]">Discover Ormoc</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#162e47] sm:text-4xl">Places worth visiting</h1>
          <p className="mt-2 text-sm text-[#71839a]">Handpicked local favorites, from scenic escapes to unforgettable flavors.</p>
        </div>
        <span className="w-fit rounded-full border border-[#d5e0eb] bg-white px-4 py-2 text-xs font-bold text-[#287cb8]">
          {filteredPlaces.length} {filteredPlaces.length === 1 ? "place" : "places"}
        </span>
      </div>

      <div aria-label="Filter by category" className="mb-6 flex flex-wrap gap-2">
        {categories.map((item) => (
          <button
            aria-pressed={category === item}
            className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
              category === item
                ? "border-[#3182bd] bg-[#3182bd] text-white"
                : "border-[#d5e0eb] bg-white text-[#52677e] hover:border-[#8db9d7] hover:text-[#0b579f]"
            }`}
            key={item}
            onClick={() => setCategory(item)}
            type="button"
          >
            {item}
          </button>
        ))}
      </div>

      {notice && <p className="mb-4 text-sm font-medium text-emerald-700" role="status">{notice}</p>}
      {error && <p className="mb-4 text-sm font-medium text-rose-700" role="alert">{error}</p>}

      {filteredPlaces.length ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filteredPlaces.map((place) => {
            const saved = user?.savedPlaces?.includes(place.id);
            return (
              <article className="group overflow-hidden rounded-2xl border border-[#e0e8f0] bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg" key={place.id}>
                <button
                  aria-label={`View ${place.name}`}
                  className="relative block h-[185px] w-full overflow-hidden text-left"
                  onClick={() => setSelectedPlace(place)}
                  type="button"
                >
                  <img alt="" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" loading="lazy" src={place.image} />
                  <span className="absolute left-3 top-3 rounded-lg bg-[#0b579f] px-2.5 py-1 text-[10px] font-bold text-white">Popular</span>
                  <span className="absolute right-3 top-3 rounded-lg bg-white px-2 py-1 text-[11px] font-extrabold text-[#bf7515]">☆ {place.rating}</span>
                  {saved && <span className="absolute bottom-3 right-3 rounded-full bg-white/95 px-3 py-1 text-[10px] font-bold text-[#0b579f]">Saved</span>}
                </button>
                <button className="block w-full px-4 pb-4 pt-4 text-left" onClick={() => setSelectedPlace(place)} type="button">
                  <span className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#3383c1]">{place.category}</span>
                  <span className="mt-1 block text-base font-bold text-[#19364f]">{place.name}</span>
                  <span className="mt-2 block text-xs text-[#71839a]">⌖ &nbsp;Ormoc City, Leyte</span>
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#e0e8f0] bg-white p-10 text-center text-sm text-[#71839a]">
          No Ormoc places match your search.
        </div>
      )}

      <PlaceDetails
        onClose={() => setSelectedPlace(null)}
        onToggleSave={(place) => {
          if (!savingPlace) toggleSavedPlace(place);
        }}
        place={selectedPlace}
        saved={selectedPlace ? user?.savedPlaces?.includes(selectedPlace.id) : false}
      />
    </div>
  );
}
