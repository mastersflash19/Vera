export interface LiveWeatherSnapshot {
  temperatureC: number;
  feelsLikeC: number;
  windKmh: number;
  precipitationMm: number;
  conditionLabel: string;
  summary: string;
  isWarm: boolean;
  source: "gps-live" | "fallback";
}

function describeWeatherCode(code: number | undefined, precipitationMm: number): string {
  if (precipitationMm > 0) return "Rain / showers";
  if (code === 0) return "Clear sky";
  if (code === 1 || code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Foggy / misty";
  if (code !== undefined && code >= 51 && code <= 67) return "Drizzle / rain";
  if (code !== undefined && code >= 80 && code <= 82) return "Rain showers";
  if (code !== undefined && code >= 95) return "Thunderstorms";
  return "Mild conditions";
}

function getBrowserCoords(): Promise<{ lat: number; lon: number; isGps: boolean }> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) {
      resolve({ lat: -25.8603, lon: 28.1894, isGps: false });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          isGps: true,
        }),
      () => resolve({ lat: -25.8603, lon: 28.1894, isGps: false }),
      { timeout: 5000, maximumAge: 600_000 }
    );
  });
}

export async function fetchLiveWeather(): Promise<LiveWeatherSnapshot> {
  const { lat, lon, isGps } = await getBrowserCoords();

  try {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.searchParams.set("latitude", String(lat));
    url.searchParams.set("longitude", String(lon));
    url.searchParams.set(
      "current",
      "temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m"
    );

    const res = await fetch(url.toString());
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }

    const data = await res.json();
    const current = data?.current ?? {};
    const temp = Math.round(Number(current.temperature_2m ?? 22));
    const feelsLike = Math.round(Number(current.apparent_temperature ?? temp));
    const wind = Math.round(Number(current.wind_speed_10m ?? 10));
    const precip = Number(current.precipitation ?? 0);
    const label = describeWeatherCode(
      typeof current.weather_code === "number" ? current.weather_code : undefined,
      precip
    );

    return {
      temperatureC: temp,
      feelsLikeC: feelsLike,
      windKmh: wind,
      precipitationMm: precip,
      conditionLabel: label,
      summary: `${temp}°C (feels ${feelsLike}°C), ${label.toLowerCase()}, wind ${wind} km/h${
        precip > 0 ? `, rain ${precip} mm` : ""
      }`,
      isWarm: temp >= 21 && precip === 0,
      source: isGps ? "gps-live" : "fallback",
    };
  } catch {
    return {
      temperatureC: 22,
      feelsLikeC: 22,
      windKmh: 12,
      precipitationMm: 0,
      conditionLabel: "Mild & dry",
      summary: "22°C, mild & dry, light breeze",
      isWarm: true,
      source: "fallback",
    };
  }
}