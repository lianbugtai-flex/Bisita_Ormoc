import { ormocBoundary } from "./ormocPlaces.js";

export const philippinesBounds = {
  minLatitude: 4,
  maxLatitude: 21.5,
  minLongitude: 116,
  maxLongitude: 127.5,
};

export function isWithinPhilippines([latitude, longitude]) {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= philippinesBounds.minLatitude &&
    latitude <= philippinesBounds.maxLatitude &&
    longitude >= philippinesBounds.minLongitude &&
    longitude <= philippinesBounds.maxLongitude
  );
}

export function isWithinOrmoc([latitude, longitude]) {
  let inside = false;
  for (let i = 0, j = ormocBoundary.length - 1; i < ormocBoundary.length; j = i++) {
    const [currentLongitude, currentLatitude] = ormocBoundary[i];
    const [previousLongitude, previousLatitude] = ormocBoundary[j];
    const crossesLatitude = (currentLatitude > latitude) !== (previousLatitude > latitude);
    if (
      crossesLatitude &&
      longitude <
        ((previousLongitude - currentLongitude) * (latitude - currentLatitude)) /
          (previousLatitude - currentLatitude) +
          currentLongitude
    ) {
      inside = !inside;
    }
  }
  return inside;
}

export function interpolateRoutePosition(coordinates, progress) {
  if (!Array.isArray(coordinates) || coordinates.length === 0 || !Number.isFinite(progress)) {
    return null;
  }
  if (
    !coordinates.every(
      (point) =>
        Array.isArray(point) &&
        Number.isFinite(point[0]) &&
        Number.isFinite(point[1])
    )
  ) {
    return null;
  }
  if (coordinates.length === 1) return coordinates[0];

  const clampedProgress = Math.max(0, Math.min(progress, 1));
  const segmentLengths = [];
  let totalLength = 0;
  for (let index = 0; index < coordinates.length - 1; index += 1) {
    const from = coordinates[index];
    const to = coordinates[index + 1];
    const latitude = ((from[0] + to[0]) / 2) * (Math.PI / 180);
    const length = Math.hypot(
      to[0] - from[0],
      (to[1] - from[1]) * Math.cos(latitude)
    );
    segmentLengths.push(length);
    totalLength += length;
  }
  if (totalLength === 0) return coordinates[0];

  const targetLength = clampedProgress * totalLength;
  let traversedLength = 0;
  for (let index = 0; index < segmentLengths.length; index += 1) {
    const segmentLength = segmentLengths[index];
    if (targetLength <= traversedLength + segmentLength || index === segmentLengths.length - 1) {
      const from = coordinates[index];
      const to = coordinates[index + 1];
      const between = segmentLength === 0 ? 0 : (targetLength - traversedLength) / segmentLength;
      return [
        from[0] + (to[0] - from[0]) * between,
        from[1] + (to[1] - from[1]) * between,
      ];
    }
    traversedLength += segmentLength;
  }
  return coordinates[coordinates.length - 1];
}

export function getRouteBearing(coordinates, progress) {
  if (
    !Array.isArray(coordinates) ||
    coordinates.length < 2 ||
    !Number.isFinite(progress) ||
    !coordinates.every(
      (point) =>
        Array.isArray(point) &&
        Number.isFinite(point[0]) &&
        Number.isFinite(point[1])
    )
  ) {
    return 0;
  }

  const clampedProgress = Math.max(0, Math.min(progress, 1));
  const sampleProgress = 0.001;
  const fromProgress =
    clampedProgress === 1 ? Math.max(0, 1 - sampleProgress) : clampedProgress;
  const toProgress =
    clampedProgress === 1 ? 1 : Math.min(1, clampedProgress + sampleProgress);
  const from = interpolateRoutePosition(coordinates, fromProgress);
  const to = interpolateRoutePosition(coordinates, toProgress);
  if (!from || !to) return 0;

  const radians = Math.PI / 180;
  const firstLatitude = from[0] * radians;
  const secondLatitude = to[0] * radians;
  const longitudeDelta = (to[1] - from[1]) * radians;
  const y = Math.sin(longitudeDelta) * Math.cos(secondLatitude);
  const x =
    Math.cos(firstLatitude) * Math.sin(secondLatitude) -
    Math.sin(firstLatitude) * Math.cos(secondLatitude) * Math.cos(longitudeDelta);
  if (Math.hypot(x, y) < Number.EPSILON) return 0;
  return (Math.atan2(y, x) / radians + 360) % 360;
}
