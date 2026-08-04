# Ákos / Movement Log

A privacy-conscious Strava performance dashboard generated from a personal data export. It presents 929 activities from March 2022 through August 2026, with year and sport filters, record days, training-load trends, weather analysis, traffic context, and downloadable social cards.

The published dataset contains activity summaries only. It excludes GPS traces, coordinates, email addresses, and uploaded media.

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

## Social cards

Ten ready-to-post 1080×1350 PNG cards are generated in `public/cards` and copied to `dist/client/cards` during the build. The set includes a complete half-marathon ledger, five-consecutive-Saturdays timeline, fastest half-marathon pace, annual volume, discipline mix, heat analysis, record days, and the 2026 running shift.

Run `npm run cards` to regenerate them from `app/activity-data.json`. Suggested Reddit titles and captions are in `public/cards/README.txt`.

## GitHub Pages

Push the `main` branch to `ak91hu/ak91hu.github.io`. The included GitHub Actions workflow builds, verifies, and publishes `dist/client` to the root GitHub Pages site.

## Rebuild the analysis

Python 3 is required. Pass the path to a Strava export ZIP:

```bash
python scripts/analyze_archive.py "C:\path\to\export.zip"
```

This regenerates `app/activity-data.json`. Strava's activity-level weather fields are used where present; background air-quality and traffic figures are clearly labeled as context rather than route-matched exposure measurements.
