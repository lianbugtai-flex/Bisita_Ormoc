import test from "node:test";
import assert from "node:assert/strict";
import { ormocBoundary, places } from "./ormocPlaces.js";
import {
  normalizeOsrmRouteOptions,
  normalizeOsrmRouteResponse,
  requestLocalRoute,
} from "./localRouting.js";
import {
  getRouteBearing,
  interpolateRoutePosition,
  isWithinOrmoc,
  isWithinPhilippines,
} from "./routePreview.js";

function isInsideBoundary(longitude, latitude) {
  let inside = false;
  for (let i = 0, j = ormocBoundary.length - 1; i < ormocBoundary.length; j = i++) {
    const [currentLongitude, currentLatitude] = ormocBoundary[i];
    const [previousLongitude, previousLatitude] = ormocBoundary[j];
    const intersects =
      currentLatitude > latitude !== previousLatitude > latitude &&
      longitude <
        ((previousLongitude - currentLongitude) * (latitude - currentLatitude)) /
          (previousLatitude - currentLatitude) +
          currentLongitude;
    if (intersects) inside = !inside;
  }
  return inside;
}

test("every map place is within Ormoc City", () => {
  assert.ok(places.length > 0);
  for (const place of places) {
    const [latitude, longitude] = place.coordinates;
    assert.ok(
      isInsideBoundary(longitude, latitude),
      `${place.name} must be inside the Ormoc City boundary`
    );
  }
});

test("place identifiers and category values are valid", () => {
  const ids = places.map((place) => place.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const place of places) {
    assert.match(place.id, /^[a-z0-9-]+$/);
    assert.ok(place.name);
    assert.ok(place.category);
    assert.ok(place.image);
  }
});

test("every place has five distinct carousel images", () => {
  for (const place of places) {
    const images = [
      place.image,
      ...place.galleryImages.filter((image) => image !== place.image),
    ].slice(0, 5);
    assert.equal(images.length, 5, `${place.name} must have five carousel images`);
    assert.equal(new Set(images).size, 5, `${place.name} carousel images must be unique`);
  }
});

test("OSRM GeoJSON routes are converted to Leaflet coordinates and route metrics", () => {
  const plaza = places.find((place) => place.id === "ormoc-plaza");
  const sabinResort = places.find((place) => place.id === "sabin-resort");
  const [originLat, originLon] = plaza.coordinates;
  const [destinationLat, destinationLon] = sabinResort.coordinates;
  const route = normalizeOsrmRouteResponse(
    {
      code: "Ok",
      routes: [{
        distance: 1250,
        duration: 900,
        geometry: {
          type: "LineString",
          coordinates: [[originLon, originLat], [destinationLon, destinationLat]],
        },
        legs: [{
          steps: [
            { name: "Rizal Street", maneuver: { type: "depart", modifier: "north" } },
            { name: "", maneuver: { type: "arrive" } },
          ],
        }],
      }],
    },
    plaza.coordinates,
    sabinResort
  );

  assert.equal(route.distanceKm, 1.25);
  assert.equal(route.durationMinutes, 15);
  assert.deepEqual(route.coordinates[0], plaza.coordinates);
  assert.deepEqual(route.coordinates.at(-1), sabinResort.coordinates);
  assert.ok(route.coordinates.every(isWithinOrmoc));
  assert.deepEqual(route.instructions, ["Head north on Rizal Street", "Arrive at your destination"]);
});

test("Philippines-wide route geometry may extend outside Ormoc City", () => {
  const plaza = places.find((place) => place.id === "ormoc-plaza");
  const [latitude, longitude] = plaza.coordinates;
  const route = normalizeOsrmRouteResponse(
    {
      code: "Ok",
      routes: [{
        distance: 100,
        duration: 60,
        geometry: {
          type: "LineString",
          coordinates: [[longitude, latitude], [124.6, 11.3]],
        },
      }],
    },
    plaza.coordinates,
    plaza
  );
  assert.ok(route.coordinates.every(isWithinPhilippines));
  assert.ok(!route.coordinates.every(isWithinOrmoc));
});

test("route normalization preserves multiple alternatives and rejects out-of-coverage geometry", () => {
  const plaza = places.find((place) => place.id === "ormoc-plaza");
  const [latitude, longitude] = plaza.coordinates;
  const route = {
    distance: 1250,
    duration: 900,
    geometry: {
      type: "LineString",
      coordinates: [[longitude, latitude], [124.6, 11.3]],
    },
  };
  const alternatives = normalizeOsrmRouteOptions(
    { code: "Ok", routes: [route, { ...route, distance: 1800, duration: 1200 }] },
    plaza.coordinates,
    plaza,
    "driving"
  );
  assert.equal(alternatives.length, 2);
  assert.equal(alternatives[1].distanceKm, 1.8);
  assert.equal(alternatives[0].profile, "driving");
  assert.ok(isWithinPhilippines([11, 124.6]));
  assert.ok(!isWithinPhilippines([35, 139]));

  assert.throws(
    () => normalizeOsrmRouteResponse(
      {
        code: "Ok",
        routes: [{
          ...route,
          geometry: { type: "LineString", coordinates: [[longitude, latitude], [139, 35]] },
        }],
      },
      plaza.coordinates,
      plaza
    ),
    /leaves the Philippines/
  );
});

test("OSRM route errors and incomplete geometry are surfaced", () => {
  const plaza = places.find((place) => place.id === "ormoc-plaza");
  assert.throws(
    () => normalizeOsrmRouteResponse({ code: "NoRoute", message: "No route found" }, plaza.coordinates, plaza),
    /No route found/
  );
  assert.throws(
    () => normalizeOsrmRouteResponse({ code: "Ok", routes: [] }, plaza.coordinates, plaza),
    /valid road route/
  );
});

test("walking and driving requests use the local OSRM-compatible endpoints", async () => {
  const plaza = places.find((place) => place.id === "ormoc-plaza");
  const sabinResort = places.find((place) => place.id === "sabin-resort");
  const originalFetch = globalThis.fetch;
  const [originLat, originLon] = plaza.coordinates;
  const [destinationLat, destinationLon] = sabinResort.coordinates;
  const requestUrls = [];

  globalThis.fetch = async (url) => {
    requestUrls.push(url);
    return {
      ok: true,
      json: async () => ({
        code: "Ok",
        routes: [{
          distance: 500,
          duration: 300,
          geometry: {
            type: "LineString",
            coordinates: [[originLon, originLat], [destinationLon, destinationLat]],
          },
        }],
      }),
    };
  };

  try {
    await requestLocalRoute(plaza.coordinates, sabinResort, "walking");
    await requestLocalRoute(plaza.coordinates, sabinResort, "driving");
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.deepEqual(requestUrls.map((url) => url.match(/^\/routing\/route\/v1\/(walking|driving)\//)?.[1]), [
    "walking",
    "driving",
  ]);
  assert.ok(requestUrls.every((url) => url.endsWith("?overview=full&geometries=geojson&steps=true")));
});

test("route animation interpolation clamps its final frame and rejects invalid paths", () => {
  const coordinates = [[11, 124], [11.1, 124.1]];
  assert.deepEqual(interpolateRoutePosition(coordinates, 1), coordinates[1]);
  assert.deepEqual(interpolateRoutePosition(coordinates, 3), coordinates[1]);
  assert.equal(interpolateRoutePosition([], 0.5), null);
  assert.equal(interpolateRoutePosition([[11, 124], [Number.NaN, 124]], 0.5), null);
  assert.equal(interpolateRoutePosition(coordinates, Number.NaN), null);
});

test("route animation advances by distance across uneven route geometry", () => {
  const coordinates = [[0, 0], [0, 0.2], [0.8, 0.2]];
  assert.deepEqual(interpolateRoutePosition(coordinates, 0.5), [0.3, 0.2]);
});

test("route simulation heading follows the route direction, including its endpoint", () => {
  const eastbound = [[0, 0], [0, 1]];
  const northbound = [[0, 0], [1, 0]];
  assert.ok(Math.abs(getRouteBearing(eastbound, 0) - 90) < 0.01);
  assert.ok(Math.abs(getRouteBearing(northbound, 0) - 0) < 0.01);
  assert.ok(Math.abs(getRouteBearing(eastbound, 1) - 90) < 0.01);
  assert.equal(getRouteBearing([[0, 0]], 0.5), 0);
});
