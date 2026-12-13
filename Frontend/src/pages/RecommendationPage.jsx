import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { places } from "../data/ormocPlaces.js";
import api from "../api.js";

const categories = ["All", "Restaurants", "Tourist Spots", "Cafes", "Parks"];

function PlaceHeroCarousel({ place, photos }) {
  const imageBaseUrl = api.defaults.baseURL.replace(/\/$/, "");
  const slides = [
    { src: place.image, alt: "" },
    ...photos.slice(0, 4).map((photo) => ({
      src: `${imageBaseUrl}/photos/${photo.id}/image`,
      alt: `Photo shared by ${photo.username} at ${place.name}`,
    })),
    ...(place.galleryImages || [])
      .filter((image) => image !== place.image)
      .map((src) => ({ src, alt: "" })),
  ].slice(0, 5);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  useEffect(() => {
    setActiveSlideIndex(0);
  }, [place.id]);

  useEffect(() => {
    if (slides.length < 2) return undefined;
    const intervalId = window.setInterval(() => {
      setActiveSlideIndex((index) => (index + 1) % slides.length);
    }, 8000);
    return () => window.clearInterval(intervalId);
  }, [place.id, slides.length]);

  const showSlide = (index) => {
    setActiveSlideIndex((index + slides.length) % slides.length);
  };

  return (
    <div className="relative h-56 overflow-hidden bg-[#e8eef4]">
      {slides.map((slide, index) => (
        <img
          alt={slide.alt}
          aria-hidden={index !== activeSlideIndex}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${
            index === activeSlideIndex ? "opacity-100" : "opacity-0"
          }`}
          key={slide.src}
          src={slide.src}
        />
      ))}
      {slides.length > 1 && (
        <>
          <button
            aria-label="Show previous photo"
            className="absolute left-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-xl text-white transition hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-white"
            onClick={() => showSlide(activeSlideIndex - 1)}
            type="button"
          >
            ‹
          </button>
          <button
            aria-label="Show next photo"
            className="absolute right-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-xl text-white transition hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-white"
            onClick={() => showSlide(activeSlideIndex + 1)}
            type="button"
          >
            ›
          </button>
          <div aria-label="Slideshow controls" className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2">
            {slides.map((slide, index) => (
              <button
                aria-label={`Show photo ${index + 1} of ${slides.length}`}
                aria-pressed={index === activeSlideIndex}
                className={`h-2.5 rounded-full transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  index === activeSlideIndex ? "w-6 bg-white" : "w-2.5 bg-white/70 hover:bg-white"
                }`}
                key={slide.src}
                onClick={() => showSlide(index)}
                type="button"
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function PlacePhotoGallery({ place, onPhotosLoaded }) {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState(false);
  const [busyPhotoId, setBusyPhotoId] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError("");

    api.get("/photos", {
      params: { placeId: place.id },
      signal: controller.signal,
    })
      .then(({ data }) => {
        if (active) {
          setPhotos(data.photos);
          onPhotosLoaded(data.photos);
        }
      })
      .catch((error) => {
        if (active && error.name !== "CanceledError") {
          setLoadError(error.response?.data?.message || "Unable to load place photos.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [place.id, reloadVersion]);

  const uploadPhoto = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setUploading(true);
    setLoadError("");
    setNotice("");
    try {
      const formData = new FormData();
      formData.append("photo", file);
      formData.append("placeId", place.id);
      const { data } = await api.post("/photos", formData);
      setNotice(data.message || "Photo submitted for admin review.");
    } catch (error) {
      setLoadError(error.response?.data?.message || "Unable to upload photo.");
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  const toggleLike = async (photo) => {
    setBusyPhotoId(photo.id);
    setLoadError("");
    try {
      const request = photo.likedByMe
        ? api.delete(`/photos/${photo.id}/like`)
        : api.post(`/photos/${photo.id}/like`);
      const { data } = await request;
      setPhotos((current) =>
        current.map((item) =>
          item.id === photo.id
            ? { ...item, likedByMe: data.likedByMe, likes: data.likes }
            : item
        )
      );
    } catch (error) {
      setLoadError(error.response?.data?.message || "Unable to update photo like.");
    } finally {
      setBusyPhotoId("");
    }
  };

  const imageBaseUrl = api.defaults.baseURL.replace(/\/$/, "");

  return (
    <section aria-labelledby="place-photos-title" className="mt-6 border-t border-[#e6edf3] pt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#19364f]" id="place-photos-title">Visitor photos</h3>
          <p className="mt-1 text-xs text-[#71839a]">Photos appear here after admin approval.</p>
        </div>
        <label className={`cursor-pointer rounded-lg border border-[#cbdce9] px-3 py-2 text-xs font-bold text-[#0b579f] transition hover:bg-[#f2f7fb] ${uploading ? "pointer-events-none opacity-60" : ""}`}>
          {uploading ? "Uploading…" : "Add a photo"}
          <input
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={uploading}
            onChange={uploadPhoto}
            type="file"
          />
        </label>
      </div>

      {notice && <p className="mt-3 text-xs font-medium text-emerald-700" role="status">{notice}</p>}
      {loadError && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
          <span>{loadError}</span>
          <button
            className="shrink-0 font-bold underline"
            onClick={() => setReloadVersion((version) => version + 1)}
            type="button"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <p className="mt-4 text-xs text-[#71839a]">Loading photos…</p>
      ) : photos.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo) => (
            <article className="overflow-hidden rounded-xl border border-[#e0e8f0] bg-white" key={photo.id}>
              <img
                alt={`Photo shared by ${photo.username} at ${place.name}`}
                className="aspect-[4/3] w-full bg-[#f2f6fa] object-cover"
                loading="lazy"
                src={`${imageBaseUrl}/photos/${photo.id}/image`}
              />
              <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                <span className="truncate text-[10px] font-semibold text-[#52677e]">{photo.username}</span>
                <button
                  aria-label={`${photo.likedByMe ? "Unlike" : "Like"} photo by ${photo.username}`}
                  aria-pressed={photo.likedByMe}
                  className={`flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-bold disabled:opacity-50 ${photo.likedByMe ? "text-rose-600" : "text-[#52677e] hover:text-rose-600"}`}
                  disabled={busyPhotoId === photo.id}
                  onClick={() => toggleLike(photo)}
                  type="button"
                >
                  <span aria-hidden="true">{photo.likedByMe ? "♥" : "♡"}</span>
                  <span>{photo.likes}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : !loadError ? (
        <p className="mt-4 rounded-lg bg-[#f5f8fb] px-3 py-4 text-center text-xs text-[#71839a]">
          No approved photos yet. Share the first one!
        </p>
      ) : null}
    </section>
  );
}

function PlaceDetails({ place, onClose, onPlanRoute }) {
  const [visitorPhotos, setVisitorPhotos] = useState([]);
  const onPhotosLoaded = useCallback((photos) => setVisitorPhotos(photos), []);

  if (!place) return null;
  const placePhotos = visitorPhotos.filter((photo) => photo.placeId === place.id);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#10263d]/55 p-4" onClick={onClose} role="presentation">
      <section
        aria-labelledby="place-detail-title"
        aria-modal="true"
        className="max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <PlaceHeroCarousel place={place} photos={placePhotos} />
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
          <PlacePhotoGallery onPhotosLoaded={onPhotosLoaded} place={place} />
          <button
            className="mt-6 w-full rounded-xl bg-[#0b579f] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#08477f]"
            onClick={() => onPlanRoute(place)}
            type="button"
          >
            Plan my route
          </button>
        </div>
      </section>
    </div>
  );
}

export default function RecommendationPage({ search }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [category, setCategory] = useState("All");
  const [selectedPlace, setSelectedPlace] = useState(null);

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
        onPlanRoute={(place) => navigate("/home/map", { state: { planDestinationId: place.id } })}
        place={selectedPlace}
      />
    </div>
  );
}
