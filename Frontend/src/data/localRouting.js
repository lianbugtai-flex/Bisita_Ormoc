import { isWithinOrmoc } from "./routePreview.js";

const localRouteEndpoint = "/routing";
const supportedProfiles = new Set(["walking", "cycling", "driving"]);

function isCoordinatePair(value) {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1])
  );
}

function describeStep(step) {
  const type = step?.maneuver?.type;
  const modifier = step?.maneuver?.modifier;
  const road = typeof step?.name === "string" && step.name ? step.name : "";

  if (type === "arrive") return "Arrive at your destination";
  if (type === "depart") {
    return `Head${modifier ? ` ${modifier}` : ""}${road ? ` on ${road}` : ""}`;
  }
  if (type === "turn" || type === "end of road") {
    return `Turn${modifier ? ` ${modifier}` : ""}${road ? ` onto ${road}` : ""}`;
  }
  if (type === "roundabout" || type === "rotary") {
    return `Enter the roundabout${road ? ` onto ${road}` : ""}`;
  }
  if (type === "merge") {
    return `Merge${modifier ? ` ${modifier}` : ""}${road ? ` onto ${road}` : ""}`;
  }
  return `Continue${road ? ` on ${road}` : ""}`;
}

export function normalizeOsrmRouteResponse(data, origin, destination, profile = "walking") {
  if (!isCoordinatePair(origin) || !isCoordinatePair(destination?.coordinates)) {
    throw new Error("A valid starting point and destination are required.");
  }
  if (!isWithinOrmoc(origin) || !isWithinOrmoc(destination.coordinates)) {
    throw new Error("Routes are available only between locations inside Ormoc City.");
  }
  if (data?.code !== "Ok") {
    throw new Error(
      data?.message || `The local routing service returned ${data?.code || "an invalid response"}.`
    );
  }

  const route = data.routes?.[0];
  const geoJsonCoordinates = route?.geometry?.coordinates;
  if (
    !Array.isArray(geoJsonCoordinates) ||
    geoJsonCoordinates.length < 2 ||
    !geoJsonCoordinates.every(isCoordinatePair)
  ) {
    throw new Error("The local routing service did not return a valid road route.");
  }

  const coordinates = geoJsonCoordinates.map(([longitude, latitude]) => [latitude, longitude]);
  if (!coordinates.every(isWithinOrmoc)) {
    throw new Error("The road route leaves Ormoc City and cannot be shown on this map.");
  }
  if (
    !Number.isFinite(route.distance) ||
    route.distance < 0 ||
    !Number.isFinite(route.duration) ||
    route.duration < 0
  ) {
    throw new Error("The local routing service returned invalid distance or duration values.");
  }

  const instructions = (Array.isArray(route.legs) ? route.legs : [])
    .flatMap((leg) => (Array.isArray(leg?.steps) ? leg.steps : []))
    .map(describeStep);

  return {
    origin,
    destination,
    coordinates,
    distanceKm: route.distance / 1000,
    durationMinutes: Math.max(1, Math.ceil(route.duration / 60)),
    instructions,
    profile,
  };
}

export async function requestLocalRoute(origin, destination, profile = "walking") {
  if (!supportedProfiles.has(profile)) {
    throw new Error(`Unsupported routing profile: ${profile}.`);
  }
  if (!isCoordinatePair(origin) || !isCoordinatePair(destination?.coordinates)) {
    throw new Error("A valid starting point and destination are required.");
  }
  if (!isWithinOrmoc(origin) || !isWithinOrmoc(destination.coordinates)) {
    throw new Error("Routes are available only between locations inside Ormoc City.");
  }

  const coordinates = [origin, destination.coordinates]
    .map(([latitude, longitude]) => `${longitude},${latitude}`)
    .join(";");
  const url =
    `${localRouteEndpoint}/route/v1/${profile}/${coordinates}` +
    "?overview=full&geometries=geojson&steps=true";
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(url, { signal: controller.signal });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 404) {
        throw new Error(
          `The local server returned 404 for /route/v1/${profile}. Ensure VITE_ROUTING_API_URL points to the Ormoc router, not the Bisita API.`
        );
      }
      throw new Error(
        data?.message ||
          `The local routing service returned HTTP ${response.status}. Check that it is running.`
      );
    }
    return normalizeOsrmRouteResponse(data, origin, destination, profile);
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("The local routing service timed out. Check that it is running and try again.");
    }
    if (error instanceof TypeError) {
      throw new Error("The local routing service is unavailable. Start it at http://localhost:5001 and try again.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}
