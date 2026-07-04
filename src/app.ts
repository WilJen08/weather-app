/* WeatherFlow — App Module: DOM manipulation and rendering */

import './tokens.css';
import './style.css';
import { fetchMultipleCities, fetchWeather, getDefaultCities, getAQILabel, isConnectivityError } from './api.ts';
import type { WeatherData, ApiError, HourlyForecast, AirQuality, Astro } from './api.ts';

const BOOKMARK_KEY = 'wf_bookmark';
const APP_NAME = (import.meta.env.VITE_APP_NAME as string) || 'WeatherFlow';

/** Deduped (case-insensitive) city list; count follows VITE_DEFAULT_CITIES */
function normalizeCities(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const name = raw.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(name);
    }
  }
  return out.length ? out : ['London'];
}

// Dashboard state
const CARDS_PER_PAGE = 3;
let cities = normalizeCities(getDefaultCities());
let bookmarked: string | null = localStorage.getItem(BOOKMARK_KEY);
let gridPage = 0;
const weatherCache = new Map<string, WeatherData | ApiError>();

const sameCity = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

const MATERIAL_SYMBOL_SVG: Record<string, string> = {
  cloud_queue: '<svg viewBox="0 0 24 24"><path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM19 18H6c-2.21 0-4-1.79-4-4s1.79-4 4-4h.71C7.37 7.69 9.48 6 12 6c3.04 0 5.5 2.46 5.5 5.5v.5H19c1.66 0 3 1.34 3 3s-1.34 3-3 3z"/></svg>',
  search: '<svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>',
  more_vert: '<svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>',
  water_drop: '<svg viewBox="0 0 24 24"><path d="M12 2c-5.33 4.55-8 8.48-8 11.8 0 4.98 3.8 8.2 8 8.2s8-3.22 8-8.2C20 10.48 17.33 6.55 12 2z"/></svg>',
  sunny: '<svg viewBox="0 0 24 24"><path d="M6.76 4.84l-1.8-1.79-1.41 1.41 1.79 1.79 1.42-1.41zM4 10.5H1v2h3v-2zm9-9.95h-2V3.5h2V.55zm7.45 3.91l-1.41-1.41-1.79 1.79 1.41 1.41 1.79-1.79zm-3.21 13.7l1.79 1.8 1.41-1.41-1.8-1.79-1.4 1.4zM20 10.5v2h3v-2h-3zm-8-5c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6-2.69-6-6-6zm-1 16.95h2V19.5h-2v2.95zm-7.45-3.91l1.41 1.41 1.79-1.8-1.41-1.41-1.79 1.8z"/></svg>',
  air: '<svg viewBox="0 0 24 24"><path d="M14.5 17c0 1.65-1.35 3-3 3s-3-1.35-3-3h2c0 .55.45 1 1 1s1-.45 1-1-.45-1-1-1H2v-2h9.5c1.65 0 3 1.35 3 3zM19 6.5C19 4.57 17.43 3 15.5 3S12 4.57 12 6.5h2c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5S16.33 8 15.5 8H2v2h13.5c1.93 0 3.5-1.57 3.5-3.5zm-.5 4.5H2v2h16.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5S17 15.33 17 14.5h-2c0 1.93 1.57 3.5 3.5 3.5s3.5-1.57 3.5-3.5-1.57-3.5-3.5-3.5z"/></svg>',
  light_mode: '<svg viewBox="0 0 24 24"><path d="M6.76 4.84l-1.8-1.79-1.41 1.41 1.79 1.79 1.42-1.41zM4 10.5H1v2h3v-2zm9-9.95h-2V3.5h2V.55zm7.45 3.91l-1.41-1.41-1.79 1.79 1.41 1.41 1.79-1.79zm-3.21 13.7l1.79 1.8 1.41-1.41-1.8-1.79-1.4 1.4zM20 10.5v2h3v-2h-3zm-8-5c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6-2.69-6-6-6zm-1 16.95h2V19.5h-2v2.95zm-7.45-3.91l1.41 1.41 1.79-1.8-1.41-1.41-1.79 1.8z"/></svg>',
  wb_twilight: '<svg viewBox="0 0 24 24"><path d="M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1zm1-9h1V4H2v1h1v3zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1zm5 6h14v-2H7v2zm0-4h14v-2H7v2zm0-6v2h14V7H7z"/></svg>',
  error: '<svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>',
  explore: '<svg viewBox="0 0 24 24"><path d="M12 10.9c-.61 0-1.1.49-1.1 1.1s.49 1.1 1.1 1.1c.61 0 1.1-.49 1.1-1.1s-.49-1.1-1.1-1.1zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm2.19 12.19L6 18l3.81-8.19L18 6l-3.81 8.19z"/></svg>',
  add_circle: '<svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11h-4v4h-2v-4H7v-2h4V7h2v4h4v2z"/></svg>',
  format_list_bulleted: '<svg viewBox="0 0 24 24"><path d="M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24"><path d="M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z"/></svg>',
  bookmark_border: '<svg viewBox="0 0 24 24"><path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2zm0 15l-5-2.18L7 18V5h10v13z"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.9959.9959 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>',
};

function icon(name: string, size = 24): string {
  const svg = MATERIAL_SYMBOL_SVG[name] || MATERIAL_SYMBOL_SVG['cloud_queue'];
  return `<span class="material-symbol" style="width:${size}px;height:${size}px;display:inline-flex">${svg}</span>`;
}

/**
 * Renders WeatherAPI's condition icon as an <img>
 */
function weatherImg(url: string, alt: string, size = 48): string {
  return `<img class="weather-icon" src="${url}" alt="${alt}" width="${size}" height="${size}" loading="lazy" style="width:${size}px;height:${size}px;object-fit:contain">`;
}

/**
 * Creates the full page HTML skeleton
 */
function renderSkeleton(): void {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) return;
  document.title = APP_NAME;

  app.innerHTML = `
    <!-- Loading Overlay -->
    <div class="loading-screen" id="loadingOverlay">
      <div style="display:flex;flex-direction:column;align-items:center;gap:24px">
        <div class="loading-spinner"></div>
        <p class="text-headline-md" style="color:var(--color-primary);animation:pulse 2s ease-in-out infinite">
          Initializing Atmospheric Data…
        </p>
      </div>
    </div>

    <!-- Header -->
    <header class="header">
      <div class="header__brand">
        <div class="header__icon">${icon('cloud_queue', 24)}</div>
        <h1 class="header__title">${APP_NAME}</h1>
      </div>
      <div class="header__actions">
        <div class="header__search">
          <svg class="header__search-icon" viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" fill="currentColor"/></svg>
          <input type="text" id="citySearch" placeholder="Search city…" autocomplete="off">
        </div>
      </div>
    </header>

    <!-- Main Content -->
    <main class="main">
      <!-- Hero Section -->
      <section class="hero" id="heroSection">
        <div class="glass-card hero__card" id="heroCard" style="position:relative">
          <div>
            <p class="hero__label">Selected Location</p>
            <div class="hero__city-row">
              <h2 class="text-display-hero-mobile hero__city" id="heroCity">—</h2>
              <span class="hero__icon-badge">
                <img id="heroIcon" class="weather-icon" alt="" width="32" height="32" style="display:block;width:32px;height:32px;object-fit:contain">
              </span>
            </div>
            <div class="hero__temp-row">
              <span class="hero__temp" id="heroTemp">—°C</span>
              <div class="hero__divider"></div>
              <span class="hero__condition" id="heroCondition">Loading…</span>
            </div>
            <div class="hero__hourly">
              <p class="hero__label" style="margin-top:32px;margin-bottom:16px">Hourly Forecast</p>
              <div class="hero__hourly-scroll" id="hourlyScroll">
                ${Array.from({ length: 5 }, (_, i) => `
                <div class="hero__hourly-item">
                  <span class="text-label-sm" style="color:var(--color-on-surface-variant)">${i === 0 ? 'Now' : '—'}</span>
                  <span class="skeleton" style="width:24px;height:24px;border-radius:50%"></span>
                  <span class="hero__hourly-temp">—°</span>
                </div>`).join('')}
              </div>
            </div>
          </div>
          <div class="hero__right">
            <div class="hero__stats">
              <div class="glass-card hero__stat-card">
                ${icon('water_drop', 24)}
                <span class="text-label-sm" style="color:var(--color-on-surface-variant);margin-bottom:4px">Humidity</span>
                <span class="text-headline-md" id="heroHumidity">—%</span>
              </div>
              <div class="glass-card hero__stat-card">
                ${icon('sunny', 24)}
                <span class="text-label-sm" style="color:var(--color-on-surface-variant);margin-bottom:4px">UV Index</span>
                <span class="text-headline-md" id="heroUV">—</span>
              </div>
            </div>

            <div class="hero__panels">
            <!-- Air Quality -->
            <div class="glass-card air-quality">
              <div class="air-quality__header">
                <div class="air-quality__title-row">
                  ${icon('air', 24)}
                  <h4 class="text-headline-md">Air Quality</h4>
                </div>
                <span class="text-label-sm" style="color:var(--color-on-surface-variant)">Updated just now</span>
              </div>
              <div class="air-quality__status">
                <span class="text-body-lg">3 — Low Health Risk</span>
                <span class="air-quality__badge">Good</span>
              </div>
              <div class="progress-bar">
                <div class="progress-bar__fill" style="width:30%"></div>
              </div>
              <div class="air-quality__metrics">
                <div class="air-quality__metric">
                  <p class="air-quality__metric-label">PM2.5</p>
                  <p class="air-quality__metric-value">12.4</p>
                </div>
                <div class="air-quality__metric">
                  <p class="air-quality__metric-label">PM10</p>
                  <p class="air-quality__metric-value">18.9</p>
                </div>
                <div class="air-quality__metric">
                  <p class="air-quality__metric-label">O₃</p>
                  <p class="air-quality__metric-value">42.1</p>
                </div>
                <div class="air-quality__metric">
                  <p class="air-quality__metric-label">NO₂</p>
                  <p class="air-quality__metric-value">8.2</p>
                </div>
              </div>
            </div>

            <!-- Sunrise & Sunset -->
            <div class="glass-card sun-times">
              <div class="sun-times__header">
                ${icon('light_mode', 24)}
                <h4 class="text-headline-md">Sunrise & Sunset</h4>
              </div>
              <div class="sun-times__row">
                <div>
                  <p class="sun-times__label">Sunrise</p>
                  <p class="sun-times__time" id="sunriseTime">5:28 AM</p>
                </div>
              </div>
              <div class="sun-times__divider"></div>
              <div class="sun-times__row">
                <div>
                  <p class="sun-times__label">Sunset</p>
                  <p class="sun-times__time" id="sunsetTime">7:25 PM</p>
                </div>
              </div>
              <div class="sun-times__next">
                Next light in <span id="nextLight">10h 03m</span>
              </div>
            </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Weather Grid -->
      <section class="weather-grid" id="weatherGrid"></section>
      <nav class="pager" id="gridPager"></nav>
    </main>

    <!-- Forecast Modal -->
    <div class="modal-overlay" id="forecastModal">
      <div class="modal glass-card" role="dialog" aria-modal="true" aria-label="3-day forecast">
        <div class="modal__header">
          <h2 class="text-headline-md" id="modalCity">—</h2>
          <button class="modal__close" id="modalClose" aria-label="Close">${icon('more_vert', 24)}</button>
        </div>
        <div class="modal__body" id="modalBody"></div>
      </div>
    </div>

    <!-- Connection / Server Error Dialog -->
    <div class="modal-overlay" id="connectionDialog">
      <div class="modal glass-card dialog" role="alertdialog" aria-modal="true" aria-labelledby="dialogTitle">
        <div class="dialog__icon">${icon('error', 40)}</div>
        <h2 class="text-headline-md" id="dialogTitle">Can't reach the weather service</h2>
        <p class="dialog__text">
          We couldn't load the weather data. Check your internet connection and try again,
          or refresh the page.
        </p>
        <button class="dialog__btn" id="dialogRefresh">Refresh</button>
      </div>
    </div>
  `;
}

/**
 * Formats an ISO date string to a readable day name
 */
function formatDayName(dateStr: string, index: number): string {
  if (index === 0) return 'Today';
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const d = new Date(dateStr + 'T12:00:00');
  return days[d.getDay()];
}

/**
 * Formats date to short label like "Jul 5"
 */
function formatDateShort(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

/**
 * Opens the forecast modal for a given city's data
 */
function openForecastModal(data: WeatherData): void {
  const modal = document.getElementById('forecastModal');
  const modalCity = document.getElementById('modalCity');
  const modalBody = document.getElementById('modalBody');
  if (!modal || !modalCity || !modalBody) return;

  modalCity.textContent = `${data.city} — 3-Day Forecast`;

  modalBody.innerHTML = data.forecast.map((day, i) => `
    <div class="modal__day">
      <div class="modal__day-header">
        <div>
          <span class="modal__day-name">${formatDayName(day.date, i)}</span>
          <span class="modal__day-date">${formatDateShort(day.date)}</span>
        </div>
        <div class="modal__day-icon-temp">
          ${weatherImg(day.condition_icon, day.condition, 40)}
          <div style="text-align:right">
            <span class="modal__day-high">${Math.round(day.maxtemp_c)}°</span>
            <span class="modal__day-low">/${Math.round(day.mintemp_c)}°</span>
          </div>
        </div>
      </div>
      <p class="modal__day-condition">${day.condition}</p>
      <div class="modal__day-details">
        <div class="modal__day-stat">
          <span class="material-symbols-outlined" style="font-size:18px;color:var(--color-primary)">water_drop</span>
          <span>${day.humidity}%</span>
        </div>
        <div class="modal__day-stat">
          <span class="material-symbols-outlined" style="font-size:18px;color:var(--color-primary)">air</span>
          <span>${Math.round(day.maxwind_kph)} km/h</span>
        </div>
        <div class="modal__day-stat">
          <span class="material-symbols-outlined" style="font-size:18px;color:var(--color-primary)">${day.daily_chance_of_rain > 30 ? 'umbrella' : 'water_drop'}</span>
          <span>${day.daily_chance_of_rain}%</span>
        </div>
      </div>
      <div class="modal__day-astro">
        <span>☀️ ${day.astro.sunrise}</span>
        <span>🌅 ${day.astro.sunset}</span>
      </div>
      <!-- Hourly breakdown for this day -->
      <details class="modal__day-hours">
        <summary class="modal__day-hours-toggle">Hourly breakdown</summary>
        <div class="modal__day-hours-grid">
          ${day.hourly.filter((_, j) => j % 3 === 0).map(h => `
            <div class="modal__hour">
              <span class="modal__hour-time">${formatHourLabel(h.hour, 99)}</span>
              ${weatherImg(h.condition_icon, h.condition, 24)}
              <span class="modal__hour-temp">${Math.round(h.temp_c)}°</span>
            </div>
          `).join('')}
        </div>
      </details>
    </div>
  `).join('');

  modal.classList.add('modal--open');
  document.body.style.overflow = 'hidden';
}

/**
 * Pure HTML/CSS skeleton shown inside the modal while a search is loading
 */
function renderModalSkeleton(): string {
  const day = `
    <div class="modal__day">
      <div class="modal__day-header">
        <div>
          <div class="skeleton" style="width:80px;height:20px;margin-bottom:6px"></div>
          <div class="skeleton" style="width:48px;height:14px"></div>
        </div>
        <div class="skeleton" style="width:56px;height:40px;border-radius:12px"></div>
      </div>
      <div class="skeleton" style="width:140px;height:16px;margin:12px 0"></div>
      <div style="display:flex;gap:16px">
        <div class="skeleton" style="width:56px;height:16px"></div>
        <div class="skeleton" style="width:56px;height:16px"></div>
        <div class="skeleton" style="width:56px;height:16px"></div>
      </div>
    </div>`;
  return day.repeat(3);
}

/**
 * Searches a city, shows a loading skeleton, then opens the modal with its
 * forecast — or an error message if the city can't be resolved.
 */
async function handleCitySearch(query: string): Promise<void> {
  const city = query.trim();
  if (!city) return;

  const modal = document.getElementById('forecastModal');
  const modalCity = document.getElementById('modalCity');
  const modalBody = document.getElementById('modalBody');
  if (!modal || !modalCity || !modalBody) return;

  // Open modal in loading state
  modalCity.textContent = `Searching “${city}”…`;
  modalBody.innerHTML = renderModalSkeleton();
  modal.classList.add('modal--open');
  document.body.style.overflow = 'hidden';

  const result = await fetchWeather(city);

  if ('message' in result) {
    modalCity.textContent = city;
    modalBody.innerHTML = `
      <div class="weather-card__error" style="padding:32px 0">
        ${icon('error', 48)}
        <p class="weather-card__error-msg">${result.message}</p>
      </div>`;
    return;
  }

  openForecastModal(result);
}

/**
 * Closes the forecast modal
 */
function closeForecastModal(): void {
  const modal = document.getElementById('forecastModal');
  if (!modal) return;
  modal.classList.remove('modal--open');
  document.body.style.overflow = '';
}

/** Pure HTML/CSS loading skeleton content for a card */
function skeletonCardHTML(): string {
  return `
    <div style="position:absolute;inset:0;padding:20px;display:flex;flex-direction:column;gap:16px">
      <div style="display:flex;justify-content:space-between">
        <div>
          <div class="skeleton" style="width:120px;height:24px;margin-bottom:4px"></div>
          <div class="skeleton" style="width:80px;height:14px"></div>
        </div>
        <div class="skeleton" style="width:48px;height:48px;border-radius:50%"></div>
      </div>
      <div class="skeleton" style="width:100px;height:48px;margin:16px 0"></div>
      <div class="skeleton" style="width:80px;height:16px"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:auto">
        <div class="skeleton" style="width:60px;height:36px"></div>
        <div class="skeleton" style="width:60px;height:36px"></div>
      </div>
    </div>`;
}

/** Creates an empty card shell */
function makeCard(): HTMLElement {
  const card = document.createElement('div');
  card.className = 'glass-card weather-card glow-hover';
  card.style.minHeight = '220px';
  card.style.position = 'relative';
  return card;
}

/** Toggles a card into its loading state */
function setCardLoading(card: HTMLElement): void {
  card.className = 'glass-card weather-card card--loading glow-hover';
  card.onclick = null;
  card.innerHTML = skeletonCardHTML();
}

/**
 * Renders a single card for `city`. `editable` marks the first shown card as
 * the editable default slot. Reads from weatherCache; skeleton if not loaded.
 */
function renderCardInto(city: string, container: HTMLElement, editable: boolean): void {
  const result = weatherCache.get(city);

  // Not loaded yet → skeleton
  if (result === undefined) {
    setCardLoading(container);
    return;
  }

  container.className = 'glass-card weather-card glow-hover';
  container.onclick = null;

  const editBtn = editable
    ? `<button class="weather-card__ctrl weather-card__edit" title="Edit city" aria-label="Edit city">${icon('edit', 18)}</button>`
    : '';

  // API error
  if ('message' in result) {
    container.classList.add('card--error');
    container.innerHTML = `
      <div class="weather-card__controls">${editBtn}</div>
      <div class="weather-card__error">
        ${icon('error', 48)}
        <h3 class="weather-card__error-title">${city}</h3>
        <p class="weather-card__error-msg">${result.message}</p>
        <button class="weather-card__retry" type="button">Retry</button>
      </div>`;
    wireCardControls(container, city, editable);
    const retryBtn = container.querySelector<HTMLButtonElement>('.weather-card__retry');
    retryBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      retryCity(city, container);
    });
    return;
  }

  const data = result;
  const isBooked = bookmarked !== null && sameCity(bookmarked, city);
  if (isBooked) container.classList.add('card--bookmarked');

  container.style.cursor = 'pointer';
  container.innerHTML = `
    <div class="weather-card__controls">
      ${editBtn}
      <button class="weather-card__ctrl weather-card__bookmark ${isBooked ? 'is-active' : ''}"
        title="${isBooked ? 'Remove bookmark' : 'Bookmark'}"
        aria-pressed="${isBooked}" aria-label="Bookmark">${icon(isBooked ? 'bookmark' : 'bookmark_border', 18)}</button>
    </div>
    <div class="weather-card__header">
      <div>
        <h3 class="weather-card__city">${data.city}</h3>
        <p class="weather-card__country">${data.country}</p>
      </div>
      ${weatherImg(data.condition_icon, data.condition, 48)}
    </div>
    <div class="weather-card__temp">
      <span class="weather-card__temp-value">${Math.round(data.temp_c)}°</span>
      <p class="weather-card__condition">${data.condition}</p>
    </div>
    <div class="weather-card__details">
      <div>
        <span class="weather-card__detail-label">Wind</span>
        <span class="weather-card__detail-value">${data.wind_kph} km/h</span>
      </div>
      <div>
        <span class="weather-card__detail-label">Pressure</span>
        <span class="weather-card__detail-value">${data.pressure_mb} mb</span>
      </div>
    </div>
    <span class="weather-card__tap-hint">Tap for 3-day forecast →</span>
  `;
  container.onclick = () => openForecastModal(data);
  wireCardControls(container, city, editable);
}

/** Re-fetches a single failed city and re-renders just that card */
async function retryCity(city: string, container: HTMLElement): Promise<void> {
  setCardLoading(container);
  const res = await fetchWeather(city);

  if (!('message' in res)) {
    // Reconcile the query key to the API's display name (avoid duplicates)
    const idx = cities.findIndex((c) => sameCity(c, city));
    const newKey = res.city;
    if (
      idx >= 0 &&
      !sameCity(city, newKey) &&
      !cities.some((c, i) => i !== idx && sameCity(c, newKey))
    ) {
      weatherCache.delete(city);
      cities[idx] = newKey;
      weatherCache.set(newKey, res);
      if (bookmarked && sameCity(bookmarked, city)) {
        bookmarked = newKey;
        localStorage.setItem(BOOKMARK_KEY, newKey);
      }
    } else {
      weatherCache.set(city, res);
    }
  } else {
    weatherCache.set(city, res); // still failing → refreshed error message
  }

  renderGrid();
}

/** Wires the bookmark + edit buttons (which must not trigger the card's modal click) */
function wireCardControls(container: HTMLElement, city: string, editable: boolean): void {
  const bookmarkBtn = container.querySelector<HTMLButtonElement>('.weather-card__bookmark');
  if (bookmarkBtn) {
    bookmarkBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleBookmark(city);
    });
  }
  if (editable) {
    const editBtn = container.querySelector<HTMLButtonElement>('.weather-card__edit');
    if (editBtn) {
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        startEdit(container, city);
      });
    }
  }
}

/** Shows the connectivity/server error dialog (refresh or check connection) */
function showConnectionDialog(): void {
  const dialog = document.getElementById('connectionDialog');
  if (dialog) dialog.classList.add('modal--open');
}

/**
 * The city shown in the hero: a valid bookmark if set, else the first city
 * (falling back to the first one that actually loaded).
 */
function heroCityName(): string {
  if (bookmarked) {
    const d = weatherCache.get(bookmarked);
    if (d && !('message' in d)) return bookmarked;
  }
  const firstValid = cities.find((c) => {
    const d = weatherCache.get(c);
    return d && !('message' in d);
  });
  return firstValid ?? cities[0];
}

/**
 * Re-renders the grid. The hero city (bookmark or first city) is lifted out of
 * the small cards; the remaining cities are paginated CARDS_PER_PAGE at a time,
 * and the first card on the first page is the editable slot.
 */
function renderGrid(): void {
  const grid = document.getElementById('weatherGrid');
  if (!grid) return;
  grid.innerHTML = '';

  const hero = heroCityName();
  const shown = cities.filter((c) => !sameCity(c, hero));
  const pageCount = Math.max(1, Math.ceil(shown.length / CARDS_PER_PAGE));
  gridPage = Math.min(Math.max(gridPage, 0), pageCount - 1);

  const start = gridPage * CARDS_PER_PAGE;
  const pageItems = shown.slice(start, start + CARDS_PER_PAGE);
  pageItems.forEach((city, i) => {
    const card = makeCard();
    grid.appendChild(card);
    renderCardInto(city, card, gridPage === 0 && i === 0);
  });

  renderPager(pageCount);
}

/** Renders prev/next pagination below the grid (hidden when it fits one page) */
function renderPager(pageCount: number): void {
  const pager = document.getElementById('gridPager');
  if (!pager) return;
  if (pageCount <= 1) {
    pager.innerHTML = '';
    return;
  }
  pager.innerHTML = `
    <button class="pager__btn" id="pagerPrev" ${gridPage === 0 ? 'disabled' : ''} aria-label="Previous page">‹</button>
    <span class="pager__info">${gridPage + 1} / ${pageCount}</span>
    <button class="pager__btn" id="pagerNext" ${gridPage === pageCount - 1 ? 'disabled' : ''} aria-label="Next page">›</button>`;
  document.getElementById('pagerPrev')?.addEventListener('click', () => {
    if (gridPage > 0) { gridPage--; renderGrid(); }
  });
  document.getElementById('pagerNext')?.addEventListener('click', () => {
    if (gridPage < pageCount - 1) { gridPage++; renderGrid(); }
  });
}

/** Updates hero + global panels from a city's cached data (if available) */
function syncGlobalPanels(city: string): void {
  const data = weatherCache.get(city);
  if (data && !('message' in data)) {
    updateHero(data);
    updateAirQuality(data.air_quality);
    updateAstro(data.astro);
  }
}

/**
 * Bookmarks a city (only one allowed). Re-bookmarking clears it.
 * Setting a new bookmark swaps its card position with the previous bookmark
 * and drives the hero / global panels. Persisted to localStorage.
 */
function toggleBookmark(city: string): void {
  if (bookmarked !== null && sameCity(bookmarked, city)) {
    // Unbookmark → hero falls back to the first city
    bookmarked = null;
    localStorage.removeItem(BOOKMARK_KEY);
    syncGlobalPanels(heroCityName());
    renderGrid();
    return;
  }

  const prev = bookmarked;
  bookmarked = city;
  localStorage.setItem(BOOKMARK_KEY, city);

  if (prev) {
    const iNew = cities.findIndex((c) => sameCity(c, city));
    const iPrev = cities.findIndex((c) => sameCity(c, prev));
    if (iNew >= 0 && iPrev >= 0) {
      [cities[iNew], cities[iPrev]] = [cities[iPrev], cities[iNew]];
    }
  }

  syncGlobalPanels(city);
  renderGrid();
}

/**
 * Inline-edits the given card's city (the first shown card). Blocks duplicates.
 */
function startEdit(container: HTMLElement, city: string): void {
  container.onclick = null;
  container.style.cursor = 'default';
  container.className = 'glass-card weather-card';
  container.innerHTML = `
    <div class="weather-card__edit-form">
      <label class="weather-card__detail-label" for="cardEditInput">Edit city</label>
      <input class="weather-card__edit-input" id="cardEditInput" type="text" placeholder="City name…" autocomplete="off">
      <p class="weather-card__edit-error" hidden></p>
      <span class="weather-card__tap-hint">Enter to save · Esc to cancel</span>
    </div>`;

  const slot = cities.findIndex((c) => sameCity(c, city));
  const input = container.querySelector<HTMLInputElement>('.weather-card__edit-input')!;
  const errEl = container.querySelector<HTMLElement>('.weather-card__edit-error')!;
  input.value = city;
  input.focus();
  input.select();

  let committing = false;

  const commit = async (): Promise<void> => {
    const name = input.value.trim();
    if (!name) { renderGrid(); return; }
    if (cities.some((c, i) => i !== slot && sameCity(c, name))) {
      errEl.hidden = false;
      errEl.textContent = 'Already on the dashboard';
      return;
    }
    committing = true;
    setCardLoading(container);

    const res = await fetchWeather(name);
    const old = cities[slot];

    if ('message' in res) {
      // Reject invalid city; keep the old slot
      renderCardInto(old, container, true);
      const e = container.querySelector<HTMLElement>('.weather-card__error-msg');
      if (e) e.textContent = res.message;
      return;
    }

    const newKey = res.city;
    if (cities.some((c, i) => i !== slot && sameCity(c, newKey))) {
      renderGrid(); // duplicate after normalization → revert
      return;
    }

    if (bookmarked && sameCity(bookmarked, old)) {
      bookmarked = newKey;
      localStorage.setItem(BOOKMARK_KEY, newKey);
    }
    weatherCache.delete(old);
    cities[slot] = newKey;
    weatherCache.set(newKey, res);
    if (bookmarked && sameCity(bookmarked, newKey)) syncGlobalPanels(newKey);
    renderGrid();
  };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { e.preventDefault(); renderGrid(); }
  });
  input.addEventListener('blur', () => {
    setTimeout(() => {
      if (!committing && document.body.contains(input)) renderGrid();
    }, 150);
  });
}

/**
 * Returns the next N hourly forecasts starting from the current hour
 */
function getNextHours(hourly: HourlyForecast[], count: number): HourlyForecast[] {
  const now = new Date();
  const currentHour = now.getHours();
  const startIndex = hourly.findIndex(h => h.hour >= currentHour);
  if (startIndex === -1) return hourly.slice(0, count);
  const next = hourly.slice(startIndex, startIndex + count);
  // Pad if not enough hours left today
  if (next.length < count) {
    next.push(...hourly.slice(0, count - next.length));
  }
  return next;
}

/**
 * Formats 24h hour to display label
 */
function formatHourLabel(hour: number, index: number): string {
  if (index === 0) return 'Now';
  const h = hour % 24;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const display = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${display} ${ampm}`;
}

/**
 * Updates the hero section with selected city's data
 */
function updateHero(data: WeatherData): void {
  const heroCity = document.getElementById('heroCity');
  const heroTemp = document.getElementById('heroTemp');
  const heroCondition = document.getElementById('heroCondition');
  const heroHumidity = document.getElementById('heroHumidity');
  const heroUV = document.getElementById('heroUV');
  const hourlyScroll = document.getElementById('hourlyScroll');

  const heroIcon = document.getElementById('heroIcon') as HTMLImageElement | null;
  if (heroIcon) {
    heroIcon.src = data.condition_icon;
    heroIcon.alt = data.condition;
  }

  if (heroCity) heroCity.textContent = data.city;
  if (heroTemp) heroTemp.textContent = `${Math.round(data.temp_c)}°C`;
  if (heroCondition) heroCondition.textContent = data.condition;
  if (heroHumidity) heroHumidity.textContent = `${data.humidity}%`;
  if (heroUV) heroUV.textContent = String(data.uv);

  if (hourlyScroll && data.hourly.length) {
    const next = getNextHours(data.hourly, 6);
    hourlyScroll.innerHTML = next.map((h, i) => `
      <div class="hero__hourly-item">
        <span class="text-label-sm" style="color:var(--color-on-surface-variant)">${formatHourLabel(h.hour, i)}</span>
        ${weatherImg(h.condition_icon, h.condition, 32)}
        <span class="hero__hourly-temp">${Math.round(h.temp_c)}°</span>
      </div>
    `).join('');
  }
}

/**
 * Updates the Air Quality section with real data
 */
function updateAirQuality(aq: AirQuality): void {
  const badge = document.querySelector('.air-quality__badge');
  const statusText = document.querySelector('.air-quality__status .text-body-lg');
  const progressFill = document.querySelector('.progress-bar__fill') as HTMLElement;
  const metrics = document.querySelectorAll('.air-quality__metric-value');

  const info = getAQILabel(aq.index);

  if (badge) badge.textContent = info.label;
  if (badge) (badge as HTMLElement).style.color = info.color;
  if (badge) (badge as HTMLElement).style.background = `${info.color}20`;
  if (statusText) statusText.textContent = `${aq.index} — ${info.band}`;
  if (progressFill) progressFill.style.width = `${Math.min(aq.index * 10, 100)}%`;

  const vals = [aq.pm2_5, aq.pm10, aq.o3, aq.no2];
  metrics.forEach((el, i) => {
    if (i < vals.length) el.textContent = String(vals[i]);
  });
}

/**
 * Updates the Sunrise/Sunset section with real data
 */
function updateAstro(astro: Astro): void {
  const sunriseEl = document.getElementById('sunriseTime');
  const sunsetEl = document.getElementById('sunsetTime');
  const nextEl = document.getElementById('nextLight');

  if (sunriseEl) sunriseEl.textContent = astro.sunrise;
  if (sunsetEl) sunsetEl.textContent = astro.sunset;

  // Compute time until next sunrise or sunset
  if (nextEl) {
    const now = new Date();
    const [sh, sm] = astro.sunset.match(/\d+/g)!.map(Number);
    const sunsetIsPM = astro.sunset.includes('PM');
    const sunsetHour24 = sunsetIsPM && sh !== 12 ? sh + 12 : !sunsetIsPM && sh === 12 ? 0 : sh;
    const sunsetToday = new Date(now);
    sunsetToday.setHours(sunsetHour24, sm, 0);

    if (now < sunsetToday) {
      const diff = sunsetToday.getTime() - now.getTime();
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      nextEl.textContent = `${h}h ${m.toString().padStart(2, '0')}m until sunset`;
    } else {
      nextEl.textContent = '—';
    }
  }
}

/**
 * Main initialization
 */
async function init(): Promise<void> {
  renderSkeleton();

  const grid = document.getElementById('weatherGrid');
  if (!grid) return;

  // Render skeleton cards immediately (pure HTML/CSS)
  renderGrid();

  // Fire all requests simultaneously
  const results = await fetchMultipleCities(cities);

  // Cache results + reconcile display names (deduped)
  const seen = new Set<string>();
  const reconciled: string[] = [];
  let connectivityFailures = 0;
  let okCount = 0;
  results.forEach((result, index) => {
    const query = cities[index];
    let value: WeatherData | ApiError;
    if (result.status === 'fulfilled') {
      value = result.value;
    } else {
      value = { city: query, message: 'Network error — check your connection', kind: 'connection' };
    }
    if ('message' in value) {
      if (isConnectivityError(value.kind)) connectivityFailures++;
    } else {
      okCount++;
    }
    const key = 'message' in value ? query : value.city;
    if (seen.has(key.toLowerCase())) return; // drop duplicate normalized name
    seen.add(key.toLowerCase());
    weatherCache.set(key, value);
    reconciled.push(key);
  });
  cities = normalizeCities(reconciled);

  // Connectivity / server trouble → global dialog telling the user what to do
  if (connectivityFailures > 0 && okCount === 0) {
    showConnectionDialog();
  }

  // Drop a stale bookmark that isn't in the current set / didn't load
  if (bookmarked) {
    const data = weatherCache.get(bookmarked);
    if (!(data && !('message' in data))) {
      bookmarked = null;
      localStorage.removeItem(BOOKMARK_KEY);
    }
  }

  // Hero = bookmark or first city
  syncGlobalPanels(heroCityName());

  renderGrid();

  // Modal close handlers
  const modal = document.getElementById('forecastModal');
  const closeBtn = document.getElementById('modalClose');
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeForecastModal();
    });
  }
  if (closeBtn) closeBtn.addEventListener('click', closeForecastModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeForecastModal();
  });

  // Connection dialog refresh button
  document.getElementById('dialogRefresh')?.addEventListener('click', () => location.reload());

  // City search — Enter fetches the city and opens the modal
  const searchInput = document.getElementById('citySearch') as HTMLInputElement | null;
  if (searchInput) {
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        handleCitySearch(searchInput.value);
        searchInput.value = '';
        searchInput.blur();
      }
    });
  }

  // Dismiss loading overlay
  setTimeout(() => {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.classList.add('hidden');
  }, 800);
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
