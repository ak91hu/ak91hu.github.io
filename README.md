# Ákos / Movement Log

A data-led Strava performance dashboard generated from a personal export. It presents 929 activities from March 2022 through August 2026, with year and sport filters, normalized route analysis, record days, training-load trends, environmental context, and downloadable performance cards.

The published route data preserves recorded track shapes on normalized canvases. It excludes latitude, longitude, email addresses, home coordinates, and uploaded media.

## Run locally

Requires Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Open the local URL shown by Vite. Build and verify with:

```bash
npm test
```

The static client is written to `dist/client`; the Sites worker is written to `dist/server/index.js`.

The production `dist/client/index.html` is self-contained, so it can also be opened directly by double-clicking it. Its static card images remain in the adjacent `cards` folder.

## Performance cards

Twenty 1080×1350 PNG cards are generated in `public/cards` and copied to `dist/client/cards` during the build. The set includes the full half-marathon series, seven real route traces, top-effort routes, record days, repeat-route rankings, weather analysis, and environmental context.

Run `npm run cards` to regenerate them from the activity, route, and environment JSON files. Factual captions are in `public/cards/README.txt`.

## GitHub Pages

Push the `main` branch to `ak91hu/ak91hu.github.io`. The included GitHub Actions workflow refreshes the selected Open-Meteo/CAMS matches, builds, verifies, and publishes `dist/client` to the root GitHub Pages site.

## Rebuild the analysis

Python 3 is required. Pass the path to a Strava export ZIP:

```bash
python scripts/analyze_archive.py "C:\path\to\export.zip"
```

This regenerates `app/activity-data.json`. Route extraction is a separate deterministic step:

```bash
python scripts/extract_routes.py "C:\path\to\export.zip"
```

`npm run enrich` matches selected activity windows to Open-Meteo weather and CAMS European air-quality model grids. The deployment workflow runs it automatically. Modelled environmental values and regional traffic benchmarks are labeled as context, not direct exposure measurements.
