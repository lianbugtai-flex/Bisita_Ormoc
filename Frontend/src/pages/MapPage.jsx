import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import HelpButton from "../components/HelpButton.jsx";
import { ormocBoundary, places } from "../data/ormocPlaces.js";
import {
  getRouteBearing,
  interpolateRoutePosition,
  isWithinPhilippines,
} from "../data/routePreview.js";
import { requestLocalRoute } from "../data/localRouting.js";

const philippinesBounds = L.latLngBounds([4, 116], [21.5, 127.5]);
const mapBounds = L.latLngBounds([3.8, 115.8], [21.7, 127.7]);
const cityCenter = [11.0052622, 124.6090638];
const cityZoom = 14;
const parishChurch = {
  id: "saints-peter-and-paul-parish-church",
  name: "Saints Peter and Paul Parish Church",
  category: "Church",
  coordinates: [11.0055673, 124.6096783],
};
const boundaryLatLng = ormocBoundary.map(([longitude, latitude]) => [latitude, longitude]);
const initialRoutingProfile = ["walking", "driving"].includes(import.meta.env.VITE_ROUTING_PROFILE)
  ? import.meta.env.VITE_ROUTING_PROFILE
  : "walking";

function formatDuration(minutes) {
  if (minutes < 60) return `about ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours < 24) return `about ${hours} hr ${remainingMinutes} min`;
  const days = Math.floor(hours / 24);
  return `about ${days} day${days === 1 ? "" : "s"} ${hours % 24} hr`;
}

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

function makeRouteSimulationIcon() {
  return L.divIcon({
    className: "route-simulation-marker",
    html: '<span class="route-simulation-arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2 22 22 12 17 2 22Z"/></svg></span>',
    iconAnchor: [21, 21],
    iconSize: [42, 42],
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
  selectedDestination,
  choosingOrigin,
  choosingDestination,
  hidePlaceChips,
  onChooseOrigin,
  onChooseDestination,
  onChooseDestinationMode,
  onAnimationComplete,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerGroupRef = useRef(null);
  const destinationMarkerGroupRef = useRef(null);
  const routeGroupRef = useRef(null);
  const markerRefs = useRef(new Map());
  const choosingOriginRef = useRef(choosingOrigin);
  const choosingDestinationRef = useRef(choosingDestination);
  const chooseOriginRef = useRef(onChooseOrigin);
  const chooseDestinationRef = useRef(onChooseDestination);
  const animationCompleteRef = useRef(onAnimationComplete);
  const [ready, setReady] = useState(false);
  choosingOriginRef.current = choosingOrigin;
  choosingDestinationRef.current = choosingDestination;
  chooseOriginRef.current = onChooseOrigin;
  chooseDestinationRef.current = onChooseDestination;
  animationCompleteRef.current = onAnimationComplete;

  useEffect(() => {
    if (!containerRef.current) return undefined;

    const map = L.map(containerRef.current, {
      attributionControl: true,
      maxBounds: mapBounds,
      maxBoundsViscosity: 1,
      maxZoom: 18,
      minZoom: 5,
      zoomControl: false,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 19,
    }).addTo(map);
    L.polygon(boundaryLatLng, {
      color: "#3d8fc2",
      fill: false,
      interactive: false,
      weight: 2,
    }).addTo(map);
    markerGroupRef.current = L.layerGroup().addTo(map);
    destinationMarkerGroupRef.current = L.layerGroup().addTo(map);
    routeGroupRef.current = L.layerGroup().addTo(map);
    map.on("click", (event) => {
      if (choosingOriginRef.current) {
        chooseOriginRef.current([event.latlng.lat, event.latlng.lng]);
      } else if (choosingDestinationRef.current) {
        chooseDestinationRef.current([event.latlng.lat, event.latlng.lng]);
      }
    });
    map.setView(cityCenter, cityZoom);
    mapRef.current = map;
    setReady(true);

    return () => {
      setReady(false);
      markerRefs.current.clear();
      map.remove();
      mapRef.current = null;
      markerGroupRef.current = null;
      destinationMarkerGroupRef.current = null;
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

      const churchMarker = L.marker(parishChurch.coordinates, {
        icon: makeMarkerIcon(),
        title: parishChurch.name,
        zIndexOffset: 1000,
      })
        .bindPopup(`<strong>${parishChurch.name}</strong><br><span>Ormoc City, Leyte</span>`)
        .addTo(group);
      churchMarker.on("click", () => onSelectPlace(parishChurch));
    };

    renderMarkers();
    map.on("zoomend", renderMarkers);
    return () => map.off("zoomend", renderMarkers);
  }, [onSelectPlace, ready, visiblePlaces]);

  useEffect(() => {
    const group = destinationMarkerGroupRef.current;
    if (!ready || !group) return;

    group.clearLayers();
    if (selectedDestination) {
      L.marker(selectedDestination.coordinates, {
        icon: makeMarkerIcon(),
        title: selectedDestination.name,
        zIndexOffset: 1000,
      }).addTo(group);
    }
  }, [ready, selectedDestination]);

  useEffect(() => {
    const group = routeGroupRef.current;
    if (!ready || !group) return;
    group.clearLayers();
    if (!routePreview) return;
    const map = mapRef.current;
    if (map) {
      map.flyTo(routePreview.origin, Math.min(18, Math.max(17, map.getZoom())), {
        duration: 0.8,
      });
    }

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

    map.flyTo(routePreview.origin, Math.min(18, Math.max(17, map.getZoom())), {
      duration: 0.8,
    });
    const movingMarker = L.marker(routePreview.origin, {
      icon: makeRouteSimulationIcon(),
      interactive: false,
      keyboard: false,
      zIndexOffset: 1000,
    }).addTo(group);
    const arrow = movingMarker.getElement()?.querySelector(".route-simulation-arrow");
    const startedAt = performance.now();
    const duration = 7000;
    let lastCameraUpdate = startedAt;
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
      if (arrow) {
        arrow.style.transform = `rotate(${getRouteBearing(coordinates, progress)}deg)`;
      }
      if (
        timestamp - startedAt >= 850 &&
        (timestamp - lastCameraUpdate >= 80 || progress >= 1)
      ) {
        map.panTo(position, { animate: false });
        lastCameraUpdate = timestamp;
      }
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
    <div className="relative h-full min-h-0 overflow-hidden bg-[#eaf1ed]">
      <div aria-label="Map of the Philippines" className="absolute inset-0" ref={containerRef} role="application" />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[400] flex justify-center px-4 pt-6 sm:pt-7">
        <div className="pointer-events-auto flex w-full max-w-[560px] items-center gap-3 rounded-2xl border border-[#e3eaf1] bg-white px-5 py-3.5 text-[#4786b7] shadow-xl shadow-slate-900/10">
          <span aria-hidden="true" className="text-xl">⌕</span>
          <input
            aria-label="Find an Ormoc place"
            className="w-full bg-transparent text-base text-[#1f344b] outline-none placeholder:text-[#8fa0b4]"
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search Ormoc places or choose a destination"
            value={search}
          />
          <button
            aria-label="Choose destination on map"
            className="shrink-0 rounded-lg bg-[#e8f2f9] px-3 py-2 text-xs font-bold text-[#0b579f] hover:bg-[#dcecf7]"
            onClick={onChooseDestinationMode}
            type="button"
          >
            Pin destination
          </button>
        </div>
      </div>

      {choosingOrigin && (
        <div className="absolute left-1/2 top-[92px] z-[400] -translate-x-1/2 rounded-xl bg-[#0b579f] px-4 py-2.5 text-center text-xs font-semibold text-white shadow-lg">
          Click anywhere in the Philippines to set your starting location
        </div>
      )}
      {choosingDestination && (
        <div className="absolute left-1/2 top-[92px] z-[400] -translate-x-1/2 rounded-xl bg-[#0b579f] px-4 py-2.5 text-center text-xs font-semibold text-white shadow-lg">
          Click anywhere in the Philippines to choose your destination
        </div>
      )}

      <div className="absolute right-4 top-1/2 z-[400] flex -translate-y-1/2 flex-col items-end gap-2">
        <HelpButton iconOnly />
        <div className="overflow-hidden rounded-xl border border-[#dce5ed] bg-white shadow-lg">
          <button aria-label="Zoom in" className="grid size-11 place-items-center border-b border-[#e5ebf1] text-lg font-bold text-[#0b579f] hover:bg-[#f1f6fc]" onClick={() => mapRef.current?.zoomIn()} type="button">+</button>
          <button aria-label="Zoom out" className="grid size-11 place-items-center border-b border-[#e5ebf1] text-lg text-[#0b579f] hover:bg-[#f1f6fc]" onClick={() => mapRef.current?.zoomOut()} type="button">−</button>
          <button aria-label="Show the Philippines" className="grid size-11 place-items-center border-b border-[#e5ebf1] text-xs font-bold text-[#0b579f] hover:bg-[#f1f6fc]" onClick={() => mapRef.current?.fitBounds(philippinesBounds, { padding: [28, 28] })} type="button">PH</button>
          <button aria-label="Show Ormoc City" className="grid size-11 place-items-center text-xl text-[#0b579f] hover:bg-[#f1f6fc]" onClick={() => mapRef.current?.flyTo(cityCenter, cityZoom, { duration: 0.7 })} type="button">◎</button>
        </div>
      </div>

      <div className="absolute bottom-4 left-4 z-[400] rounded-lg bg-white/90 px-3 py-2 text-[11px] text-[#63768a] shadow-sm">
        Route coverage: Philippines
      </div>

      {visiblePlaces.length === 0 && (
        <div className="absolute left-1/2 top-1/2 z-[400] -translate-x-1/2 rounded-xl bg-white px-4 py-3 text-sm text-[#52677e] shadow-lg">
          No matching Ormoc places found. Pin a destination anywhere in the Philippines.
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
  const location = useLocation();
  const navigate = useNavigate();
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [routePreview, setRoutePreview] = useState(null);
  const [routeOptions, setRouteOptions] = useState([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [routingProfile, setRoutingProfile] = useState(initialRoutingProfile);
  const [animateRoute, setAnimateRoute] = useState(false);
  const [choosingOrigin, setChoosingOrigin] = useState(false);
  const [choosingDestination, setChoosingDestination] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [routeOptionsExpanded, setRouteOptionsExpanded] = useState(false);
  const [originLabel, setOriginLabel] = useState("");
  const [routeError, setRouteError] = useState("");
  const routeRequestId = useRef(0);
  const plannedLocationKey = useRef("");

  const visiblePlaces = useMemo(() => {
    const query = search.trim().toLowerCase();
    return places.filter((place) => !query || place.name.toLowerCase().includes(query));
  }, [search]);

  const selectPlace = (place) => {
    routeRequestId.current += 1;
    setSelectedPlace(place);
    setRouteOptionsExpanded(false);
    setRoutePreview(null);
    setRouteOptions([]);
    setSelectedRouteIndex(0);
    setAnimateRoute(false);
    setChoosingOrigin(false);
    setChoosingDestination(false);
    setRouteLoading(false);
    setLocationLoading(false);
    setRouteError("");
  };

  const previewFromOrigin = async (
    origin,
    label,
    profile = routingProfile,
    destination = selectedPlace
  ) => {
    if (!destination) return;
    const requestId = ++routeRequestId.current;
    if (!isWithinPhilippines(origin)) {
      setRoutePreview(null);
      setRouteOptions([]);
      setAnimateRoute(false);
      setRouteLoading(false);
      setRouteError("The starting point must be inside the Philippines. Choose a point on the map instead.");
      setChoosingOrigin(true);
      return;
    }

    setRoutePreview(null);
    setRouteOptions([]);
    setRouteError("");
    setAnimateRoute(false);
    setChoosingOrigin(false);
    setChoosingDestination(false);
    setRouteLoading(true);
    try {
      const options = await requestLocalRoute(origin, destination, profile);
      if (requestId !== routeRequestId.current) return;
      setRouteOptions(options);
      setSelectedRouteIndex(0);
      setRoutePreview(options[0]);
      setOriginLabel(label);
    } catch (error) {
      if (requestId !== routeRequestId.current) return;
      setRoutePreview(null);
      setRouteError(error.message || "Could not create a road route.");
    } finally {
      if (requestId === routeRequestId.current) setRouteLoading(false);
    }
  };

  const requestRoutePreview = (destination = selectedPlace) => {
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
        previewFromOrigin([coords.latitude, coords.longitude], "Your location", routingProfile, destination);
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

  useEffect(() => {
    const destinationId = location.state?.planDestinationId;
    if (!destinationId || plannedLocationKey.current === location.key) return;
    plannedLocationKey.current = location.key;

    const destination = places.find((place) => place.id === destinationId);
    navigate(location.pathname, { replace: true, state: null });
    if (!destination) {
      setRouteError("The selected destination is unavailable.");
      return;
    }

    selectPlace(destination);
    requestRoutePreview(destination);
  }, [location.key]);

  const chooseMapDestination = (coordinates) => {
    if (!isWithinPhilippines(coordinates)) {
      setRouteError("Choose a destination inside the Philippines.");
      return;
    }
    selectPlace({
      id: `map-destination-${Date.now()}`,
      name: "Selected map destination",
      category: "Map point",
      coordinates,
    });
  };

  const changeRoutingProfile = (profile) => {
    setRoutingProfile(profile);
    if (routePreview) {
      previewFromOrigin(routePreview.origin, originLabel, profile);
    }
  };

  const chooseRoute = (index) => {
    setSelectedRouteIndex(index);
    setRoutePreview(routeOptions[index]);
    setAnimateRoute(false);
  };

  const handleAnimationComplete = () => setAnimateRoute(false);

  return (
    <section className="relative isolate h-[calc(100dvh-144px-env(safe-area-inset-bottom))] md:h-[calc(100vh-72px)] md:min-h-[600px]">
      <OrmocMap
        onSelectPlace={selectPlace}
        onSearchChange={setSearch}
        search={search}
        visiblePlaces={visiblePlaces}
        routePreview={routePreview}
        animateRoute={animateRoute}
        selectedDestination={selectedPlace?.category === "Map point" ? selectedPlace : null}
        choosingOrigin={choosingOrigin}
        choosingDestination={choosingDestination}
        hidePlaceChips={Boolean(selectedPlace) || choosingOrigin || choosingDestination}
        onChooseOrigin={chooseMapOrigin}
        onChooseDestination={chooseMapDestination}
        onChooseDestinationMode={() => {
          setChoosingOrigin(false);
          setChoosingDestination(true);
          setRouteError("");
        }}
        onAnimationComplete={handleAnimationComplete}
      />
      {selectedPlace && (
        <section className="absolute bottom-3 left-3 right-3 z-[450] max-h-[min(42vh,320px)] overflow-y-auto overscroll-contain rounded-2xl border border-[#dce6f0] bg-white px-4 py-3 shadow-xl sm:bottom-4 sm:left-auto sm:right-16 sm:max-h-none sm:w-[min(540px,calc(100%-20rem))] sm:overflow-visible sm:p-5">
          <div className="mx-1 flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#e6f2fa] text-lg text-[#0b579f] sm:size-11 sm:text-xl">⌖</span>
            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-[#3383c1]">
                {routePreview ? `${routingProfile} route` : "Route to"}
              </p>
              <h2 className="mt-0.5 truncate text-sm font-bold text-[#173c5d]">{selectedPlace.name}</h2>
              <p className="mt-0.5 truncate text-[10px] text-[#71839a] sm:text-[11px]">
                {routePreview
                  ? `${originLabel} · ${routePreview.distanceKm.toFixed(1)} km · ${formatDuration(routePreview.durationMinutes)}`
                  : selectedPlace.category === "Map point"
                    ? "Selected destination · Philippines"
                    : `${selectedPlace.category} · Ormoc City`}
              </p>
            </div>
            <button
              aria-label="Close route destination"
              className="grid size-9 shrink-0 place-items-center rounded-lg text-lg text-[#71839a] hover:bg-[#f2f6fa]"
              onClick={() => selectPlace(null)}
              type="button"
            >
              ×
            </button>
          </div>

          <p className={`mt-2 text-[10px] leading-4 text-[#71839a] ${routeOptionsExpanded ? "block" : "hidden"} sm:block`}>
            {routePreview?.instructions[0] ||
              (routeLoading
                ? "Finding a road-following route…"
                : "Choose walking or driving. Local road data supports routes across the Philippines.")}
          </p>
          {routeError && <p className="mt-2 text-xs text-rose-700" role="alert">{routeError}</p>}

          <div className={`${routeOptionsExpanded ? "block" : "hidden"} sm:block`}>
            <div className="mt-3 flex gap-2">
              {["walking", "driving"].map((profile) => (
                <button
                  aria-pressed={routingProfile === profile}
                  className={`rounded-lg px-3 py-2 text-xs font-bold capitalize ${
                    routingProfile === profile
                      ? "bg-[#0b579f] text-white"
                      : "border border-[#cbdbea] text-[#41617d] hover:bg-[#f2f7fb]"
                  }`}
                  disabled={routeLoading}
                  key={profile}
                  onClick={() => changeRoutingProfile(profile)}
                  type="button"
                >
                  {profile}
                </button>
              ))}
            </div>

            {routeOptions.length > 1 && (
              <div aria-label="Alternative routes" className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="group">
                {routeOptions.map((option, index) => (
                  <button
                    aria-pressed={selectedRouteIndex === index}
                    className={`min-w-0 rounded-lg border px-2.5 py-2 text-left text-[10px] sm:px-3 sm:text-[11px] ${
                      selectedRouteIndex === index
                        ? "border-[#2786c2] bg-[#edf7fc] text-[#164b77]"
                        : "border-[#dce5ed] text-[#52677e] hover:bg-[#f7fafc]"
                    }`}
                    key={`${option.distanceKm}-${option.durationMinutes}-${index}`}
                    onClick={() => chooseRoute(index)}
                    type="button"
                  >
                    <span className="block truncate font-bold">Route {index + 1}{index === 0 ? " · Best" : ""}</span>
                    <span className="block truncate">{option.distanceKm.toFixed(1)} km · {formatDuration(option.durationMinutes)}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
              <button
                className="text-xs font-semibold text-[#287cb8] hover:underline"
                onClick={() => {
                  routeRequestId.current += 1;
                  setLocationLoading(false);
                  setRouteLoading(false);
                  setRouteError("");
                  setChoosingDestination(false);
                  setChoosingOrigin((current) => !current);
                  setAnimateRoute(false);
                }}
                type="button"
              >
                {choosingOrigin ? "Cancel map selection" : (
                  <>
                    <span className="sm:hidden">Choose start</span>
                    <span className="hidden sm:inline">Choose start on map</span>
                  </>
                )}
              </button>
              <button
                className="text-xs font-semibold text-[#287cb8] hover:underline"
                onClick={() => {
                  routeRequestId.current += 1;
                  setRouteLoading(false);
                  setRouteError("");
                  setChoosingOrigin(false);
                  setChoosingDestination((current) => !current);
                }}
                type="button"
              >
                {choosingDestination ? "Cancel destination selection" : (
                  <>
                    <span className="sm:hidden">Choose destination</span>
                    <span className="hidden sm:inline">Choose destination on map</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-end">
            <button
              aria-expanded={routeOptionsExpanded}
              className="rounded-lg px-2 py-2 text-[13px] font-semibold text-[#287cb8] hover:bg-[#f2f7fb] sm:hidden"
              onClick={() => setRouteOptionsExpanded((expanded) => !expanded)}
              type="button"
            >
              {routeOptionsExpanded ? "Hide options" : "Route options"}
            </button>
            <div className="flex gap-2">
              {!routePreview && (
                <button
                  className="rounded-lg border border-[#cbdbea] px-4 py-2.5 text-[13px] font-bold text-[#0b579f] hover:bg-[#f2f7fb]"
                  disabled={routeLoading || locationLoading}
                  onClick={() => requestRoutePreview()}
                  type="button"
                >
                  {locationLoading ? "Locating…" : routeLoading ? "Finding route…" : "Use my location"}
                </button>
              )}
              {routePreview && (
                <button
                  className="rounded-lg bg-[#2786c2] px-5 py-2.5 text-[13px] font-bold text-white shadow-sm transition hover:bg-[#176ba5]"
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
