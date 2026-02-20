/*
 * Portal Catastral GYE — Main Application
 * ArcGIS JS API 4.29 with progressive sector loading
 */

// ========== CONFIG ==========
const CONFIG = {
    apiKey: "AAPTxy8BH1VEsoebNVZXo8HurHOzlhyj484tF0siqrlS7D2GGuS3rjAk9WodkMj0EyEcQ4LG8oGshgWB6OQTmYmPZ8WtKOG3u16xMYpOgHB7YumE2F_Cl6GwTBWrgKXLpG-F7bwM8iFd4uUZRtH9oLcoNqITo4J--i_jzIrPuBndEnTteZ0ba6qZj6FSzOv5WKTsoVLl08fPlM_Fzcbn2s899O-GHINpIgFzYSRKpBlmLDY.AT1_7MmbEmco",
    center: [-79.8891, -2.1894], // Guayaquil
    zoom: 12,
    dataPath: "data/",
    indexFile: "data/sectors_index.json",
    minZoomForSectors: 0, // Load at start
    defaultBasemap: "arcgis/dark-gray"
};

// ========== GLOBALS ==========
let view = null;
let sectorIndex = null;
let loadedSectors = {};
let allLayers = {};
let selectedFeature = null;
let highlightLayer = null;
let pinLayer = null;
let contextCoords = null;
let measureWidget = null;
let measureMode = null;
let measureGraphicsLayer = null;

// ========== USE COLORS ==========
const USO_COLORS = {
    "RESIDENCIAL": [76, 175, 80, 180],
    "COMERCIAL": [255, 152, 0, 180],
    "INDUSTRIAL": [244, 67, 54, 180],
    "RESIDENCIAL-COMERCIAL": [156, 39, 176, 180],
    "PUBLICO": [33, 150, 243, 180],
    "EDUCATIVO": [0, 188, 212, 180],
    "RELIGIOSO": [121, 85, 72, 180],
    "DEPORTIVO": [0, 150, 136, 180],
    "SALUD": [233, 30, 99, 180],
    "BALDIO": [158, 158, 158, 120],
    "PARQUEO": [96, 125, 139, 180],
    "OFICINA": [63, 81, 181, 180],
    "BODEGA": [255, 87, 34, 180],
    "CENTRO COMERCIAL": [255, 193, 7, 180],
    "BANCO": [0, 105, 92, 180],
    "HOTEL": [171, 71, 188, 180],
    "RESTAURANTE": [255, 112, 67, 180],
    "TALLER": [120, 144, 156, 180],
    "CEMENTERIO": [66, 66, 66, 160],
    "GASOLINERA": [255, 235, 59, 180],
    "DEFAULT": [100, 181, 246, 140]
};

const SECTOR_HUES = {};

function getSectorColor(sectorId) {
    if (!SECTOR_HUES[sectorId]) {
        const hash = Array.from(String(sectorId)).reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0);
        SECTOR_HUES[sectorId] = Math.abs(hash) % 360;
    }
    const h = SECTOR_HUES[sectorId];
    return hslToRgb(h, 65, 55);
}

function hslToRgb(h, s, l) {
    s /= 100; l /= 100;
    const a = s * Math.min(l, 1 - l);
    const f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1); };
    return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255), 180];
}

function getUsoColor(uso) {
    if (!uso) return USO_COLORS.DEFAULT;
    const upper = uso.toUpperCase();
    for (const [key, color] of Object.entries(USO_COLORS)) {
        if (upper.includes(key)) return color;
    }
    return USO_COLORS.DEFAULT;
}

// ========== BASEMAPS ==========
const BASEMAPS = [
    { id: "arcgis/dark-gray", label: "Oscuro", thumb: "https://www.arcgis.com/sharing/rest/content/items/b0507a5dfe0e4c6eb0b4deb1e9836efd/info/thumbnail/thumbnail1702507572494.png" },
    { id: "arcgis/imagery", label: "Satélite", thumb: "https://www.arcgis.com/sharing/rest/content/items/10df2279f9684e4a9f6a7f08febac2a9/info/thumbnail/thumbnail1702507485498.png" },
    { id: "arcgis/streets", label: "Calles", thumb: "https://www.arcgis.com/sharing/rest/content/items/de26a3cf4cc9451298ea173c4b324736/info/thumbnail/thumbnail1702507422753.png" },
    { id: "arcgis/topographic", label: "Topográfico", thumb: "https://www.arcgis.com/sharing/rest/content/items/67372ff42cd145319639a99152b15bc3/info/thumbnail/thumbnail1702507373437.png" },
    { id: "arcgis/navigation", label: "Navegación", thumb: "https://www.arcgis.com/sharing/rest/content/items/c50de463235e4161b206d000587af18b/info/thumbnail/thumbnail1702507325026.png" },
    { id: "arcgis/light-gray", label: "Claro", thumb: "https://www.arcgis.com/sharing/rest/content/items/ee8678f599f64ec0a8ffbfd5c429c896/info/thumbnail/thumbnail1702507450437.png" },
    { id: "arcgis/human-geography/dark", label: "Humano", thumb: "https://www.arcgis.com/sharing/rest/content/items/4a3922a3f57d40b3af43d79922398824/info/thumbnail/ago_downloaded.png" },
    { id: "arcgis/outdoor", label: "Exterior", thumb: "https://www.arcgis.com/sharing/rest/content/items/aa71e15a5d3c4b42a26496e3bfa3aa4d/info/thumbnail/thumbnail1702506998695.png" },
    { id: "osm/standard", label: "OSM", thumb: "https://www.arcgis.com/sharing/rest/content/items/d8855aefc2934116bc0f04698ae3feb7/info/thumbnail/thumbnail1702507534296.png" }
];

// ========== INIT ==========
require([
    "esri/config",
    "esri/Map",
    "esri/views/MapView",
    "esri/layers/GeoJSONLayer",
    "esri/layers/GraphicsLayer",
    "esri/Graphic",
    "esri/geometry/Point",
    "esri/geometry/Extent",
    "esri/geometry/support/webMercatorUtils",
    "esri/widgets/Locate",
    "esri/widgets/ScaleBar",
    "esri/rest/locator",
    "esri/geometry/geometryEngine"
], function (
    esriConfig, Map, MapView, GeoJSONLayer, GraphicsLayer, Graphic,
    Point, Extent, webMercatorUtils, Locate, ScaleBar, locator, geometryEngine
) {
    if (CONFIG.apiKey) {
        esriConfig.apiKey = CONFIG.apiKey;
    }

    window._esri = { Map, MapView, GeoJSONLayer, GraphicsLayer, Graphic, Point, Extent, webMercatorUtils, Locate, ScaleBar, locator, geometryEngine };

    highlightLayer = new GraphicsLayer({ title: "Selección" });
    pinLayer = new GraphicsLayer({ title: "Marcadores" });
    measureGraphicsLayer = new GraphicsLayer({ title: "Medición" });

    const map = new Map({
        basemap: CONFIG.defaultBasemap,
        layers: [measureGraphicsLayer, highlightLayer, pinLayer]
    });

    view = new MapView({
        container: "viewDiv",
        map: map,
        center: CONFIG.center,
        zoom: CONFIG.zoom,
        constraints: { minZoom: 10, maxZoom: 22 },
        popup: { autoOpenEnabled: false },
        ui: { components: ["zoom"] }
    });

    view.when(() => {
        hideLoading();
        showToast("Mapa cargado correctamente", "success");
        loadSectorIndex(); // Will trigger loadAllSectors
        initBasemapPanel();
        initLegend();
        setupEventHandlers();
    });

    view.watch("zoom", (z) => {
        document.getElementById("status-zoom").textContent = z.toFixed(1);
    });

    view.watch("scale", (s) => {
        document.getElementById("status-scale").textContent = Math.round(s).toLocaleString();
    });

    view.on("pointer-move", (evt) => {
        const p = view.toMap({ x: evt.x, y: evt.y });
        if (p) {
            document.getElementById("status-coords").textContent =
                `${p.latitude.toFixed(6)}, ${p.longitude.toFixed(6)}`;
        }
    });

    // Click handler for parcels
    view.on("click", async (evt) => {
        // Ensure left click and not dragging context menu interaction
        if (evt.button !== 0) return;

        hideContextMenu();

        if (measureMode) return;

        const resp = await view.hitTest(evt, {
            include: Object.values(allLayers).flat()
        });

        if (resp.results.length > 0) {
            const graphic = resp.results[0].graphic;
            selectFeature(graphic);
        } else {
            clearSelection();
        }
    });

    // Right-click context menu
    // prevent default browser context menu on the view
    // Use the comprehensive event listener on viewDiv to catch right clicks reliably
    const viewDiv = document.getElementById("viewDiv");

    viewDiv.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation(); // Stop propagation to avoid immediate closing

        const rect = viewDiv.getBoundingClientRect();
        const relativeX = e.clientX - rect.left;
        const relativeY = e.clientY - rect.top;

        const mapPoint = view.toMap({ x: relativeX, y: relativeY });
        if (!mapPoint) return;

        contextCoords = { lat: mapPoint.latitude, lon: mapPoint.longitude };
        const coordText = `${contextCoords.lat.toFixed(6)}, ${contextCoords.lon.toFixed(6)}`;
        document.getElementById("ctx-coords-text").textContent = coordText;

        const menu = document.getElementById("context-menu");
        // Ensure menu is fully visible
        let x = e.clientX;
        let y = e.clientY;

        // Adjust if off screen
        if (x + 220 > window.innerWidth) x -= 220;
        if (y + 200 > window.innerHeight) y -= 200;

        menu.style.left = x + "px";
        menu.style.top = y + "px";
        menu.classList.add("show");
    });

    // Global listener to close context menu, excluding clicks inside the menu itself
    document.addEventListener("click", (e) => {
        const menu = document.getElementById("context-menu");
        if (menu.classList.contains("show") && !menu.contains(e.target)) {
            hideContextMenu();
        }
    });

    // Also listen for keys to close
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") hideContextMenu();
    });
});

// ========== SECTOR LOADING ==========
async function loadSectorIndex() {
    try {
        setLoadingStatus("Cargando índice...");
        const resp = await fetch(CONFIG.indexFile);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        sectorIndex = await resp.json();

        document.getElementById("stat-total").textContent = sectorIndex.totalFeatures.toLocaleString();
        document.getElementById("stat-sectors").textContent = sectorIndex.totalSectors;

        buildSectorList();
        showToast(`Índice cargado: ${sectorIndex.totalSectors} sectores`, "info");
        setLoadingStatus("Cargando sectores...");

        // Load ALL sectors immediately
        loadAllSectors();

    } catch (err) {
        console.error("Error loading sector index:", err);
        showToast("Error cargando índice de sectores", "error");
        setLoadingStatus("Error");
    }
}

function buildSectorList() {
    const container = document.getElementById("sector-list");
    container.innerHTML = "";

    const sorted = Object.entries(sectorIndex.sectors)
        .sort((a, b) => {
            const na = parseInt(a[0]) || 0, nb = parseInt(b[0]) || 0;
            return na - nb;
        });

    for (const [id, info] of sorted) {
        const color = getSectorColor(id);
        const div = document.createElement("div");
        div.className = "sector-item";
        div.dataset.sector = id;
        div.onclick = () => zoomToSector(id);
        div.innerHTML = `
            <div class="color-dot" style="background: rgb(${color[0]},${color[1]},${color[2]})"></div>
            <span class="sector-name">Sector ${id || "—"}</span>
            <span class="sector-count">${info.count.toLocaleString()}</span>
        `;
        container.appendChild(div);
    }
}

function filterSectors() {
    const q = document.getElementById("sector-filter-input").value.toLowerCase();
    document.querySelectorAll(".sector-item").forEach(el => {
        el.style.display = el.dataset.sector.toLowerCase().includes(q) ? "" : "none";
    });
}

// Add simple queue to prevent browser freezing
let loadQueue = [];
let isQueueRunning = false;

async function processQueue() {
    if (isQueueRunning || loadQueue.length === 0) return;
    isQueueRunning = true;

    // Process a chunk at a time
    const chunk = loadQueue.splice(0, 3); // Load 3 concurrently

    await Promise.all(chunk.map(id => loadSector(id)));

    // Small delay to let UI breathe
    setTimeout(() => {
        isQueueRunning = false;
        if (loadQueue.length > 0) processQueue();
        else setLoadingStatus("Todos los sectores listos");
    }, 50);
}

function loadAllSectors() {
    if (!sectorIndex) return;

    const allIds = Object.keys(sectorIndex.sectors);
    showToast(`Iniciando carga de ${allIds.length} sectores...`, "info");

    loadQueue = allIds.filter(id => !loadedSectors[id]);
    processQueue();
}

async function loadSector(sectorId) {
    if (loadedSectors[sectorId]) return;
    loadedSectors[sectorId] = "loading";

    const info = sectorIndex.sectors[sectorId];
    if (!info) return;

    try {
        setLoadingStatus(`Cargando sector ${sectorId}...`);

        // Handle multiple files per sector (chunking support)
        const fileList = info.files || [info.file]; // Backward compat if needed
        const color = getSectorColor(sectorId);

        const loadPromises = fileList.map(async (filename, index) => {
            const resp = await fetch(CONFIG.dataPath + filename);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const geojsonData = await resp.json();

            const blob = new Blob([JSON.stringify(geojsonData)], { type: "application/json" });
            const url = URL.createObjectURL(blob);

            const layerTitle = fileList.length > 1 ? `Sector ${sectorId} (Parte ${index + 1})` : `Sector ${sectorId}`;

            const layer = new window._esri.GeoJSONLayer({
                url: url,
                title: layerTitle,
                outFields: ["*"],
                renderer: {
                    type: "simple",
                    symbol: {
                        type: "simple-fill",
                        color: color,
                        outline: { color: [255, 255, 255, 60], width: 0.5 }
                    }
                },
                popupEnabled: false,
                labelingInfo: [] // No labels for performance
            });

            return layer;
        });

        const layers = await Promise.all(loadPromises);

        // Add layers
        layers.forEach(layer => {
            view.map.add(layer, 0);
            // Store reference - if multiple layers, maybe store array?
            // Search function expects single layer per sectorId to query.
            // We need to update search to handle array of layers too?
            // Simplest hack: Store first layer in allLayers[sectorId], 
            // but search needs to search ALL parts.

            // Better: Store array in allLayers entry
            if (!allLayers[sectorId]) allLayers[sectorId] = [];
            allLayers[sectorId].push(layer);
        });

        // allLayers structure change: Now implies array?
        // Let's check search functions. They iterate Object.entries(allLayers).
        // If I change allLayers[sectorId] to be an array, I break search.

        // Alternative: Store each layer with a unique key in allLayers?
        // e.g. "91_0", "91_1".
        // But search iterates keys.

        // Let's refactor search to support simple iteration OR refactor allLayers.
        // Let's change allLayers storage strategy.

    } catch (err) {
        console.error(`Error loading sector ${sectorId}:`, err);
        loadedSectors[sectorId] = null;
    }
}

async function zoomToSector(sectorId) {
    const info = sectorIndex?.sectors[sectorId];
    if (!info) return;

    const [minLon, minLat, maxLon, maxLat] = info.bounds;
    await view.goTo({
        target: new window._esri.Extent({
            xmin: minLon, ymin: minLat, xmax: maxLon, ymax: maxLat,
            spatialReference: { wkid: 4326 }
        }),
        zoom: Math.max(view.zoom, 15)
    }, { duration: 800 });

    loadSector(sectorId);
    showToast(`Sector ${sectorId}: ${info.count.toLocaleString()} predios`, "info");
}

function updateVisibleCount() {
    // Deprecated logic, simplified for 'load all' approach
}

// ========== FEATURE SELECTION ==========
function selectFeature(graphic) {
    clearSelection();

    const attrs = graphic.attributes;
    if (!attrs) return;
    selectedFeature = graphic;

    highlightLayer.removeAll();
    const highlight = new window._esri.Graphic({
        geometry: graphic.geometry,
        symbol: {
            type: "simple-fill",
            color: [88, 166, 255, 80],
            outline: { color: [88, 166, 255, 255], width: 2.5 }
        }
    });
    highlightLayer.add(highlight);

    const container = document.getElementById("feature-info-container");
    container.innerHTML = `
        <div class="feature-info">
            <div class="fi-title">
                📋 ${attrs.Codigo_Cat || "Sin código"}
                <span class="fi-close" onclick="clearSelection()">✕</span>
            </div>
            <div class="fi-grid">
                <span class="fi-label">Código</span>
                <span class="fi-value">${attrs.Codigo_Cat || "—"}</span>
                <span class="fi-label">Uso</span>
                <span class="fi-value">${attrs.Uso || "—"}</span>
                <span class="fi-label">Calle</span>
                <span class="fi-value">${attrs.Calle || "—"}</span>
                <div class="fi-divider"></div>
                <span class="fi-label">Área Escrit.</span>
                <span class="fi-value">${attrs.Area ? attrs.Area.toLocaleString() + " m²" : "—"}</span>
                <span class="fi-label">Área Calc.</span>
                <span class="fi-value">${attrs.Area_C ? attrs.Area_C.toLocaleString() + " m²" : "—"}</span>
                <div class="fi-divider"></div>
                <span class="fi-label">Lindero N</span>
                <span class="fi-value">${attrs.LN || "—"}</span>
                <span class="fi-label">Lindero S</span>
                <span class="fi-value">${attrs.LS || "—"}</span>
                <span class="fi-label">Lindero E</span>
                <span class="fi-value">${attrs.LE || "—"}</span>
                <span class="fi-label">Lindero O</span>
                <span class="fi-value">${attrs.LO || "—"}</span>
                <div class="fi-divider"></div>
                <span class="fi-label">Long. N</span>
                <span class="fi-value">${attrs.LongN || "—"} m</span>
                <span class="fi-label">Long. S</span>
                <span class="fi-value">${attrs.LongS || "—"} m</span>
                <span class="fi-label">Long. E</span>
                <span class="fi-value">${attrs.LongE || "—"} m</span>
                <span class="fi-label">Long. O</span>
                <span class="fi-value">${attrs.LongO || "—"} m</span>
            </div>
        </div>
    `;

    const sidebar = document.getElementById("sidebar");
    if (sidebar.classList.contains("collapsed")) {
        sidebar.classList.remove("collapsed");
    }
}

function clearSelection() {
    highlightLayer?.removeAll();
    selectedFeature = null;
    document.getElementById("feature-info-container").innerHTML = "";
}

// ========== SEARCH ==========
function searchByCode() {
    const code = document.getElementById("search-code").value.trim();
    if (!code) return showToast("Ingresa un código catastral", "warning");

    let found = false;
    for (const [sectorId, layers] of Object.entries(allLayers)) {
        // Handle array or single layer (backward compat if needed)
        const layerList = Array.isArray(layers) ? layers : [layers];

        for (const layer of layerList) {
            if (!layer.loaded) continue;

            layer.queryFeatures({
                where: `Codigo_Cat = '${code}'`,
                outFields: ["*"],
                returnGeometry: true
            }).then(result => {
                if (result.features.length > 0) {
                    found = true;
                    const f = result.features[0];
                    view.goTo({ target: f.geometry, zoom: 19 }, { duration: 800 });
                    selectFeature(f);
                    showToast(`Predio encontrado: ${code}`, "success");
                }
            });
        }
    }

    if (!found) {
        showToast("Buscando en todos los sectores...", "info");
    }
}

function searchByAddress() {
    const addr = document.getElementById("search-address").value.trim();
    if (!addr) return showToast("Ingresa una dirección o calle", "warning");

    const upperAddr = addr.toUpperCase();
    let foundAny = false;

    for (const [sectorId, layers] of Object.entries(allLayers)) {
        const layerList = Array.isArray(layers) ? layers : [layers];

        for (const layer of layerList) {
            if (!layer.loaded) continue;

            layer.queryFeatures({
                where: `Calle LIKE '%${upperAddr}%'`,
                outFields: ["*"],
                returnGeometry: true,
                num: 1
            }).then(result => {
                if (result.features.length > 0 && !foundAny) {
                    foundAny = true;
                    const f = result.features[0];
                    view.goTo({ target: f.geometry, zoom: 18 }, { duration: 800 });
                    selectFeature(f);
                    showToast(`Encontrado en: ${f.attributes.Calle}`, "success");
                }
            });
        }
    }
}

// ========== GEOCODER ==========
function setupEventHandlers() {
    const input = document.getElementById("geocode-input");
    let debounceTimer;

    input.addEventListener("input", () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => geocodeSearch(input.value), 400);
    });

    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") geocodeSearch(input.value);
        if (e.key === "Escape") {
            document.getElementById("geocode-results").classList.remove("show");
        }
    });

    document.getElementById("search-code").addEventListener("keydown", (e) => {
        if (e.key === "Enter") searchByCode();
    });

    document.getElementById("search-address").addEventListener("keydown", (e) => {
        if (e.key === "Enter") searchByAddress();
    });

    document.getElementById("coord-lat").addEventListener("keydown", (e) => {
        if (e.key === "Enter") goToCoordinates();
    });
    document.getElementById("coord-lon").addEventListener("keydown", (e) => {
        if (e.key === "Enter") goToCoordinates();
    });
}

async function geocodeSearch(text) {
    const container = document.getElementById("geocode-results");
    if (!text || text.length < 3) {
        container.classList.remove("show");
        return;
    }

    const coordMatch = text.match(/^(-?\d+\.?\d*)\s*[,\s]\s*(-?\d+\.?\d*)$/);
    if (coordMatch) {
        const lat = parseFloat(coordMatch[1]);
        const lon = parseFloat(coordMatch[2]);
        container.innerHTML = `
            <div class="sr-item" onclick="goToPoint(${lat}, ${lon}); document.getElementById('geocode-results').classList.remove('show');">
                <div class="sr-title">📍 Ir a coordenadas</div>
                <div class="sr-sub">${lat.toFixed(6)}, ${lon.toFixed(6)}</div>
            </div>
        `;
        container.classList.add("show");
        return;
    }

    try {
        const results = await window._esri.locator.addressToLocations(
            "https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer",
            {
                address: { SingleLine: text },
                location: new window._esri.Point({ longitude: CONFIG.center[0], latitude: CONFIG.center[1] }),
                maxLocations: 6,
                outFields: ["*"]
            }
        );

        if (results.length === 0) {
            container.classList.remove("show");
            return;
        }

        container.innerHTML = results.map(r => `
            <div class="sr-item" onclick="goToPoint(${r.location.latitude}, ${r.location.longitude}); document.getElementById('geocode-results').classList.remove('show');">
                <div class="sr-title">${r.address}</div>
                <div class="sr-sub">${r.location.latitude.toFixed(5)}, ${r.location.longitude.toFixed(5)}</div>
            </div>
        `).join("");
        container.classList.add("show");
    } catch (err) {
        console.error("Geocode error:", err);
    }
}

// ========== COORDINATES ==========
function goToCoordinates() {
    const lat = parseFloat(document.getElementById("coord-lat").value);
    const lon = parseFloat(document.getElementById("coord-lon").value);

    if (isNaN(lat) || isNaN(lon)) {
        showToast("Ingresa coordenadas válidas", "warning");
        return;
    }

    goToPoint(lat, lon);
}

function goToPoint(lat, lon) {
    const point = new window._esri.Point({ longitude: lon, latitude: lat });

    pinLayer.removeAll();
    pinLayer.add(new window._esri.Graphic({
        geometry: point,
        symbol: {
            type: "simple-marker",
            color: [88, 166, 255],
            size: 14,
            outline: { color: [255, 255, 255], width: 2 }
        }
    }));

    view.goTo({ target: point, zoom: Math.max(view.zoom, 17) }, { duration: 800 });
    showToast(`Ubicación: ${lat.toFixed(5)}, ${lon.toFixed(5)}`, "info");
}

function goHome() {
    view.goTo({ center: CONFIG.center, zoom: CONFIG.zoom }, { duration: 1000 });
}

function locateUser() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (pos) => goToPoint(pos.coords.latitude, pos.coords.longitude),
            () => showToast("No se pudo obtener tu ubicación", "warning")
        );
    }
}

// ========== CONTEXT MENU ==========
function hideContextMenu() {
    document.getElementById("context-menu").classList.remove("show");
}

function copyCoords() {
    if (!contextCoords) return;
    const text = `${contextCoords.lat.toFixed(6)}, ${contextCoords.lon.toFixed(6)}`;
    navigator.clipboard.writeText(text).then(() => {
        showToast("Coordenadas copiadas", "success");
    });
    hideContextMenu();
}

function ctxCopyLatLon() {
    copyCoords();
}

function ctxCopyDMS() {
    if (!contextCoords) return;
    const dms = toDMS(contextCoords.lat, contextCoords.lon);
    navigator.clipboard.writeText(dms).then(() => {
        showToast("Coordenadas DMS copiadas", "success");
    });
    hideContextMenu();
}

function toDMS(lat, lon) {
    function convert(dd, isLat) {
        const dir = dd >= 0 ? (isLat ? "N" : "E") : (isLat ? "S" : "W");
        dd = Math.abs(dd);
        const d = Math.floor(dd);
        const m = Math.floor((dd - d) * 60);
        const s = ((dd - d - m / 60) * 3600).toFixed(2);
        return `${d}°${m}'${s}"${dir}`;
    }
    return `${convert(lat, true)} ${convert(lon, false)}`;
}

function ctxZoomHere() {
    if (!contextCoords) return;
    view.goTo({ center: [contextCoords.lon, contextCoords.lat], zoom: view.zoom + 3 }, { duration: 600 });
    hideContextMenu();
}

function ctxDropPin() {
    if (!contextCoords) return;
    const point = new window._esri.Point({ longitude: contextCoords.lon, latitude: contextCoords.lat });
    pinLayer.add(new window._esri.Graphic({
        geometry: point,
        symbol: {
            type: "simple-marker",
            color: [255, 87, 34],
            size: 12,
            outline: { color: [255, 255, 255], width: 2 }
        }
    }));
    showToast("Marcador colocado", "info");
    hideContextMenu();
}

function ctxMeasureFrom() {
    showToast("Usa la herramienta de medición", "info");
    toggleMeasurePanel();
    hideContextMenu();
}

function ctxGoogleMaps() {
    if (!contextCoords) return;
    window.open(`https://www.google.com/maps?q=${contextCoords.lat},${contextCoords.lon}`, "_blank");
    hideContextMenu();
}

// ========== BASEMAP ==========
function initBasemapPanel() {
    const grid = document.getElementById("basemap-grid");
    grid.innerHTML = BASEMAPS.map(bm => `
        <div class="basemap-option ${bm.id === CONFIG.defaultBasemap ? "active" : ""}"
             data-basemap="${bm.id}" onclick="changeBasemap('${bm.id}')">
            <img src="${bm.thumb}" alt="${bm.label}" onerror="this.style.background='var(--bg-tertiary)'">
            <span>${bm.label}</span>
        </div>
    `).join("");
}

function changeBasemap(id) {
    view.map.basemap = id;
    document.querySelectorAll(".basemap-option").forEach(el => {
        el.classList.toggle("active", el.dataset.basemap === id);
    });
    showToast(`Mapa base: ${BASEMAPS.find(b => b.id === id)?.label}`, "info");
}

function toggleBasemapPanel() {
    const panel = document.getElementById("basemap-panel");
    panel.classList.toggle("show");
    document.getElementById("measure-panel").classList.remove("show");
    document.getElementById("btn-basemap").classList.toggle("active");
}

// ========== MEASUREMENT ==========
function toggleMeasurePanel() {
    const panel = document.getElementById("measure-panel");
    panel.classList.toggle("show");
    document.getElementById("basemap-panel").classList.remove("show");
    document.getElementById("btn-measure").classList.toggle("active");
    if (!panel.classList.contains("show")) {
        clearMeasure();
    }
}

function startMeasure(type) {
    measureMode = type;
    clearMeasure();
    measureGraphicsLayer.removeAll();

    document.getElementById("measure-distance-btn").classList.toggle("active", type === "distance");
    document.getElementById("measure-area-btn").classList.toggle("active", type === "area");
    document.getElementById("measure-result").textContent = "Haz clic en el mapa para medir...";
    document.getElementById("viewDiv").style.cursor = "crosshair";

    const points = [];
    const clickHandler = view.on("click", (evt) => {
        if (!measureMode) { clickHandler.remove(); return; }

        points.push(evt.mapPoint);

        measureGraphicsLayer.add(new window._esri.Graphic({
            geometry: evt.mapPoint,
            symbol: {
                type: "simple-marker",
                color: [255, 87, 34],
                size: 8,
                outline: { color: [255, 255, 255], width: 1.5 }
            }
        }));

        if (points.length > 1) {
            const polyline = {
                type: "polyline",
                paths: [points.map(p => [p.longitude, p.latitude])],
                spatialReference: { wkid: 4326 }
            };

            measureGraphicsLayer.graphics.forEach(g => {
                if (g.geometry.type === "polyline") measureGraphicsLayer.remove(g);
            });

            measureGraphicsLayer.add(new window._esri.Graphic({
                geometry: polyline,
                symbol: {
                    type: "simple-line",
                    color: [255, 87, 34],
                    width: 2,
                    style: "dash"
                }
            }));

            if (type === "distance") {
                const dist = window._esri.geometryEngine.geodesicLength(
                    { type: "polyline", paths: [points.map(p => [p.x, p.y])], spatialReference: view.spatialReference },
                    "meters"
                );
                let result = dist < 1000
                    ? `${dist.toFixed(1)} m`
                    : `${(dist / 1000).toFixed(3)} km`;
                document.getElementById("measure-result").textContent = result;
            } else if (type === "area" && points.length >= 3) {
                const polygon = {
                    type: "polygon",
                    rings: [[...points.map(p => [p.x, p.y]), [points[0].x, points[0].y]]],
                    spatialReference: view.spatialReference
                };
                const area = window._esri.geometryEngine.geodesicArea(polygon, "square-meters");
                let result = Math.abs(area) < 10000
                    ? `${Math.abs(area).toFixed(1)} m²`
                    : `${(Math.abs(area) / 10000).toFixed(3)} ha`;
                document.getElementById("measure-result").textContent = result;
            }
        }
    });

    window._measureClickHandler = clickHandler;
}

function clearMeasure() {
    measureMode = null;
    measureGraphicsLayer?.removeAll();
    document.getElementById("measure-result").textContent = "Haz clic en el mapa";
    document.getElementById("viewDiv").style.cursor = "";
    document.getElementById("measure-distance-btn")?.classList.remove("active");
    document.getElementById("measure-area-btn")?.classList.remove("active");
    if (window._measureClickHandler) {
        window._measureClickHandler.remove();
        window._measureClickHandler = null;
    }
}

// ========== LEGEND ==========
function initLegend() {
    const grid = document.getElementById("legend-grid");
    const items = Object.entries(USO_COLORS).filter(([k]) => k !== "DEFAULT");
    grid.innerHTML = items.map(([uso, color]) => `
        <div class="legend-item">
            <div class="legend-color" style="background: rgba(${color.join(",")})"></div>
            <span class="legend-label" title="${uso}">${uso}</span>
        </div>
    `).join("");
}

// ========== SCREENSHOT ==========
function takeScreenshot() {
    view.takeScreenshot({ format: "png", quality: 95 }).then(screenshot => {
        const link = document.createElement("a");
        link.download = `catastro_gye_${Date.now()}.png`;
        link.href = screenshot.dataUrl;
        link.click();
        showToast("Captura guardada", "success");
    });
}

// ========== FULLSCREEN ==========
function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen();
    } else {
        document.exitFullscreen();
    }
}

// ========== SIDEBAR ==========
function togglePanel(panelId) {
    document.getElementById(panelId).classList.toggle("open");
}

document.getElementById("sidebar-toggle").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("collapsed");
});

// ========== UTILITIES ==========
function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    const icons = { success: "✅", info: "ℹ️", warning: "⚠️", error: "❌" };
    toast.innerHTML = `<span>${icons[type] || ""}</span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.add("removing");
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

function showLoading(text) {
    const el = document.getElementById("loading-indicator");
    el.classList.remove("hidden");
    document.getElementById("loading-text").textContent = text || "Cargando...";
}

function hideLoading() {
    document.getElementById("loading-indicator").classList.add("hidden");
}

function setLoadingStatus(text) {
    document.getElementById("status-loading").textContent = text;
}
