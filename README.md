# Ákos / Movement Log

A live dashboard of every Strava activity since 2022, published at <https://ak91hu.github.io/>. The menu also links to **Lap by Lap**, the PDF photo book, shown in a pdf.js viewer at `/lap-by-lap/`.

## How it stays current

`.github/workflows/pages.yml` runs every 2 hours, on every push to `main`, and on demand:

1. `scripts/fetch_strava.mjs` refreshes the token and fetches every activity (about 6 API calls).
2. It downloads photos for the next activities in the queue, newest first. It makes at most 40 photo calls per run (`PHOTO_REQUESTS_PER_RUN`) and stops early once Strava's 15-minute or daily read usage passes 80%, so the other dashboards that share the API app keep their headroom. Photos are resized to 1600 px and 480 px WebP with EXIF/GPS removed, then committed to `public/photos/`, with `data/photos.json` as the manifest. A complete backlog takes a few runs.
3. It writes `public/data.json`, which is not committed, and the static `public/` folder is deployed to Pages.

If the activity fetch fails, the deploy stops and the previous version stays online. The page shows when the data was last refreshed. It hides data older than 12 hours behind a warning and only shows it on request.

### Privacy

Private and "only me" activities are skipped, and their photos are deleted if an activity is made private later. Route shapes are normalised drawings with the first and last 300 m removed, so the site holds no coordinates.

### Secrets

Add these repository secrets: `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` and `STRAVA_REFRESH_TOKEN` (scope `activity:read`).

## Run locally

Requires Node.js 22.13 or newer.

```bash
npm install
STRAVA_CLIENT_ID=… STRAVA_CLIENT_SECRET=… STRAVA_REFRESH_TOKEN=… npm run fetch
python -m http.server -d public 8000
npm test
```
