import assert from "node:assert/strict";
import test from "node:test";
import { getWeatherCondition } from "./weatherConditions.js";

test("clear sky conditions reflect whether it is day or night", () => {
  assert.equal(getWeatherCondition(0, true).label, "Sunny");
  assert.equal(getWeatherCondition(0, false).label, "Clear night");
});

test("cloud and rain codes provide readable conditions", () => {
  assert.equal(getWeatherCondition(3, true).label, "Cloudy");
  assert.equal(getWeatherCondition(63, true).label, "Rain");
});

test("unsupported weather codes are not presented as valid conditions", () => {
  assert.equal(getWeatherCondition(999, true), null);
});
