# Weather

A weather forecast app built with Vite + TypeScript, powered by [WeatherAPI.com](https://www.weatherapi.com/).

## Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [pnpm](https://pnpm.io/) (repo uses `pnpm-lock.yaml`)
- A free API key from [WeatherAPI.com](https://www.weatherapi.com/)

## Setup

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Create your environment file from the example:

   ```bash
   cp .env.example .env
   ```

3. Edit `.env` and set your values:

   ```env
   VITE_APP_NAME=Weather
   VITE_API_KEY=your_api_key_here
   VITE_DEFAULT_CITIES=London,Tokyo,New York
   ```

   - `VITE_API_KEY` — your WeatherAPI.com key (required)
   - `VITE_DEFAULT_CITIES` — comma-separated cities loaded on start
   - `VITE_APP_NAME` — display name for the app

## Run

Start the dev server (http://localhost:5000):

```bash
pnpm dev
```

## Build

Type-check and build for production into `dist/`:

```bash
pnpm build
```

Preview the production build locally:

```bash
pnpm preview
```
