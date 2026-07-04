/* Weather API Module — Handles all fetch() calls to WeatherAPI.com */

const API_KEY = import.meta.env.VITE_API_KEY as string;
const BASE_URL = 'https://api.weatherapi.com/v1/forecast.json';

export interface HourlyForecast {
  time: string;
  hour: number;
  temp_c: number;
  condition: string;
  condition_code: number;
  condition_icon: string;
  is_day: number;
}

export interface AirQuality {
  pm2_5: number;
  pm10: number;
  o3: number;
  no2: number;
  co: number;
  index: number;
}

export interface Astro {
  sunrise: string;
  sunset: string;
}

export interface DayForecast {
  date: string;
  maxtemp_c: number;
  mintemp_c: number;
  avgtemp_c: number;
  maxwind_kph: number;
  humidity: number;
  condition: string;
  condition_code: number;
  condition_icon: string;
  daily_chance_of_rain: number;
  astro: Astro;
  hourly: HourlyForecast[];
}

export interface WeatherData {
  city: string;
  country: string;
  temp_c: number;
  condition: string;
  condition_code: number;
  condition_icon: string;
  humidity: number;
  wind_kph: number;
  pressure_mb: number;
  uv: number;
  is_day: number;
  feels_like_c: number;
  air_quality: AirQuality;
  astro: Astro;
  hourly: HourlyForecast[];
  forecast: DayForecast[];
}

export type ApiErrorKind = 'notfound' | 'auth' | 'server' | 'connection' | 'unknown';

export interface ApiError {
  city: string;
  message: string;
  kind: ApiErrorKind;
}

/** Connectivity/server errors warrant a global "check connection / refresh" dialog */
export function isConnectivityError(kind: ApiErrorKind): boolean {
  return kind === 'connection' || kind === 'server';
}

/**
 * Maps WeatherAPI condition codes to Material Symbols icon names
 */
export function getWeatherIconName(code: number, isDay: number): string {
  if (code >= 386 && code <= 399) return 'thunderstorm';
  if (code >= 353 && code <= 365) return 'grain';
  if (code >= 302 && code <= 352) return 'rainy';
  if (code >= 368 && code <= 395) return 'weather_snowy';
  if (code >= 143 && code <= 201) return 'foggy';
  if (code === 103 || code === 106) return 'cloud';
  if (code === 104) return isDay ? 'partly_cloudy_day' : 'partly_cloudy_night';
  if (code === 100 || code === 113) return isDay ? 'wb_sunny' : 'bedtime';
  return isDay ? 'wb_sunny' : 'cloud';
}

/**
 * Maps AQI index to label
 */
export function getAQILabel(index: number): { label: string; color: string; band: string } {
  if (index <= 3) return { label: 'Good', color: '#4ade80', band: 'Low Health Risk' };
  if (index <= 6) return { label: 'Moderate', color: '#facc15', band: 'Moderate Health Risk' };
  if (index <= 9) return { label: 'Unhealthy', color: '#f87171', band: 'High Health Risk' };
  return { label: 'Hazardous', color: '#dc2626', band: 'Very High Health Risk' };
}

/**
 * Normalizes WeatherAPI's protocol-relative icon URL to https
 * e.g. "//cdn.weatherapi.com/weather/64x64/day/176.png"
 */
function iconUrl(icon: unknown): string {
  const url = (icon as string) || '';
  if (url.startsWith('//')) return `https:${url}`;
  return url;
}

/**
 * Parses raw API hour into HourlyForecast
 */
function parseHour(h: Record<string, unknown>): HourlyForecast {
  const time = h.time as string; // "2026-07-04 00:00"
  const hour = parseInt(time.slice(11, 13), 10);
  const cond = h.condition as Record<string, unknown>;
  return {
    time,
    hour,
    temp_c: h.temp_c as number,
    condition: cond.text as string,
    condition_code: cond.code as number,
    condition_icon: iconUrl(cond.icon),
    is_day: h.is_day as number,
  };
}

/**
 * Parses a raw forecastday entry into DayForecast
 */
function parseForecastDay(day: Record<string, unknown>): DayForecast {
  const dayData = day.day as Record<string, unknown>;
  const astroData = day.astro as Record<string, unknown>;
  const cond = dayData.condition as Record<string, unknown>;
  const hours = (day.hour as Record<string, unknown>[]).map(parseHour);

  return {
    date: day.date as string,
    maxtemp_c: dayData.maxtemp_c as number,
    mintemp_c: dayData.mintemp_c as number,
    avgtemp_c: dayData.avgtemp_c as number,
    maxwind_kph: dayData.maxwind_kph as number,
    humidity: dayData.avghumidity as number,
    condition: cond.text as string,
    condition_code: cond.code as number,
    condition_icon: iconUrl(cond.icon),
    daily_chance_of_rain: (dayData.daily_chance_of_rain as number) || 0,
    astro: {
      sunrise: astroData.sunrise as string,
      sunset: astroData.sunset as string,
    },
    hourly: hours,
  };
}

/**
 * Fetches weather with forecast, air quality, and alerts for a single city
 * Uses: forecast.json?key=X&q=City&days=3&aqi=yes&alerts=yes
 */
export async function fetchWeather(city: string): Promise<WeatherData | ApiError> {
  try {
    const url = `${BASE_URL}?key=${API_KEY}&q=${encodeURIComponent(city)}&days=3&aqi=yes&alerts=yes`;
    const response = await fetch(url);

    if (!response.ok) {
      if (response.status === 400) return { city, message: 'City not found', kind: 'notfound' };
      if (response.status === 401 || response.status === 403)
        return { city, message: 'Invalid API key', kind: 'auth' };
      if (response.status >= 500)
        return { city, message: `Service error (HTTP ${response.status})`, kind: 'server' };
      return { city, message: `HTTP ${response.status}`, kind: 'unknown' };
    }

    const data = await response.json();
    const current = data.current;
    const aq = current.air_quality || {};
    const forecastDays = (data.forecast.forecastday as Record<string, unknown>[]).map(parseForecastDay);
    const today = forecastDays[0];

    return {
      city: data.location.name,
      country: data.location.country,
      temp_c: current.temp_c,
      condition: current.condition.text,
      condition_code: current.condition.code,
      condition_icon: iconUrl(current.condition.icon),
      humidity: current.humidity,
      wind_kph: current.wind_kph,
      pressure_mb: current.pressure_mb,
      uv: current.uv,
      is_day: current.is_day,
      feels_like_c: current.feelslike_c,
      air_quality: {
        pm2_5: +(aq.pm2_5 as number)?.toFixed(1) || 0,
        pm10: +(aq.pm10 as number)?.toFixed(1) || 0,
        o3: +(aq.o3 as number)?.toFixed(1) || 0,
        no2: +(aq.no2 as number)?.toFixed(1) || 0,
        co: +(aq.co as number)?.toFixed(1) || 0,
        index: (aq['us-epa-index'] as number) || 0,
      },
      astro: today.astro,
      hourly: today.hourly,
      forecast: forecastDays,
    };
  } catch (error) {
    if (error instanceof TypeError) {
      return { city, message: 'Network error — check your connection', kind: 'connection' };
    }
    return { city, message: 'Failed to fetch weather data', kind: 'connection' };
  }
}

/**
 * Fetches weather for multiple cities simultaneously using Promise.allSettled
 */
export async function fetchMultipleCities(
  cities: string[]
): Promise<PromiseSettledResult<WeatherData | ApiError>[]> {
  const promises = cities.map((city) => fetchWeather(city));
  return Promise.allSettled(promises);
}

/**
 * Returns the default cities from VITE_DEFAULT_CITIES env var
 */
export function getDefaultCities(): string[] {
  const envCities = import.meta.env.VITE_DEFAULT_CITIES as string;
  if (envCities) {
    return envCities.split(',').map((c) => c.trim()).filter(Boolean);
  }
  return ['London', 'Tokyo', 'New York'];
}
