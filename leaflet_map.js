const map = L.map("map", {
    center: [-32.1, 115.75],
    zoom: 10,
    zoomControl: true,
    zoomSnap: 0.05,
});

const basemapOpenStreetMap = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
});

const basemapCartoLight = L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
    maxZoom: 20,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
});

const basemapEsriImagery = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 19,
    attribution: "Tiles &copy; Esri",
});

const basemapCartoDark = L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
    maxZoom: 20,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
});

basemapEsriImagery.addTo(map);

// Fixed map extent bounds with precise coordinates (shifted right and down)
const FIXED_MAP_BOUNDS = L.latLngBounds([
    [-32.003016001539296, 115.31335364245661],  // Southwest corner [lat, lng]
    [-31.308566876661203, 115.79883898534719]   // Northeast corner [lat, lng] - shifted right +0.002, down -0.002
]);

const MAP_VIEW_OFFSET = { rightPx: 150, downPx: 120 };

const statusEl = document.getElementById("status");
const summaryEl = document.getElementById("summary");
const contentEl = document.getElementById("content");
const aboutLastUpdatedEl = document.getElementById("about-last-updated");

function initNavTabs() {
    const tabs = Array.from(document.querySelectorAll(".topbar-nav > .nav-tab"));
    const sections = Array.from(document.querySelectorAll(".panel-section"));

    if (tabs.length === 0 || sections.length === 0) {
        return;
    }

    function setActive(tabId) {
        tabs.forEach((tab) => {
            tab.classList.toggle("is-active", tab.dataset.tab === tabId);
        });

        sections.forEach((section) => {
            const sectionTab = section.dataset.tab;
            const show = sectionTab === tabId;
            section.style.display = show ? "" : "none";
        });

        if (contentEl) {
            contentEl.classList.remove("scenarios-mode");
        }

        if (tabId === "scenarios") {
            hideCharts();
            renderScenariosCharts();
            return;
        }

        if (tabId === "about") {
            hideCharts();
            return;
        }

        const activeSection = getSectionByTabId(tabId);
        const activeView = activeSection?.querySelector(".view-tab.is-active")?.dataset.view || "map";
        if (activeView === "map") {
            hideCharts();
        } else if (currentStation) {
            showTimeseriesForStation(currentStation);
        }
    }

    tabs.forEach((tab) => {
        tab.addEventListener("click", () => setActive(tab.dataset.tab));
    });

    const defaultTab = tabs.find((tab) => tab.classList.contains("is-active"))?.dataset.tab || tabs[0].dataset.tab;
    setActive(defaultTab);
}

const palette = [
    "#0f766e",
    "#be123c",
    "#b45309",
    "#1d4ed8",
    "#6d28d9",
    "#047857",
    "#b91c1c",
    "#4338ca",
    "#9a3412",
    "#166534",
];

proj4.defs("EPSG:32750", "+proj=utm +zone=50 +south +datum=WGS84 +units=m +no_defs +type=crs");
proj4.defs("EPSG:32756", "+proj=utm +zone=56 +south +datum=WGS84 +units=m +no_defs +type=crs");

const GEOGRAPHIC_ALIASES = {
    lat: ["lat", "latitude"],
    lon: ["lon", "lng", "long", "longitude"],
};

const PROJECTED_ALIASES = {
    x: ["x", "easting", "eastings", "utm_e", "utm_x"],
    y: ["y", "northing", "northings", "utm_n", "utm_y"],
};

const overlays = {};
const allPoints = [];
let combinedBounds = null;

const sentinelLayerGroup = L.layerGroup();
const selectedMarkerLayer = L.layerGroup();
let sentinelImageUrl = null;

const satelliteSeriesByStation = new Map();
const modelSeriesByStation = new Map();
const hydroSeriesByStation = new Map();
let availableSatelliteDates = [];
let modelVariableOptions = [];
const hydroVariableMap = {
    tide: "H",
    temperature: "TEMP",
    salinity: "SAL",
};

const sentinelVariableSelect = document.getElementById("sentinel-variable");
const sentinelDateSelect = document.getElementById("sentinel-date");
const sentinelShowBtn = document.getElementById("sentinel-show");
const sentinelClearBtn = document.getElementById("sentinel-clear");
const sentinelStatus = document.getElementById("sentinel-status");

const timeseriesSatelliteSelect = document.getElementById("timeseries-satellite");
const timeseriesModelSelect = document.getElementById("timeseries-model");
const timeseriesHdModelSelect = document.getElementById("timeseries-hd-model");
const timeseriesMbVariableSelect = document.getElementById("timeseries-mb-variable");
const chartContainer = document.getElementById("chart-container");
const chartSatelliteCanvas = document.getElementById("chart-satellite");
const chartModelCanvas = document.getElementById("chart-model");
const chartBlockSatellite = document.getElementById("chart-block-satellite");
const chartBlockModel = document.getElementById("chart-block-model");
const chartStatsSatellite = document.getElementById("chart-stats-satellite");
const chartStatsModel = document.getElementById("chart-stats-model");
const chartTitle = document.getElementById("chart-title");
const topNavTabs = Array.from(document.querySelectorAll(".topbar-nav > .nav-tab"));
const chartCloseBtn = document.getElementById("chart-close");
const scenarioSelect = document.getElementById("scenario-select");
const scenarioLoadTypeSelect = document.getElementById("scenario-load-type");
const scenariosStatus = document.getElementById("scenarios-status");
const scenarioFlowCanvas = document.getElementById("scenario-chart-flow");
const scenarioLoadCanvas = document.getElementById("scenario-chart-load");
const scenarioConcentrationCanvas = document.getElementById("scenario-chart-concentration");
const scenarioStatsFlow = document.getElementById("scenario-stats-flow");
const scenarioStatsLoad = document.getElementById("scenario-stats-load");
const scenarioStatsConcentration = document.getElementById("scenario-stats-concentration");

let satelliteChartInstance = null;
let modelChartInstance = null;
let scenarioFlowChartInstance = null;
let scenarioLoadChartInstance = null;
let scenarioConcentrationChartInstance = null;
let currentStation = null;
let scenarioRows = [];

function highlightSelectedMarker(marker) {
    if (!marker) {
        return;
    }
    selectedMarkerLayer.clearLayers();
    const ll = marker.getLatLng();
    const halo = L.circleMarker(ll, {
        radius: 12,
        color: "#f59e0b",
        weight: 3,
        fillColor: "#fbbf24",
        fillOpacity: 0.25,
        interactive: false,
    });
    selectedMarkerLayer.addLayer(halo);
}

function getActiveNavTabId() {
    return topNavTabs.find((tab) => tab.classList.contains("is-active"))?.dataset.tab || null;
}

function getSectionByTabId(tabId) {
    return tabId ? document.querySelector(`.panel-section[data-tab="${tabId}"]`) : null;
}

function isMassBalancesTab(tabId) {
    return tabId === "mass-balances";
}

function setSectionView(section, view) {
    if (!section || !["map", "timeseries"].includes(view)) {
        return;
    }

    const tabs = Array.from(section.querySelectorAll(".view-tab"));
    const panels = Array.from(section.querySelectorAll(".view-panel"));
    if (!tabs.length || !panels.length) {
        return;
    }

    tabs.forEach((tab) => {
        tab.classList.toggle("is-active", tab.dataset.view === view);
    });
    panels.forEach((panel) => {
        panel.classList.toggle("is-active", panel.dataset.viewPanel === view);
    });
}

function hideCharts() {
    if (satelliteChartInstance) {
        satelliteChartInstance.destroy();
        satelliteChartInstance = null;
    }
    if (modelChartInstance) {
        modelChartInstance.destroy();
        modelChartInstance = null;
    }
    if (chartContainer) {
        chartContainer.style.display = "none";
    }
    if (chartBlockSatellite) {
        chartBlockSatellite.style.display = "";
    }
    if (chartBlockModel) {
        chartBlockModel.style.display = "";
    }
    if (chartStatsSatellite) {
        chartStatsSatellite.textContent = "";
    }
    if (chartStatsModel) {
        chartStatsModel.textContent = "";
    }
}

function setScenariosStatus(text) {
    if (scenariosStatus) {
        scenariosStatus.textContent = text || "";
    }
}

function initSectionViewTabs() {
    const sections = Array.from(document.querySelectorAll('.panel-section[data-tab]:not([data-tab="about"])'));
    sections.forEach((section) => {
        const tabs = Array.from(section.querySelectorAll(".view-tab"));
        if (!tabs.length) {
            return;
        }

        tabs.forEach((tab) => {
            tab.addEventListener("click", () => {
                setSectionView(section, tab.dataset.view);
                if (tab.dataset.view === "timeseries" && currentStation) {
                    showTimeseriesForStation(currentStation);
                } else if (tab.dataset.view === "map") {
                    hideCharts();
                }
            });
        });

        const defaultView = tabs.find((tab) => tab.classList.contains("is-active"))?.dataset.view || "map";
        setSectionView(section, defaultView);
    });
}

function normalizeHeader(name) {
    return String(name).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeStationName(name) {
    return String(name)
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "_")
        .replace(/[^a-z0-9_]/g, "");
}

function findHeaderKey(row, aliases) {
    const keys = Object.keys(row || {});
    const normalizedToOriginal = new Map();
    keys.forEach((key) => normalizedToOriginal.set(normalizeHeader(key), key));

    for (const alias of aliases) {
        const found = normalizedToOriginal.get(normalizeHeader(alias));
        if (found) {
            return found;
        }
    }

    return null;
}

function toNumber(value) {
    if (value === undefined || value === null || value === "") {
        return NaN;
    }
    const num = Number(value);
    return Number.isFinite(num) ? num : NaN;
}

function parseDateValue(value) {
    if (!value) {
        return null;
    }
    const trimmed = String(value).trim();
    if (!trimmed) {
        return null;
    }

    const dayFirst = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}))?/.exec(trimmed);
    if (dayFirst) {
        const [, day, month, year, time] = dayFirst;
        const iso = `${year}-${month}-${day}T${time || "00:00"}`;
        const parsed = new Date(iso);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateLabel(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function formatDateKey(date) {
    return formatDateLabel(date).replace(/-/g, "");
}

function getOverlayBounds() {
    if (combinedBounds && combinedBounds.isValid()) {
        return combinedBounds;
    }
    return map.getBounds();
}

async function loadSatelliteTimeseries() {
    try {
        const result = await parseCsv("data/Satellite/CSV/extracted_s2_tsm_chl_timeseries_2023_BMT_16_points.csv");
        const rows = result.data || [];
        const dateSet = new Set();

        rows.forEach((row) => {
            const station = String(row.station || row.Station || "").trim();
            if (!station) {
                return;
            }
            const timeValue = parseDateValue(row.time || row.Time);
            if (!timeValue) {
                return;
            }
            dateSet.add(formatDateLabel(timeValue));

            const stationKey = normalizeStationName(station);
            const entry = satelliteSeriesByStation.get(stationKey) || { chl: [], tsm: [] };
            const tsmValue = toNumber(row.tsm ?? row.TSM);
            const chlValue = toNumber(row.chl ?? row.CHL);
            if (Number.isFinite(tsmValue)) {
                entry.tsm.push({ x: timeValue, y: tsmValue });
            }
            if (Number.isFinite(chlValue)) {
                entry.chl.push({ x: timeValue, y: chlValue });
            }
            satelliteSeriesByStation.set(stationKey, entry);
        });

        satelliteSeriesByStation.forEach((entry) => {
            entry.chl.sort((a, b) => a.x - b.x);
            entry.tsm.sort((a, b) => a.x - b.x);
        });

        availableSatelliteDates = Array.from(dateSet).sort();
        populateSentinelDates();
        setSentinelStatus(`Loaded satellite time series: ${rows.length} rows.`);

        console.log("✓ Satellite CSV loaded. Stations:", Array.from(satelliteSeriesByStation.keys()));
        console.log("  Dates available:", availableSatelliteDates);
    } catch (error) {
        console.error("Failed to load satellite time series", error);
        setSentinelStatus("Satellite time series CSV not found.");
    }
}

async function loadModelTimeseries() {
    try {
        const result = await parseCsv("data/Model/beenyup_export.csv");
        const rows = result.data || [];
        const variableSet = new Set();

        rows.forEach((row) => {
            const station = String(row.Station || row.station || "").trim();
            const timeValue = parseDateValue(row.Time || row.time);
            if (!station || !timeValue) {
                return;
            }

            const values = {};
            Object.keys(row).forEach((key) => {
                if (["time", "station"].includes(normalizeHeader(key))) {
                    return;
                }
                const numericValue = toNumber(row[key]);
                if (Number.isFinite(numericValue)) {
                    values[key] = numericValue;
                    variableSet.add(key);
                }
            });

            const stationKey = normalizeStationName(station);
            const entry = modelSeriesByStation.get(stationKey) || [];
            entry.push({ time: timeValue, values });
            modelSeriesByStation.set(stationKey, entry);
        });

        modelSeriesByStation.forEach((entry) => {
            entry.sort((a, b) => a.time - b.time);
        });

        modelVariableOptions = Array.from(variableSet).sort();
        populateModelVariables();

        console.log("✓ Model CSV loaded. Stations:", Array.from(modelSeriesByStation.keys()));
        console.log("  Variables:", modelVariableOptions);
    } catch (error) {
        console.error("Failed to load model time series", error);
        if (timeseriesModelSelect) {
            timeseriesModelSelect.innerHTML = '<option value="">Model CSV not found</option>';
        }
    }
}

function populateSentinelDates() {
    if (!sentinelDateSelect) {
        return;
    }
    sentinelDateSelect.innerHTML = "";
    if (!availableSatelliteDates.length) {
        sentinelDateSelect.innerHTML = '<option value="">No dates available</option>';
        return;
    }
    availableSatelliteDates.forEach((date) => {
        const option = document.createElement("option");
        option.value = date;
        option.textContent = date;
        sentinelDateSelect.appendChild(option);
    });
}

function populateModelVariables() {
    if (!timeseriesModelSelect) {
        return;
    }
    timeseriesModelSelect.innerHTML = "";
    if (!modelVariableOptions.length) {
        timeseriesModelSelect.innerHTML = '<option value="">No model variables</option>';
        return;
    }
    modelVariableOptions.forEach((variable) => {
        const option = document.createElement("option");
        option.value = variable;
        option.textContent = variable;
        timeseriesModelSelect.appendChild(option);
    });
    const preferred = ["WQ_PHYTO_MIX_CONC_MICG_L", "WQ_DISS_OXYGEN_MG_L", modelVariableOptions[0]];
    const defaultVar = preferred.find((item) => item && modelVariableOptions.includes(item));
    if (defaultVar) {
        timeseriesModelSelect.value = defaultVar;
    }
}

function setSentinelStatus(text) {
    if (sentinelStatus) {
        sentinelStatus.textContent = text || "";
    }
}

async function showSentinelImage() {
    if (!sentinelVariableSelect || !sentinelDateSelect) {
        return;
    }
    const variable = sentinelVariableSelect.value;
    const dateLabel = sentinelDateSelect.value;
    if (!variable || !dateLabel) {
        setSentinelStatus("Select a variable and date.");
        return;
    }

    const dateKey = dateLabel.replace(/-/g, "");
    const imagePath = `data/Satellite/map/${variable}/${dateKey}.png`;

    try {
        const response = await fetch(imagePath);
        if (!response.ok) {
            throw new Error("Image not found.");
        }
        const blob = await response.blob();
        if (sentinelImageUrl) {
            URL.revokeObjectURL(sentinelImageUrl);
        }
        sentinelImageUrl = URL.createObjectURL(blob);

        sentinelLayerGroup.clearLayers();
        const overlay = L.imageOverlay(sentinelImageUrl, FIXED_MAP_BOUNDS, { opacity: 0.8 });
        sentinelLayerGroup.addLayer(overlay);
        sentinelLayerGroup.addTo(map);
        setSentinelStatus(`Showing ${variable} on ${dateLabel}.`);
    } catch (error) {
        setSentinelStatus(`Missing image for ${variable} on ${dateLabel}.`);
        console.error(error);
    }
}

function clearSentinelImage() {
    sentinelLayerGroup.clearLayers();
    if (sentinelImageUrl) {
        URL.revokeObjectURL(sentinelImageUrl);
        sentinelImageUrl = null;
    }
    setSentinelStatus("Sentinel overlay cleared.");
}

function buildSatelliteDataset(station) {
    const stationKey = normalizeStationName(station);
    const satelliteEntry = satelliteSeriesByStation.get(stationKey);
    const satelliteVar = timeseriesSatelliteSelect ? timeseriesSatelliteSelect.value : null;
    if (!satelliteEntry || !satelliteVar || !satelliteEntry[satelliteVar]?.length) {
        return null;
    }

    const unitByVariable = {
        chl: "mg/m3",
        tsm: "g/m3",
    };

    return {
        label: `Satellite ${satelliteVar.toUpperCase()} (${station})`,
        variableKey: satelliteVar,
        unit: unitByVariable[satelliteVar] || "value",
        data: satelliteEntry[satelliteVar].map((point) => ({
            x: point.x.getTime(),
            y: point.y,
        })),
        borderColor: "rgba(56, 189, 248, 1)",
        borderWidth: 2,
        fill: false,
        pointRadius: 0,
        tension: 0.35,
    };
}

function setAboutMetadata() {
    if (!aboutLastUpdatedEl) {
        return;
    }
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    aboutLastUpdatedEl.textContent = `${yyyy}-${mm}-${dd}`;
}

async function loadHydroTimeseries() {
    try {
        const result = await parseCsv("data/Model/beenyup_export_Hydro_mass_blances.csv");
        const rows = result.data || [];

        rows.forEach((row) => {
            const station = String(row.Station || row.station || "").trim();
            const timeValue = parseDateValue(row.Time || row.time);
            if (!station || !timeValue) {
                return;
            }

            const values = {};
            ["H", "TEMP", "SAL", "TRACE_1", "TRACE_2", "TRACE_3", "TRACE_4"].forEach((key) => {
                const value = toNumber(row[key]);
                if (Number.isFinite(value)) {
                    values[key] = value;
                }
            });

            const stationKey = normalizeStationName(station);
            const entry = hydroSeriesByStation.get(stationKey) || [];
            entry.push({ time: timeValue, values });
            hydroSeriesByStation.set(stationKey, entry);
        });

        hydroSeriesByStation.forEach((entry) => {
            entry.sort((a, b) => a.time - b.time);
        });
    } catch (error) {
        console.error("Failed to load hydrodynamic time series", error);
        if (timeseriesHdModelSelect) {
            timeseriesHdModelSelect.innerHTML = '<option value="">Hydro CSV not found</option>';
        }
    }
}

async function loadScenarioSeries() {
    try {
        const result = await parseCsv("data/scenarios/flow_scenarios.csv");
        const rows = result.data || [];
        scenarioRows = rows
            .map((row) => {
                const timeValue = parseDateValue(row.Date || row.date || row.Time || row.time);
                if (!timeValue) {
                    return null;
                }
                return { time: timeValue, row };
            })
            .filter(Boolean)
            .sort((a, b) => a.time - b.time);

        setScenariosStatus(`Loaded scenarios: ${scenarioRows.length} rows.`);
    } catch (error) {
        console.error("Failed to load scenarios CSV", error);
        scenarioRows = [];
        setScenariosStatus("Scenario CSV not found.");
    }
}

function buildModelDataset(station) {
    const stationKey = normalizeStationName(station);
    const modelEntry = modelSeriesByStation.get(stationKey);
    const modelVar = timeseriesModelSelect ? timeseriesModelSelect.value : null;
    if (!modelEntry || !modelVar) {
        return null;
    }

    const data = modelEntry
        .map((row) => {
            const value = row.values[modelVar];
            if (!Number.isFinite(value)) {
                return null;
            }
            return { x: row.time.getTime(), y: value };
        })
        .filter(Boolean);

    if (!data.length) {
        return null;
    }

    const unitMatch = /_(MG_L|MICG_L|PCT|PSU|DEGC)$/i.exec(modelVar);
    const unitBySuffix = {
        MG_L: "mg/L",
        MICG_L: "ug/L",
        PCT: "%",
        PSU: "PSU",
        DEGC: "deg C",
    };
    const modelUnit = unitMatch ? unitBySuffix[unitMatch[1].toUpperCase()] || "value" : "value";

    return {
        label: `Model ${modelVar} (${station})`,
        variableKey: modelVar,
        unit: modelUnit,
        data,
        borderColor: "rgba(248, 113, 113, 1)",
        borderWidth: 2,
        fill: false,
        pointRadius: 0,
        tension: 0.35,
    };
}

function buildHydroDataset(station) {
    const stationKey = normalizeStationName(station);
    const hydroEntry = hydroSeriesByStation.get(stationKey);
    const selectedKey = timeseriesHdModelSelect ? timeseriesHdModelSelect.value : "tide";
    const hydroVar = hydroVariableMap[selectedKey] || "H";
    if (!hydroEntry) {
        return null;
    }

    const data = hydroEntry
        .map((row) => {
            const value = row.values[hydroVar];
            if (!Number.isFinite(value)) {
                return null;
            }
            return { x: row.time.getTime(), y: value };
        })
        .filter(Boolean);

    if (!data.length) {
        return null;
    }

    const hydroUnits = {
        H: "m",
        TEMP: "deg C",
        SAL: "PSU",
    };

    return {
        label: `Hydro ${hydroVar} (${station})`,
        variableKey: hydroVar,
        unit: hydroUnits[hydroVar] || "value",
        data,
        borderColor: "rgba(248, 113, 113, 1)",
        borderWidth: 2,
        fill: false,
        pointRadius: 0,
        tension: 0.35,
    };
}

function buildMassBalanceDatasets(station) {
    const stationKey = normalizeStationName(station);
    const hydroEntry = hydroSeriesByStation.get(stationKey);
    if (!hydroEntry) {
        return [];
    }

    const selected = timeseriesMbVariableSelect ? timeseriesMbVariableSelect.value : "TRACE_1";
    const traceKeys = [selected];
    const traceColors = [
        "rgba(59, 130, 246, 1)",
        "rgba(16, 185, 129, 1)",
        "rgba(245, 158, 11, 1)",
        "rgba(239, 68, 68, 1)",
    ];

    return traceKeys
        .map((traceKey, index) => {
            const data = hydroEntry
                .map((row) => {
                    const value = row.values[traceKey];
                    if (!Number.isFinite(value)) {
                        return null;
                    }
                    return { x: row.time.getTime(), y: value };
                })
                .filter(Boolean);
            if (!data.length) {
                return null;
            }

            return {
                label: `${traceKey} (${station})`,
                variableKey: traceKey,
                unit: "mass fraction",
                data,
                borderColor: traceColors[index],
                borderWidth: 2,
                fill: false,
                pointRadius: 0,
                tension: 0.35,
            };
        })
        .filter(Boolean);
}

function computeBounds(datasets) {
    const xValues = [];
    const yValues = [];
    datasets.forEach((dataset) => {
        (dataset.data || []).forEach((point) => {
            if (Number.isFinite(point.x)) {
                xValues.push(point.x);
            }
            if (Number.isFinite(point.y)) {
                yValues.push(point.y);
            }
        });
    });

    if (!xValues.length || !yValues.length) {
        return null;
    }

    const minX = Math.min(...xValues);
    const maxX = Math.max(...xValues);
    const minY = Math.min(...yValues);
    const maxY = Math.max(...yValues);
    const ySpan = maxY - minY;
    const yPadding = ySpan > 0 ? ySpan * 0.08 : Math.abs(maxY || 1) * 0.08;

    return {
        minX,
        maxX,
        minY: minY - yPadding,
        maxY: maxY + yPadding,
    };
}

function computeSeriesStats(datasets) {
    const yValues = [];
    datasets.forEach((dataset) => {
        (dataset?.data || []).forEach((point) => {
            if (Number.isFinite(point.y)) {
                yValues.push(point.y);
            }
        });
    });
    if (!yValues.length) {
        return null;
    }

    const sum = yValues.reduce((acc, value) => acc + value, 0);
    const mean = sum / yValues.length;
    const max = Math.max(...yValues);
    return { mean, max };
}

function formatStats(stats, unit) {
    if (!stats) {
        return "";
    }
    const unitText = unit ? ` ${unit}` : "";
    return `Mean: ${stats.mean.toFixed(3)}${unitText} | Max: ${stats.max.toFixed(3)}${unitText}`;
}

function destroyScenarioCharts() {
    if (scenarioFlowChartInstance) {
        scenarioFlowChartInstance.destroy();
        scenarioFlowChartInstance = null;
    }
    if (scenarioLoadChartInstance) {
        scenarioLoadChartInstance.destroy();
        scenarioLoadChartInstance = null;
    }
    if (scenarioConcentrationChartInstance) {
        scenarioConcentrationChartInstance.destroy();
        scenarioConcentrationChartInstance = null;
    }
    if (scenarioStatsFlow) {
        scenarioStatsFlow.textContent = "";
    }
    if (scenarioStatsLoad) {
        scenarioStatsLoad.textContent = "";
    }
    if (scenarioStatsConcentration) {
        scenarioStatsConcentration.textContent = "";
    }
}

function getScenarioTimeWindow(scenarioValue) {
    if (scenarioValue === "5" || scenarioValue === "6") {
        return {
            minX: new Date("2026-01-01T00:00:00").getTime(),
            maxX: new Date("2035-12-31T23:59:59").getTime(),
            label: "2026 to 2035",
        };
    }
    if (scenarioValue === "7" || scenarioValue === "8") {
        return {
            minX: new Date("2035-01-01T00:00:00").getTime(),
            maxX: new Date("2037-12-31T23:59:59").getTime(),
            label: "2035 to 2037",
        };
    }
    return null;
}

function buildScenarioDatasets() {
    const scenarioValue = scenarioSelect ? String(scenarioSelect.value || "1") : "1";
    const isReferenceScenario = scenarioValue === "ref";
    const scenarioId = Number(scenarioValue);
    const loadPrefix = scenarioLoadTypeSelect ? scenarioLoadTypeSelect.value : "BOD_load";
    const loadLabelMap = {
        BOD_load: "BOD",
        COD_load: "COD",
        Ammonia_load: "Ammonia",
        TSS_load: "TSS",
        TN_load: "TN",
    };
    const loadLabel = loadLabelMap[loadPrefix] || loadPrefix;
    const flowKey = isReferenceScenario ? "Q_Ref" : `Q_Sce${scenarioId}`;
    const loadKey = isReferenceScenario ? null : `${loadPrefix}_Sce${scenarioId}`;
    const scenarioWindow = getScenarioTimeWindow(scenarioValue);

    const flowData = [];
    const flowRefData = [];
    const loadData = [];
    const concentrationData = [];

    scenarioRows.forEach((item) => {
        const x = item.time.getTime();
        if (scenarioWindow && (x < scenarioWindow.minX || x > scenarioWindow.maxX)) {
            return;
        }
        const q = toNumber(item.row[flowKey]);
        const qRef = toNumber(item.row.Q_Ref);
        const load = loadKey ? toNumber(item.row[loadKey]) : NaN;

        if (Number.isFinite(q)) {
            flowData.push({ x, y: q });
        }
        if (Number.isFinite(qRef)) {
            flowRefData.push({ x, y: qRef });
        }
        if (Number.isFinite(load)) {
            loadData.push({ x, y: load });
        }
        if (Number.isFinite(load) && Number.isFinite(q) && q !== 0) {
            concentrationData.push({ x, y: load / q });
        }
    });

    const flowDatasets = [];
    let flowMinX = null;
    let flowMaxX = null;
    if (flowData.length) {
        flowMinX = Math.min(...flowData.map((point) => point.x));
        flowMaxX = Math.max(...flowData.map((point) => point.x));
        flowDatasets.push({
            label: isReferenceScenario ? "Flow Reference (Q_ref)" : `Flow Sce${scenarioId}`,
            data: flowData,
            borderColor: "rgba(59, 130, 246, 1)",
            borderWidth: 2,
            fill: false,
            pointRadius: 0,
            tension: 0.3,
            unit: "flow",
        });
    }
    if (!isReferenceScenario && flowRefData.length) {
        const clippedRefData = flowMinX !== null && flowMaxX !== null
            ? flowRefData.filter((point) => point.x >= flowMinX && point.x <= flowMaxX)
            : flowRefData;
        if (clippedRefData.length) {
            flowDatasets.push({
                label: "Flow Ref",
                data: clippedRefData,
                borderColor: "rgba(107, 114, 128, 1)",
                borderDash: [5, 4],
                borderWidth: 1.5,
                fill: false,
                pointRadius: 0,
                tension: 0.3,
                unit: "flow",
            });
        }
    }

    const loadDataset = loadData.length
        ? {
            label: `${loadLabel} Load Sce${scenarioId}`,
            data: loadData,
            borderColor: "rgba(16, 185, 129, 1)",
            borderWidth: 2,
            fill: false,
            pointRadius: 0,
            tension: 0.3,
            unit: "load",
        }
        : null;

    const concentrationDataset = concentrationData.length
        ? {
            label: `${loadLabel} Concentration Sce${scenarioId}`,
            data: concentrationData,
            borderColor: "rgba(245, 158, 11, 1)",
            borderWidth: 2,
            fill: false,
            pointRadius: 0,
            tension: 0.3,
            unit: "load/flow",
        }
        : null;

    return {
        flowDatasets,
        loadDataset,
        concentrationDataset,
        loadLabel,
        scenarioValue,
        isReferenceScenario,
        scenarioWindow,
    };
}

function renderScenariosCharts() {
    if (!scenarioFlowCanvas || !scenarioLoadCanvas || !scenarioConcentrationCanvas) {
        return;
    }
    destroyScenarioCharts();

    const {
        flowDatasets,
        loadDataset,
        concentrationDataset,
        scenarioValue,
        isReferenceScenario,
        scenarioWindow,
    } = buildScenarioDatasets();
    if (!flowDatasets.length && !loadDataset && !concentrationDataset) {
        setScenariosStatus("No scenario data available for selected options.");
        return;
    }

    if (scenarioLoadTypeSelect) {
        scenarioLoadTypeSelect.disabled = isReferenceScenario;
    }

    scenarioFlowChartInstance = createTimeseriesChart(scenarioFlowCanvas, flowDatasets, {
        yUnit: "flow",
        xMin: scenarioWindow ? scenarioWindow.minX : undefined,
        xMax: scenarioWindow ? scenarioWindow.maxX : undefined,
    });
    scenarioLoadChartInstance = createTimeseriesChart(scenarioLoadCanvas, loadDataset, {
        yUnit: "load",
        xMin: scenarioWindow ? scenarioWindow.minX : undefined,
        xMax: scenarioWindow ? scenarioWindow.maxX : undefined,
    });
    scenarioConcentrationChartInstance = createTimeseriesChart(scenarioConcentrationCanvas, concentrationDataset, {
        yUnit: "load/flow",
        xMin: scenarioWindow ? scenarioWindow.minX : undefined,
        xMax: scenarioWindow ? scenarioWindow.maxX : undefined,
    });

    const flowStats = flowDatasets.length ? computeSeriesStats([flowDatasets[0]]) : null;
    const loadStats = loadDataset ? computeSeriesStats([loadDataset]) : null;
    const concentrationStats = concentrationDataset ? computeSeriesStats([concentrationDataset]) : null;

    if (scenarioStatsFlow) {
        scenarioStatsFlow.textContent = formatStats(flowStats, "flow");
    }
    if (scenarioStatsLoad) {
        scenarioStatsLoad.textContent = formatStats(loadStats, "load");
    }
    if (scenarioStatsConcentration) {
        scenarioStatsConcentration.textContent = formatStats(concentrationStats, "load/flow");
    }

    if (isReferenceScenario) {
        setScenariosStatus("Reference scenario selected (Q_ref): only flow is available.");
    } else if (scenarioWindow) {
        setScenariosStatus(`Scenario ${scenarioValue} window: ${scenarioWindow.label}.`);
    } else {
        setScenariosStatus("");
    }
}

function computeXBoundsOnly(datasets) {
    const xValues = [];
    datasets.forEach((dataset) => {
        (dataset?.data || []).forEach((point) => {
            if (Number.isFinite(point.x)) {
                xValues.push(point.x);
            }
        });
    });
    if (!xValues.length) {
        return null;
    }
    return {
        minX: Math.min(...xValues),
        maxX: Math.max(...xValues),
    };
}

function createTimeseriesChart(canvas, datasetOrDatasets, options = {}) {
    const ctx = canvas.getContext("2d");
    const datasets = Array.isArray(datasetOrDatasets)
        ? datasetOrDatasets
        : datasetOrDatasets
            ? [datasetOrDatasets]
            : [];
    const bounds = computeBounds(datasets);
    const xMin = Number.isFinite(options.xMin) ? options.xMin : bounds ? bounds.minX : undefined;
    const xMax = Number.isFinite(options.xMax) ? options.xMax : bounds ? bounds.maxX : undefined;
    const yUnit = options.yUnit || datasets.find((d) => d && d.unit)?.unit || "value";

    return new Chart(ctx, {
        type: "line",
        data: { datasets },
        options: {
            responsive: true,
            parsing: false,
            maintainAspectRatio: true,
            aspectRatio: 5.5,
            scales: {
                x: {
                    type: "linear",
                    display: true,
                    min: xMin,
                    max: xMax,
                    grid: { display: false },
                    title: {
                        display: true,
                        text: "Date",
                        color: "#4b5563",
                        font: { size: 11, weight: "600" },
                    },
                    ticks: {
                        color: "#6b7280",
                        maxTicksLimit: 5,
                        callback: (value) => {
                            const date = new Date(value);
                            return Number.isNaN(date.getTime()) ? "" : formatDateLabel(date);
                        },
                    },
                },
                y: {
                    display: true,
                    min: bounds ? bounds.minY : undefined,
                    max: bounds ? bounds.maxY : undefined,
                    grid: {
                        color: "rgba(148, 163, 184, 0.2)",
                    },
                    title: {
                        display: true,
                        text: yUnit,
                        color: "#4b5563",
                        font: { size: 11, weight: "600" },
                    },
                    ticks: {
                        color: "#6b7280",
                    },
                },
            },
            plugins: {
                legend: {
                    display: true,
                    position: "top",
                    labels: {
                        boxWidth: 8,
                        font: { size: 11 },
                        color: "#374151",
                    },
                },
                tooltip: {
                    callbacks: {
                        title: (items) => {
                            if (!items || !items.length) {
                                return "";
                            }
                            const date = new Date(items[0].parsed.x);
                            return Number.isNaN(date.getTime()) ? "" : formatDateLabel(date);
                        },
                        label: (context) => {
                            const unit = context.dataset?.unit || yUnit;
                            const value = context.parsed?.y;
                            if (!Number.isFinite(value)) {
                                return context.dataset?.label || "";
                            }
                            return `${context.dataset.label}: ${value.toFixed(3)} ${unit}`;
                        },
                    },
                },
            },
        },
    });
}

function showTimeseriesForStation(station) {
    if (!station || !chartContainer || !chartSatelliteCanvas || !chartModelCanvas) {
        console.warn("Chart container or canvas not found");
        return;
    }

    currentStation = station;
    const activeSection = getSectionByTabId(getActiveNavTabId());
    setSectionView(activeSection, "timeseries");
    const activeTabId = getActiveNavTabId();
    const satelliteDataset = activeTabId === "wq" ? buildSatelliteDataset(station) : null;
    const modelDataset = activeTabId === "hd" ? buildHydroDataset(station) : activeTabId === "wq" ? buildModelDataset(station) : null;
    const massBalanceDatasets = isMassBalancesTab(activeTabId) ? buildMassBalanceDatasets(station) : [];
    const hasModelChart = !!modelDataset || massBalanceDatasets.length > 0;
    if (!satelliteDataset && !hasModelChart) {
        hideCharts();
        return;
    }

    if (satelliteChartInstance) {
        satelliteChartInstance.destroy();
    }
    if (modelChartInstance) {
        modelChartInstance.destroy();
    }

    chartContainer.style.display = "block";
    if (chartBlockSatellite) {
        chartBlockSatellite.style.display = satelliteDataset ? "" : "none";
    }
    if (chartBlockModel) {
        chartBlockModel.style.display = hasModelChart ? "" : "none";
    }
    if (chartTitle) {
        chartTitle.textContent = `Time series: ${station}`;
    }

    let sharedXBounds = null;
    if (activeTabId === "wq") {
        sharedXBounds = computeXBoundsOnly([satelliteDataset, modelDataset]);
    }
    const modelDatasetsForChart = massBalanceDatasets.length ? massBalanceDatasets : modelDataset;
    const satelliteStats = satelliteDataset ? computeSeriesStats([satelliteDataset]) : null;
    const modelStats = modelDatasetsForChart ? computeSeriesStats(Array.isArray(modelDatasetsForChart) ? modelDatasetsForChart : [modelDatasetsForChart]) : null;

    if (chartStatsSatellite) {
        chartStatsSatellite.textContent = satelliteDataset
            ? formatStats(satelliteStats, satelliteDataset.unit || "")
            : "";
    }
    if (chartStatsModel) {
        const modelUnit = massBalanceDatasets.length ? "mass fraction" : modelDataset?.unit || "";
        chartStatsModel.textContent = hasModelChart
            ? formatStats(modelStats, modelUnit)
            : "";
    }

    satelliteChartInstance = createTimeseriesChart(chartSatelliteCanvas, satelliteDataset, {
        yUnit: satelliteDataset?.unit || "value",
        xMin: sharedXBounds ? sharedXBounds.minX : undefined,
        xMax: sharedXBounds ? sharedXBounds.maxX : undefined,
    });
    modelChartInstance = createTimeseriesChart(
        chartModelCanvas,
        modelDatasetsForChart,
        {
            yUnit: massBalanceDatasets.length ? "mass fraction" : modelDataset?.unit || "value",
            xMin: sharedXBounds ? sharedXBounds.minX : undefined,
            xMax: sharedXBounds ? sharedXBounds.maxX : undefined,
        },
    );
}

function bindTimeseriesControls() {
    if (timeseriesSatelliteSelect) {
        timeseriesSatelliteSelect.addEventListener("change", () => {
            if (currentStation) {
                showTimeseriesForStation(currentStation);
            }
        });
    }
    if (timeseriesModelSelect) {
        timeseriesModelSelect.addEventListener("change", () => {
            if (currentStation) {
                showTimeseriesForStation(currentStation);
            }
        });
    }
    if (timeseriesHdModelSelect) {
        timeseriesHdModelSelect.addEventListener("change", () => {
            if (currentStation) {
                showTimeseriesForStation(currentStation);
            }
        });
    }
    if (timeseriesMbVariableSelect) {
        timeseriesMbVariableSelect.addEventListener("change", () => {
            if (currentStation) {
                showTimeseriesForStation(currentStation);
            }
        });
    }
    if (chartCloseBtn) {
        chartCloseBtn.addEventListener("click", () => {
            hideCharts();
        });
    }
    if (sentinelShowBtn) {
        sentinelShowBtn.addEventListener("click", showSentinelImage);
    }
    if (sentinelClearBtn) {
        sentinelClearBtn.addEventListener("click", clearSentinelImage);
    }
}

function bindScenarioControls() {
    if (scenarioSelect) {
        scenarioSelect.addEventListener("change", () => {
            if (getActiveNavTabId() === "scenarios") {
                renderScenariosCharts();
            }
        });
    }
    if (scenarioLoadTypeSelect) {
        scenarioLoadTypeSelect.addEventListener("change", () => {
            if (getActiveNavTabId() === "scenarios") {
                renderScenariosCharts();
            }
        });
    }
}
function looksLikeLonLat(lon, lat) {
    return Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon) <= 180 && Math.abs(lat) <= 90;
}

function getLatLon(row, sourceCRS) {
    const latKey = findHeaderKey(row, GEOGRAPHIC_ALIASES.lat);
    const lonKey = findHeaderKey(row, GEOGRAPHIC_ALIASES.lon);

    if (latKey && lonKey) {
        const lat = toNumber(row[latKey]);
        const lon = toNumber(row[lonKey]);
        if (looksLikeLonLat(lon, lat)) {
            return { lat, lon, mode: "latlon" };
        }
    }

    const xKey = findHeaderKey(row, PROJECTED_ALIASES.x);
    const yKey = findHeaderKey(row, PROJECTED_ALIASES.y);
    if (!xKey || !yKey) {
        return null;
    }

    const x = toNumber(row[xKey]);
    const y = toNumber(row[yKey]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return null;
    }

    if (looksLikeLonLat(x, y)) {
        return { lat: y, lon: x, mode: "xy-lonlat" };
    }

    const fromCRS = sourceCRS || "EPSG:32750";
    try {
        const converted = proj4(fromCRS, "EPSG:4326", [x, y]);
        return {
            lat: converted[1],
            lon: converted[0],
            mode: `projected-${fromCRS}`,
        };
    } catch (_error) {
        return null;
    }
}

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function makePopupHtml(fileName, row, coordMode) {
    const hiddenFields = new Set([
        "x",
        "y",
        "lat",
        "lon",
        "lng",
        "latitude",
        "longitude",
        "easting",
        "eastings",
        "northing",
        "northings",
        "year",
        "field_1",
    ]);

    // Get coordinates
    const latKey = findHeaderKey(row, GEOGRAPHIC_ALIASES.lat);
    const lonKey = findHeaderKey(row, GEOGRAPHIC_ALIASES.lon);
    const lat = latKey ? toNumber(row[latKey]) : null;
    const lon = lonKey ? toNumber(row[lonKey]) : null;

    // Extract custom fields if they exist
    const pointsKey = findHeaderKey(row, ["points"]);
    const labelKey = findHeaderKey(row, ["label"]);
    const points = pointsKey ? row[pointsKey] : null;
    const label = labelKey ? row[labelKey] : null;

    const rows = Object.entries(row)
        .filter(([key, value]) => {
            if (value === undefined || value === null || String(value).trim() === "") {
                return false;
            }
            const normalized = normalizeHeader(key);
            return !hiddenFields.has(normalized) && normalized !== "points" && normalized !== "label";
        })
        .map(([key, value]) => {
            return `<tr><th>${escapeHtml(key)}</th><td>${escapeHtml(value)}</td></tr>`;
        })
        .join("");

    return `
		<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; width: 280px;">
			<div style="border-bottom: 2px solid #2563eb; padding-bottom: 8px; margin-bottom: 12px;">
				<h3 style="margin: 0; color: #1f2937; font-size: 14px; font-weight: 600;">Locations</h3>
			</div>
			<div style="margin-bottom: 12px; font-size: 13px;">
				<div style="display: flex; justify-content: space-between; margin-bottom: 6px; padding: 4px 0; border-bottom: 1px solid #e5e7eb;">
					<span style="color: #6b7280; font-weight: 500;">Latitude:</span>
					<span style="color: #1f2937; font-family: monospace;">${lat !== null ? lat.toFixed(6) : 'N/A'}</span>
				</div>
				<div style="display: flex; justify-content: space-between; margin-bottom: 6px; padding: 4px 0; border-bottom: 1px solid #e5e7eb;">
					<span style="color: #6b7280; font-weight: 500;">Longitude:</span>
					<span style="color: #1f2937; font-family: monospace;">${lon !== null ? lon.toFixed(6) : 'N/A'}</span>
				</div>
				<div style="display: flex; justify-content: space-between; margin-bottom: 6px; padding: 4px 0; border-bottom: 1px solid #e5e7eb;">
					<span style="color: #6b7280; font-weight: 500;">Coordinate Mode:</span>
					<span style="color: #1f2937; font-size: 12px; font-family: monospace;">${escapeHtml(coordMode)}</span>
				</div>
				${points ? `<div style="display: flex; justify-content: space-between; margin-bottom: 6px; padding: 4px 0; border-bottom: 1px solid #e5e7eb;">
					<span style="color: #6b7280; font-weight: 500;">Points:</span>
					<span style="color: #1f2937; font-family: monospace;">${escapeHtml(points)}</span>
				</div>` : ''}
				${label ? `<div style="display: flex; justify-content: space-between; padding: 4px 0;">
					<span style="color: #6b7280; font-weight: 500;">Label:</span>
					<span style="color: #1f2937; font-family: monospace; font-weight: 600;">${escapeHtml(label)}</span>
				</div>` : ''}
			</div>
			${rows ? `<div style="margin-top: 12px; border-top: 1px solid #e5e7eb; padding-top: 12px;"><table class="popup-table">${rows}</table></div>` : ''}
		</div>
	`;
}

function updateStatus(text) {
    if (!statusEl) {
        return;
    }
    statusEl.textContent = text;
}

function appendSummary(text, color) {
    if (!summaryEl) {
        return;
    }
    const li = document.createElement("li");

    if (color) {
        li.style.setProperty("--dataset-color", color);
        const swatch = document.createElement("span");
        swatch.className = "summary-swatch";
        swatch.style.backgroundColor = color;
        li.appendChild(swatch);
    }

    const content = document.createElement("span");
    content.className = "summary-item-content";
    content.textContent = text;
    li.appendChild(content);

    summaryEl.appendChild(li);
}

function extendBounds(bounds) {
    if (!bounds || !bounds.isValid()) {
        return;
    }

    if (!combinedBounds) {
        combinedBounds = bounds;
        return;
    }

    combinedBounds.extend(bounds);
}

function addScaleControl() {
    L.control.scale({
        position: "bottomleft",
        imperial: false,
        metric: true,
    }).addTo(map);

    L.control.scale({
        position: "bottomleft",
        imperial: true,
        metric: false,
    }).addTo(map);
}

function addNorthArrowControl() {
    const NorthArrowControl = L.Control.extend({
        options: { position: "topright" },
        onAdd() {
            const container = L.DomUtil.create("div", "leaflet-bar map-north-arrow");
            container.innerHTML = '<span class="north-n">N</span><span class="north-arrow">↑</span>';
            return container;
        },
    });

    map.addControl(new NorthArrowControl());
}

function addMousePositionControl() {
    const PositionControl = L.Control.extend({
        options: { position: "bottomleft" },
        onAdd() {
            const container = L.DomUtil.create("div", "map-coords-control");
            container.textContent = "Lat: -, Lon: -";
            return container;
        },
    });

    const positionControl = new PositionControl();
    map.addControl(positionControl);

    map.on("mousemove", (event) => {
        const { lat, lng } = event.latlng;
        positionControl.getContainer().textContent = `Lat: ${lat.toFixed(5)}, Lon: ${lng.toFixed(5)}`;
    });

    map.on("mouseout", () => {
        positionControl.getContainer().textContent = "Lat: -, Lon: -";
    });
}

function addCommercialControls() {
    if (L.control.fullscreen) {
        L.control.fullscreen({ position: "topleft" }).addTo(map);
    }

    if (L.Control.Draw) {
        const drawnItems = new L.FeatureGroup();
        map.addLayer(drawnItems);

        const drawControl = new L.Control.Draw({
            position: "topleft",
            draw: {
                marker: true,
                polygon: true,
                polyline: true,
                rectangle: true,
                circle: true,
                circlemarker: true,
            },
            edit: {
                featureGroup: drawnItems,
                remove: true,
            },
        });
        map.addControl(drawControl);

        map.on(L.Draw.Event.CREATED, (event) => {
            drawnItems.addLayer(event.layer);
        });
    }

    if (L.Control.geocoder) {
        L.Control.geocoder({
            defaultMarkGeocode: true,
            placeholder: "Search place",
            position: "topleft",
        }).addTo(map);
    }

    if (L.Control.MiniMap) {
        const miniMapLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        });

        const miniMap = new L.Control.MiniMap(miniMapLayer, {
            position: "bottomright",
            width: 150,
            height: 105,
            toggleDisplay: true,
            minimized: false,
            zoomLevelOffset: -5,
        });
        map.addControl(miniMap);
    }
}

function parseCsv(url) {
    return new Promise((resolve, reject) => {
        Papa.parse(url, {
            download: true,
            header: true,
            dynamicTyping: true,
            skipEmptyLines: "greedy",
            complete: (results) => resolve(results),
            error: (error) => reject(error),
        });
    });
}

async function loadPointsCsv() {
    const fileName = "locs_shape/points.csv";
    const label = "Locations";
    const group = L.layerGroup();
    overlays[label] = group;

    const result = await parseCsv(fileName);
    const rows = result.data || [];
    let added = 0;

    for (const row of rows) {
        const ll = getLatLon(row);
        if (!ll) {
            continue;
        }

        const marker = L.marker([ll.lat, ll.lon]);
        const pointsKey = findHeaderKey(row, ["points"]);
        const labelKey = findHeaderKey(row, ["label"]);
        const stationName = labelKey ? String(row[labelKey]).trim() : pointsKey ? String(row[pointsKey]).trim() : null;

        marker.bindPopup(makePopupHtml(fileName, row, ll.mode), {
            maxWidth: 360,
        });

        // Show popup on hover instead of click
        marker.on('mouseover', function () {
            this.openPopup();
        });
        marker.on('mouseout', function () {
            this.closePopup();
        });
        marker.on("click", () => {
            if (stationName) {
                highlightSelectedMarker(marker);
                showTimeseriesForStation(stationName);
            }
        });

        marker.addTo(group);
        allPoints.push([ll.lat, ll.lon]);
        added += 1;
    }

    if (added > 0) {
        group.addTo(map);
        extendBounds(L.latLngBounds(allPoints));
    }

    appendSummary(`${fileName}: ${added} point(s) shown`);
    return added;
}

async function loadGeoJsonMesh() {
    const fileName = "locs_shape/ORM_mesh_shapefile.geojson";
    const label = "Model Domain";
    const color = palette[1];

    const response = await fetch(fileName);
    if (!response.ok) {
        throw new Error(`Could not read ${fileName} (${response.status})`);
    }
    const data = await response.json();
    const featureCount = Array.isArray(data.features) ? data.features.length : 0;

    const meshLayer = L.geoJSON(data, {
        style: {
            color,
            weight: 1,
            fillColor: color,
            fillOpacity: 0.2,
        },
    });

    overlays[label] = meshLayer;
    if (featureCount > 0) {
        meshLayer.addTo(map);
        extendBounds(meshLayer.getBounds());
    }

    appendSummary(`${fileName}: ${featureCount} polygon(s)`, color);
    return featureCount;
}

async function init() {
    try {
        setAboutMetadata();
        initNavTabs();
        initSectionViewTabs();
        addScaleControl();
        addNorthArrowControl();
        addMousePositionControl();
        addCommercialControls();
        selectedMarkerLayer.addTo(map);
        // Lock initial map view to study area to avoid "jump" after data loads.
        map.fitBounds(FIXED_MAP_BOUNDS, {
            paddingTopLeft: [MAP_VIEW_OFFSET.rightPx, MAP_VIEW_OFFSET.downPx],
            paddingBottomRight: [28, 28],
            animate: false,
        });
        map.setZoom(map.getZoom() + 0.05, { animate: false });

        updateStatus("Loading locs_shape data...");
        const pointCount = await loadPointsCsv();
        const meshCount = await loadGeoJsonMesh();

        await Promise.all([loadSatelliteTimeseries(), loadModelTimeseries(), loadHydroTimeseries(), loadScenarioSeries()]);
        bindTimeseriesControls();
        bindScenarioControls();

        const baseLayers = {
            "OpenStreetMap": basemapOpenStreetMap,
            "CARTO Light": basemapCartoLight,
            "CARTO Dark": basemapCartoDark,
            "Esri Imagery": basemapEsriImagery,
        };
        L.control.layers(baseLayers, overlays, { collapsed: false }).addTo(map);

        if (combinedBounds && combinedBounds.isValid()) {
            updateStatus(`Complete: ${pointCount} point(s) and ${meshCount} polygon(s) loaded.`);
        } else {
            updateStatus("Complete: no valid coordinates were found in locs_shape data.");
        }
    } catch (error) {
        updateStatus(`Error: ${error.message}`);
        appendSummary("Check browser console and ensure you are serving this folder through a local web server.");
        console.error(error);
    }
}

init();
