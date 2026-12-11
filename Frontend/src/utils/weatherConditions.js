const conditions = new Map([
  [1, { label: "Mostly clear", icon: "🌤️" }],
  [2, { label: "Partly cloudy", icon: "⛅" }],
  [3, { label: "Cloudy", icon: "☁️" }],
  [45, { label: "Foggy", icon: "🌫️" }],
  [48, { label: "Foggy", icon: "🌫️" }],
  [51, { label: "Drizzle", icon: "🌦️" }],
  [53, { label: "Drizzle", icon: "🌦️" }],
  [55, { label: "Drizzle", icon: "🌧️" }],
  [56, { label: "Freezing drizzle", icon: "🌧️" }],
  [57, { label: "Freezing drizzle", icon: "🌧️" }],
  [61, { label: "Rain", icon: "🌧️" }],
  [63, { label: "Rain", icon: "🌧️" }],
  [65, { label: "Heavy rain", icon: "🌧️" }],
  [66, { label: "Freezing rain", icon: "🌧️" }],
  [67, { label: "Freezing rain", icon: "🌧️" }],
  [71, { label: "Snow", icon: "🌨️" }],
  [73, { label: "Snow", icon: "🌨️" }],
  [75, { label: "Heavy snow", icon: "❄️" }],
  [77, { label: "Snow grains", icon: "❄️" }],
  [80, { label: "Rain showers", icon: "🌦️" }],
  [81, { label: "Rain showers", icon: "🌧️" }],
  [82, { label: "Heavy rain showers", icon: "🌧️" }],
  [85, { label: "Snow showers", icon: "🌨️" }],
  [86, { label: "Heavy snow showers", icon: "❄️" }],
  [95, { label: "Thunderstorm", icon: "⛈️" }],
  [96, { label: "Thunderstorm with hail", icon: "⛈️" }],
  [99, { label: "Thunderstorm with hail", icon: "⛈️" }],
]);

export function getWeatherCondition(code, isDay) {
  if (code === 0) {
    return isDay
      ? { label: "Sunny", icon: "☀️" }
      : { label: "Clear night", icon: "🌙" };
  }

  return conditions.get(code) || null;
}
