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

## To view GitHub Pages (step-by-step)

Enable GitHub Pages for the repository:
	- Go to the repo on github.com → Settings → Pages (or Settings → Pages in new UI).
	- Under "Source" choose `gh-pages` branch and `/ (root)` folder, then Save.
	- Wait a minute; your site will be available at `https://env-dashboards.github.io/Beenyup-dashboard/`.
	
## Password Protection (optional)

### To switch OFF password (current state)

The dashboard currently has the password gate **disabled**. This is set in the `<script>` section at the end of `index.html`. The gate HTML is still present but not used.

### To switch ON password protection

If you want to re-enable the password gate, add this `<script>` block back to `index.html` (before the closing `</body>` tag):

```html
<script>
    (function () {
        // NOTE: Client-side password is only a light gate (not secure).
        // Replace this hash if you want a different password.
        // Current password: beenyup2026
        const PASSWORD_HASH = "7b882b73ed327068daf59d40419d03657506925c9ebdad8a285e5c59320134ca";
        const SESSION_KEY = "beenyup_dash_unlocked";
        const body = document.body;
        const gate = document.getElementById("password-gate");
        const passwordInput = document.getElementById("password-input");
        const submitBtn = document.getElementById("password-submit");
        const errorEl = document.getElementById("password-error");
        let appLoaded = false;

        function loadAppScript() {
            if (appLoaded) {
                return;
            }
            appLoaded = true;
            const script = document.createElement("script");
            script.src = "leaflet_map.js";
            document.body.appendChild(script);
        }

        function unlock() {
            sessionStorage.setItem(SESSION_KEY, "1");
            body.classList.remove("locked");
            if (gate) {
                gate.style.display = "none";
            }
            loadAppScript();
        }

        async function sha256(text) {
            const encoder = new TextEncoder();
            const data = encoder.encode(text);
            const digest = await crypto.subtle.digest("SHA-256", data);
            return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
        }

        async function handleUnlock() {
            const attempt = passwordInput ? passwordInput.value : "";
            if (!attempt) {
                if (errorEl) {
                    errorEl.textContent = "Please enter a password.";
                }
                return;
            }
            const hash = await sha256(attempt);
            if (hash === PASSWORD_HASH) {
                if (errorEl) {
                    errorEl.textContent = "";
                }
                unlock();
            } else if (errorEl) {
                errorEl.textContent = "Incorrect password. Try again.";
            }
        }

        if (sessionStorage.getItem(SESSION_KEY) === "1") {
            unlock();
            return;
        }

        if (submitBtn) {
            submitBtn.addEventListener("click", handleUnlock);
        }
        if (passwordInput) {
            passwordInput.addEventListener("keydown", (event) => {
                if (event.key === "Enter") {
                    handleUnlock();
                }
            });
            passwordInput.focus();
        }
    })();
</script>
```

Also change `<body>` to `<body class="locked">` to hide the app until password is entered.

**Default password**: `beenyup2026`

**To change the password**:
1. Choose a new password string
2. Run this in your browser console: `crypto.subtle.digest("SHA-256", new TextEncoder().encode("your-new-password")).then(d => console.log(Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, "0")).join("")))`
3. Replace the `PASSWORD_HASH` value in the script above with the output

## Quick checklist before publishing

- [x] Password gate is disabled (open dashboard access)
- [x] `index.html` references `leaflet_map.js` and `style.css` (confirmed)
- [x] Data files used by the app are within `data/` and reachable by relative path
- [x] Deployed on GitHub Pages via `gh-pages` branch

## Next steps and recommendations

- Remove or replace the client-side password gate; it only provides obscurity, not security.
- If you want a truly dynamic dashboard (live updates), add a lightweight backend or use GitHub Actions to update generated CSVs.
- Consider storing frequently updated satellite CSV outputs in a dedicated data repo (and fetch from raw.githubusercontent.com) for easier updates.


