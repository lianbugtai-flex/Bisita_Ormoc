import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ormocBoundary, places } from "../data/ormocPlaces.js";
import {
  interpolateRoutePosition,
  isWithinOrmoc,
} from "../data/routePreview.js";
import { requestLocalRoute } from "../data/localRouting.js";

const routingProfile = import.meta.env.VITE_ROUTING_PROFILE || "walking";
const cityBounds = L.latLngBounds([10.8781395, 124.47717], [11.15655, 124.7897305]);
const mapBounds = L.latLngBounds([10.82, 124.42], [11.22, 124.85]);
const cityCenter = [11.0052622, 124.6090638];
const boundaryLatLng = ormocBoundary.map(([longitude, latitude]) => [latitude, longitude]);
const outerMask = [
  [6, 119],
  [16, 119],
  [16, 130],
  [6, 130],
  [6, 119],
];

function makeMarkerIcon() {
  return L.divIcon({
    className: "ormoc-marker",
    html: '<span class="ormoc-marker-dot"><span>★</span></span>',
    iconSize: [38, 46],
    iconAnchor: [19, 42],
    popupAnchor: [0, -40],
  });
}

function makeClusterIcon(count) {
  return L.divIcon({
    className: "ormoc-cluster",
    html: `<span>${count}</span>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  });
}

function clusterPlaces(map, mapPlaces) {
  const clusters = [];
  mapPlaces.forEach((place) => {
    const point = map.latLngToLayerPoint(place.coordinates);
    let cluster = clusters.find((item) => point.distanceTo(item.center) < 64);
    if (!cluster) {
      cluster = { places: [], points: [], center: point };
      clusters.push(cluster);
    }
    cluster.places.push(place);
    cluster.points.push(point);
    cluster.center = L.point(
      cluster.points.reduce((sum, item) => sum + item.x, 0) / cluster.points.length,
      cluster.points.reduce((sum, item) => sum + item.y, 0) / cluster.points.length
    );
  });
  return clusters;
}

function OrmocMap({
  visiblePlaces,
  search,
  onSearchChange,
  onSelectPlace,
  routePreview,
  animateRoute,
  choosingOrigin,
  hidePlaceChips,
  onChooseOrigin,
  onAnimationComplete,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerGroupRef = useRef(null);
  const routeGroupRef = useRef(null);
  const markerRefs = useRef(new Map());
  const choosingOriginRef = useRef(choosingOrigin);
  const chooseOriginRef = useRef(onChooseOrigin);
  const animationCompleteRef = useRef(onAnimationComplete);
  const [ready, setReady] = useState(false);
  choosingOriginRef.current = choosingOrigin;
  chooseOriginRef.current = onChooseOrigin;
  animationCompleteRef.current = onAnimationComplete;

  useEffect(() => {
    if (!containerRef.current) return undefined;

    const map = L.map(containerRef.current, {
      attributionControl: true,
      maxBounds: mapBounds,
      maxBoundsViscosity: 1,
      maxZoom: 18,
      minZoom: 10,
      zoomControl: false,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 19,
    }).addTo(map);
    L.polygon([outerMask, boundaryLatLng], {
      color: "transparent",
      fillColor: "#eaf1ed",
      fillOpacity: 0.96,
      fillRule: "evenodd",
      interactive: false,
      weight: 0,
    }).addTo(map);
    L.polygon(boundaryLatLng, {
      color: "#3d8fc2",
      fill: false,
      interactive: false,
      weight: 2,
    }).addTo(map);
    markerGroupRef.current = L.layerGroup().addTo(map);
    routeGroupRef.current = L.layerGroup().addTo(map);
    map.on("click", (event) => {
      if (choosingOriginRef.current) {
        chooseOriginRef.current([event.latlng.lat, event.latlng.lng]);
      }
    });
    map.fitBounds(cityBounds, { padding: [28, 28] });
    mapRef.current = map;
    setReady(true);

    return () => {
      setReady(false);
      markerRefs.current.clear();
      map.remove();
      mapRef.current = null;
      markerGroupRef.current = null;
      routeGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = markerGroupRef.current;
    const map = mapRef.current;
    if (!ready || !group || !map) return undefined;

    const renderMarkers = () => {
      group.clearLayers();
      markerRefs.current.clear();
      clusterPlaces(map, visiblePlaces).forEach(({ places: groupedPlaces }) => {
        if (groupedPlaces.length === 1) {
          const [place] = groupedPlaces;
          const marker = L.marker(place.coordinates, { icon: makeMarkerIcon(), title: place.name })
            .bindPopup(`<strong>${place.name}</strong><br><span>Ormoc City, Leyte</span>`)
            .addTo(group);
          marker.on("click", () => onSelectPlace(place));
          markerRefs.current.set(place.id, marker);
          return;
        }

        const bounds = L.latLngBounds(groupedPlaces.map((place) => place.coordinates));
        const center = bounds.getCenter();
        const marker = L.marker(center, {
          icon: makeClusterIcon(groupedPlaces.length),
          title: `${groupedPlaces.length} nearby places`,
        })
          .bindTooltip(`${groupedPlaces.length} places · click to zoom in`, { direction: "top" })
          .addTo(group);
        marker.on("click", () => {
          map.fitBounds(bounds, { maxZoom: 17, padding: [90, 90] });
        });
        groupedPlaces.forEach((place) => markerRefs.current.set(place.id, marker));
      });
    };

    renderMarkers();
    map.on("zoomend", renderMarkers);
    return () => map.off("zoomend", renderMarkers);
  }, [onSelectPlace, ready, visiblePlaces]);

  useEffect(() => {
    const group = routeGroupRef.current;
    if (!ready || !group) return;
    group.clearLayers();
    if (!routePreview) return;

    L.polyline(routePreview.coordinates, {
      className: "route-preview-shadow",
      color: "#ffffff",
      interactive: false,
      lineCap: "round",
      lineJoin: "round",
      weight: 10,
    }).addTo(group);
    L.polyline(routePreview.coordinates, {
      className: "route-preview-outline",
      color: "#24105e",
      interactive: false,
      lineCap: "round",
      lineJoin: "round",
      weight: 8,
    }).addTo(group);
    L.polyline(routePreview.coordinates, {
      className: "route-preview-line",
      color: "#5124e8",
      interactive: false,
      lineCap: "round",
      lineJoin: "round",
      weight: 5.5,
    }).addTo(group);
    L.polyline(routePreview.coordinates, {
      className: "route-flow-line",
      color: "#ffffff",
      dashArray: "1 17",
      interactive: false,
      lineCap: "round",
      lineJoin: "round",
      opacity: 0.95,
      weight: 2,
    }).addTo(group);
    L.circleMarker(routePreview.origin, {
      color: "white",
      fillColor: "#1681bd",
      fillOpacity: 1,
      interactive: false,
      radius: 8,
      weight: 4,
    }).addTo(group);
  }, [ready, routePreview]);

  useEffect(() => {
    const map = mapRef.current;
    const group = routeGroupRef.current;
    if (!ready || !animateRoute || !routePreview || !map || !group) return undefined;

    const coordinates = routePreview.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length < 2) {
      console.error("Route preview animation skipped: the route has no valid coordinates.");
      animationCompleteRef.current();
      return undefined;
    }

    const movingMarker = L.circleMarker(routePreview.origin, {
      color: "white",
      fillColor: "#07599f",
      fillOpacity: 1,
      radius: 7,
      weight: 3,
    }).addTo(group);
    const startedAt = performance.now();
    const duration = 7000;
    let frameId;
    const animate = (now) => {
      const timestamp = Number.isFinite(now) ? now : performance.now();
      const progress = (timestamp - startedAt) / duration;
      const position = interpolateRoutePosition(coordinates, progress);
      if (!position) {
        console.error("Route preview animation stopped: a route coordinate is invalid.");
        animationCompleteRef.current();
        return;
      }
      movingMarker.setLatLng(position);
      if (progress < 1) {
        frameId = requestAnimationFrame(animate);
      } else {
        animationCompleteRef.current();
      }
    };
    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
      group.removeLayer(movingMarker);
    };
  }, [animateRoute, ready, routePreview]);

  const focusPlace = (place) => {
    const map = mapRef.current;
    const marker = markerRefs.current.get(place.id);
    if (!map) return;
    map.flyTo(place.coordinates, 15, { duration: 0.7 });
    if (marker?.getPopup()) marker.openPopup();
    onSelectPlace(place);
  };

  return (
    <div className="relative h-full min-h-[540px] overflow-hidden bg-[#eaf1ed]">
      <div aria-label="Map of Ormoc City" className="absolute inset-0" ref={containerRef} role="application" />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[400] flex justify-center px-4 pt-6 sm:pt-7">
        <label className="pointer-events-auto flex w-full max-w-[560px] items-center gap-3 rounded-2xl border border-[#e3eaf1] bg-white px-5 py-3.5 text-[#4786b7] shadow-xl shadow-slate-900/10">
          <span aria-hidden="true" className="text-xl">⌕</span>
          <input
            aria-label="Find a place in Ormoc City"
            className="w-full bg-transparent text-base text-[#1f344b] outline-none placeholder:text-[#8fa0b4]"
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Where do you want to go?"
            value={search}
          />
        </label>
      </div>

      {choosingOrigin && (
        <div className="absolute left-1/2 top-[92px] z-[400] -translate-x-1/2 rounded-xl bg-[#0b579f] px-4 py-2.5 text-center text-xs font-semibold text-white shadow-lg">
          Click a point inside Ormoc City to set your starting location
        </div>
      )}

      <div className="absolute right-4 top-1/2 z-[400] -translate-y-1/2 overflow-hidden rounded-xl border border-[#dce5ed] bg-white shadow-lg">
        <button aria-label="Zoom in" className="grid size-11 place-items-center border-b border-[#e5ebf1] text-lg font-bold text-[#0b579f] hover:bg-[#f1f6fc]" onClick={() => mapRef.current?.zoomIn()} type="button">+</button>
        <button aria-label="Zoom out" className="grid size-11 place-items-center border-b border-[#e5ebf1] text-lg text-[#0b579f] hover:bg-[#f1f6fc]" onClick={() => mapRef.current?.zoomOut()} type="button">−</button>
        <button aria-label="Show Ormoc City" className="grid size-11 place-items-center text-xl text-[#0b579f] hover:bg-[#f1f6fc]" onClick={() => mapRef.current?.fitBounds(cityBounds, { padding: [28, 28] })} type="button">◎</button>
      </div>

      <div className="absolute bottom-4 left-4 z-[400] rounded-lg bg-white/90 px-3 py-2 text-[11px] text-[#63768a] shadow-sm">
        Map area is restricted to Ormoc City
      </div>

      {visiblePlaces.length === 0 && (
        <div className="absolute left-1/2 top-1/2 z-[400] -translate-x-1/2 rounded-xl bg-white px-4 py-3 text-sm text-[#52677e] shadow-lg">
          No matching Ormoc places found.
        </div>
      )}

      {!hidePlaceChips && visiblePlaces.length > 0 && (
        <div className="absolute bottom-4 right-20 z-[400] hidden max-w-[min(360px,calc(100%-7rem))] gap-2 overflow-x-auto sm:flex">
          {visiblePlaces.slice(0, 4).map((place) => (
            <button
              className="shrink-0 rounded-xl border border-white/80 bg-white/95 px-3 py-2 text-xs font-bold text-[#164b77] shadow-lg hover:bg-white"
              key={place.id}
              onClick={() => focusPlace(place)}
              type="button"
            >
              ★ &nbsp;{place.name}
            </button>
          ))}
        </div>
      )}

      <span className="sr-only">Centered on Ormoc City at {cityCenter.join(", ")}</span>
    </div>
  );
}

export default function MapPage({ search, setSearch }) {
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [routePreview, setRoutePreview] = useState(null);
  const [animateRoute, setAnimateRoute] = useState(false);
  const [choosingOrigin, setChoosingOrigin] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [originLabel, setOriginLabel] = useState("");
  const [routeError, setRouteError] = useState("");
  const routeRequestId = useRef(0);

  const visiblePlaces = useMemo(() => {
    const query = search.trim().toLowerCase();
    return places.filter((place) => !query || place.name.toLowerCase().includes(query));
  }, [search]);

  const selectPlace = (place) => {
    routeRequestId.current += 1;
    setSelectedPlace(place);
    setRoutePreview(null);
    setAnimateRoute(false);
    setChoosingOrigin(false);
    setRouteLoading(false);
    setLocationLoading(false);
    setRouteError("");
  };

  const previewFromOrigin = async (origin, label) => {
    if (!selectedPlace) return;
    const requestId = ++routeRequestId.current;
    if (!isWithinOrmoc(origin)) {
      setRoutePreview(null);
      setAnimateRoute(false);
      setRouteLoading(false);
      setRouteError("The starting point must be inside Ormoc City. Choose a point on the map instead.");
      setChoosingOrigin(true);
      return;
    }

    setRoutePreview(null);
    setRouteError("");
    setAnimateRoute(false);
    setChoosingOrigin(false);
    setRouteLoading(true);
    try {
      const route = await requestLocalRoute(origin, selectedPlace, routingProfile);
      if (requestId !== routeRequestId.current) return;
      setRoutePreview(route);
      setOriginLabel(label);
    } catch (error) {
      if (requestId !== routeRequestId.current) return;
      setRoutePreview(null);
      setRouteError(error.message || "Could not create a road route.");
    } finally {
      if (requestId === routeRequestId.current) setRouteLoading(false);
    }
  };

  const requestRoutePreview = () => {
    const requestId = ++routeRequestId.current;
    setRouteError("");
    setAnimateRoute(false);
    setLocationLoading(true);
    if (!navigator.geolocation) {
      setLocationLoading(false);
      setRouteError("Location is unavailable in this browser. Choose a starting point on the map.");
      setChoosingOrigin(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (requestId !== routeRequestId.current) return;
        setLocationLoading(false);
        previewFromOrigin([coords.latitude, coords.longitude], "Your location");
      },
      (error) => {
        if (requestId !== routeRequestId.current) return;
        setLocationLoading(false);
        const message = error.code === error.PERMISSION_DENIED
          ? "Location permission was denied. Choose a starting point on the map."
          : "Could not read your location. Choose a starting point on the map.";
        setRouteError(message);
        setChoosingOrigin(true);
      },
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 }
    );
  };

  const chooseMapOrigin = (origin) => {
    previewFromOrigin(origin, "Selected map point");
  };

  const handleAnimationComplete = () => setAnimateRoute(false);

  return (
    <section className="relative h-[calc(100vh-72px)] min-h-[600px]">
      <OrmocMap
        onSelectPlace={selectPlace}
        onSearchChange={setSearch}
        search={search}
        visiblePlaces={visiblePlaces}
        routePreview={routePreview}
        animateRoute={animateRoute}
        choosingOrigin={choosingOrigin}
        hidePlaceChips={Boolean(selectedPlace) || choosingOrigin}
        onChooseOrigin={chooseMapOrigin}
        onAnimationComplete={handleAnimationComplete}
      />
      {selectedPlace && (
        <section className="absolute bottom-4 left-4 right-16 z-[450] rounded-2xl border border-[#dce6f0] bg-white p-4 shadow-xl sm:left-auto sm:w-[min(540px,calc(100%-20rem))] sm:p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#e6f2fa] text-xl text-[#0b579f]">⌖</span>
            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-[#3383c1]">
                {routePreview ? "Walking route" : "Route to"}
              </p>
              <h2 className="mt-1 truncate text-sm font-bold text-[#173c5d]">{selectedPlace.name}</h2>
              <p className="mt-1 text-[11px] text-[#71839a]">
                {routePreview
                  ? `${originLabel} · ${routePreview.distanceKm.toFixed(1)} km · about ${routePreview.durationMinutes} min`
                  : `${selectedPlace.category} · Ormoc City`}
              </p>
            </div>
            <button
              aria-label="Close route destination"
              className="rounded-lg px-2 py-1 text-lg text-[#71839a] hover:bg-[#f2f6fa]"
              onClick={() => selectPlace(null)}
              type="button"
            >
              ×
            </button>
          </div>

          <p className="mt-2 text-[10px] leading-4 text-[#71839a]">
            {routePreview?.instructions[0] ||
              (routeLoading
                ? "Finding a road-following route…"
                : "Road-following routes are provided by the local routing service.")}
          </p>
          {routeError && <p className="mt-2 text-xs text-rose-700" role="alert">{routeError}</p>}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button
              className="text-xs font-semibold text-[#287cb8] hover:underline"
              onClick={() => {
                routeRequestId.current += 1;
                setLocationLoading(false);
                setRouteLoading(false);
                setRouteError("");
                setChoosingOrigin((current) => !current);
                setAnimateRoute(false);
              }}
              type="button"
            >
              {choosingOrigin ? "Cancel map selection" : "Choose start on map"}
            </button>
            <div className="flex gap-2">
              {!routePreview && (
                <button
                  className="rounded-lg border border-[#cbdbea] px-3 py-2 text-xs font-bold text-[#0b579f] hover:bg-[#f2f7fb]"
                  disabled={routeLoading || locationLoading}
                  onClick={requestRoutePreview}
                  type="button"
                >
                  {locationLoading ? "Locating…" : routeLoading ? "Finding route…" : "Use my location"}
                </button>
              )}
              {routePreview && (
                <button
                  className="rounded-lg bg-[#2786c2] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#176ba5]"
                  disabled={animateRoute || routeLoading}
                  onClick={() => setAnimateRoute(true)}
                  type="button"
                >
                  {animateRoute ? "Previewing…" : "Start preview"}
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </section>
  );
}
