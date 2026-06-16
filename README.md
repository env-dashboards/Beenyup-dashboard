# Beenyup Data Dashboard

## Introduction

This repository contains a client-side web dashboard for the Beenyup monitoring/model project. The dashboard is built with plain HTML, CSS and JavaScript and uses Leaflet for map display and Chart.js for time series charts. It loads CSV datasets from the `data/` folder and renders interactive maps, station markers and charts.

Purpose: recycle and deploy on GitHub Pages as a static (but data-driven) dashboard.

## File structure

- `index.html` — main HTML page and light password gate.
- `leaflet_map.js` — primary application script: map setup, data loading and UI logic.
- `style.css` — visual styles and layout.
- `data/` — data sources used by the dashboard.
  - `Satellite/CSV/` — satellite time series CSVs (e.g. extracted_s2_tsm_chl_timeseries_2023_BMT_16_points.csv).
  - `Measured/`, `Model/`, `scenarios/` — model outputs, measured station data and scenario files.
- `locs_shape/` — shapefiles / geojson used for overlays and station locations.
- `media/` — logos and images used in the UI.

## Data used

- Satellite time series (Sentinel-2 derived products) stored in `data/Satellite/CSV/`.
- Model station exports in `data/Model/` (CSV exports named like beenyup_export*.csv).
- Measured station tables in `data/Measured/` when present.

The app reads CSV files using PapaParse and expects station/time columns. See `leaflet_map.js` for parsing heuristics and column alias mappings.

## How the dashboard works (short)

- `index.html` provides the UI skeleton and loads `leaflet_map.js` after a simple client-side unlock gate.
- `leaflet_map.js` loads CSVs, creates station markers, populates selectors and draws charts with Chart.js.
- All third-party libs are included via CDNs in `index.html`.

## Deploy to GitHub Pages (step-by-step)

1. Create a GitHub repository and push the current project (if not already pushed).

	```bash
	git init
	git add .
	git commit -m "Initial commit"
	git remote add origin https://github.com/<your-username>/<repo-name>.git
	git branch -M main
	git push -u origin main
	```

2. Enable GitHub Pages for the repository:
	- Go to the repo on github.com → Settings → Pages (or Settings → Pages in new UI).
	- Under "Source" choose `main` branch and `/ (root)` folder, then Save.
	- Wait a minute; your site will be available at `https://<your-username>.github.io/<repo-name>/`.

3. Test locally using a static server (recommended before pushing):

	```bash
	# using Python 3
	python -m http.server 8000
	# or using Node + serve
	npx serve -s .
	```

	Then open http://localhost:8000 in a browser and verify the map and CSV loading.

4. If CSV data is large or you want dynamic updates:
	- Keep CSV files in the `data/` folder in the repo and fetch them with relative paths (already implemented).
	- To allow frequent updates without merging to `main`, consider pushing CSVs to a separate branch and using GitHub Actions to copy them to the Pages branch, or host data on an external storage (S3, Google Drive public link, or a small API) and update the fetch URL in `leaflet_map.js`.

## Quick checklist to verify before publishing

- [ ] `index.html` references `leaflet_map.js` and `style.css` (it does).
- [ ] Data files used by the app are within `data/` and reachable by relative path from `index.html`.
- [ ] Any large or sensitive files are removed (the client-side password is not secure).

## Next steps and recommendations

- Remove or replace the client-side password gate; it only provides obscurity, not security.
- If you want a truly dynamic dashboard (live updates), add a lightweight backend or use GitHub Actions to update generated CSVs.
- Consider storing frequently updated satellite CSV outputs in a dedicated data repo (and fetch from raw.githubusercontent.com) for easier updates.

---

If you want, I can:

- Commit this README into the repo (I will do that now).
- Walk through enabling GitHub Pages in your GitHub account and verify the published URL.
- Help move data to a separate repo or set up a GitHub Action to automate data updates.

