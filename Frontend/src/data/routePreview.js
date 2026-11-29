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
