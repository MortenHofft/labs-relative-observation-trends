// Entry point — wires together the panels, map, slider and charts.
// `maplibregl` and `echarts` are UMD globals loaded by index.html.

import { createTaxonSearch } from './taxonSearch.js';
import { createDraw, polygonToWKT } from './draw.js';
import { createYearSlider } from './yearSlider.js';
import { regressionChart, countChart } from './charts.js';
import { regression, totalOccurrencesSince1900 } from './api.js';

const state = {
    species: null,           // selected lower taxon (from suggest)
    higherTaxon: null,       // { key, name } from higherClassificationMap
    polygon: null,           // GeoJSON polygon feature
    yearStart: 1970,
    yearEnd: new Date().getFullYear() - 2,
    inflight: null
};

const els = {
    drawer:           document.getElementById('drawer'),
    speciesSuggest:   document.getElementById('speciesSuggest'),
    higherTaxonPanel: document.getElementById('higherTaxonPanel'),
    higherTaxonSelect:document.getElementById('higherTaxonSelect'),
    totalHint:        document.getElementById('totalHint'),
    noDataWarning:    document.getElementById('noDataWarning'),
    areaPanel:        document.getElementById('areaPanel'),
    introPanel:       document.getElementById('introPanel'),
    modeDraw:         document.getElementById('modeDraw'),
    modeClear:        document.getElementById('modeClear'),
    modeHexagon:      document.getElementById('modeHexagon'),
    loader:           document.getElementById('loader'),
    resultsPanel:     document.getElementById('resultsPanel'),
    regressionTitle:  document.getElementById('regressionTitle'),
    countTitle:       document.getElementById('countTitle'),
    regressionChart:  document.getElementById('regressionChart'),
    countChart:       document.getElementById('countChart'),
    stats:            document.getElementById('stats'),
    dataTableBody:    document.getElementById('dataTableBody'),
    timeSlider:       document.getElementById('timeSlider'),
    timeSliderLabel:  document.getElementById('timeSliderLabel'),
    mapError:         document.getElementById('mapError')
};

// Set sensible default & max for the slider before user touches it.
{
    const yMax = new Date().getFullYear();
    document.getElementById('yearStart').max = yMax;
    document.getElementById('yearEnd').max   = yMax;
    document.getElementById('yearEnd').value = state.yearEnd;
}

let regChart, cntChart;

// ── Map ─────────────────────────────────────────────────────────────────
const map = new maplibregl.Map({
    container: 'map',
    attributionControl: false,
    style: {
        version: 8,
        glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
        sources: {
            'gbif-basemap': {
                type: 'raster',
                tiles: ['https://tile.gbif.org/3857/omt/{z}/{x}/{y}@1x.png?style=gbif-geyser'],
                tileSize: 512,
                attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors · Tiles by <a href="https://www.gbif.org" target="_blank">GBIF</a>'
            }
        },
        layers: [{
            id: 'gbif-basemap',
            type: 'raster',
            source: 'gbif-basemap'
        }]
    },
    center: [10, 30],
    zoom: 1.6,
    minZoom: 0,
    maxZoom: 12
});
map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
map.addControl(new maplibregl.AttributionControl({ compact: true }));
// AttributionControl with compact:true initialises expanded and only collapses
// on the first map drag — force it closed up front.
{
    const attribEl = document.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact');
    if (attribEl) {
        attribEl.classList.remove('maplibregl-compact-show');
        attribEl.removeAttribute('open');
    }
}

const draw = createDraw(map, {
    onComplete: (feature) => {
        state.polygon = feature;
        runRegression();
    }
});

// ── GBIF occurrence density layer ───────────────────────────────────────
// Vector tiles from /v2/map/occurrence/density. The "occurrence" source
// layer carries a `total` count per cell, which drives radius and colour.
const OCC_SRC   = 'gbif-occurrences';
const OCC_LAYER = 'gbif-occurrence-points';
const BASIS_OF_RECORD = [
    'OBSERVATION', 'HUMAN_OBSERVATION', 'MACHINE_OBSERVATION',
    'MATERIAL_SAMPLE', 'PRESERVED_SPECIMEN'
];

function buildOccurrenceTileUrl() {
    const p = new URLSearchParams();
    p.set('srs', 'EPSG:3857');
    BASIS_OF_RECORD.forEach(b => p.append('basisOfRecord', b));
    if (state.higherTaxon) p.set('higherTaxonKey', String(state.higherTaxon.key));
    p.set('minYears', '10');
    if (state.species) p.set('taxonKey', String(state.species.key));
    p.set('year', `${state.yearStart},${state.yearEnd}`);
    return `https://api.gbif.org/v2/map/occurrence/density/{z}/{x}/{y}.mvt?${p.toString()}`;
}

function updateOccurrenceLayer() {
    if (!state.species) return;
    const url = buildOccurrenceTileUrl();
    if (!map.getSource(OCC_SRC)) {
        map.addSource(OCC_SRC, {
            type: 'vector',
            tiles: [url],
            tileSize: 512,
            minzoom: 0,
            maxzoom: 14
        });
        // Sit below mapbox-gl-draw's layers so the polygon overlay (and its
        // vertex / midpoint handles) stay clickable on top of the dots.
        const before = map.getLayer('gl-draw-polygon-fill-inactive.cold') ? 'gl-draw-polygon-fill-inactive.cold' : undefined;
        map.addLayer({
            id: OCC_LAYER,
            type: 'circle',
            source: OCC_SRC,
            'source-layer': 'occurrence',
            paint: {
                'circle-radius': [
                    'interpolate', ['linear'],
                    ['log10', ['max', 1, ['get', 'total']]],
                    0, 1,    // 1
                    2, 1.5,  // 100
                    4, 2.5,  // 10k
                    6, 3.5   // 1M+
                ],
                'circle-color': [
                    'interpolate', ['linear'],
                    ['log10', ['max', 1, ['get', 'total']]],
                    0, '#8383ba',
                    2, '#45459b',
                    4, '#39377a'
                ],
                'circle-stroke-width': 0,
                'circle-opacity': 0.85
            }
        }, before);
    } else {
        map.getSource(OCC_SRC).setTiles([url]);
    }
}

// ── Taxon search ────────────────────────────────────────────────────────
createTaxonSearch({
    root: els.speciesSuggest,
    onSelect: async (item) => {
        if (item.rank === 'KINGDOM') return;
        state.species = item;

        // Build higher-taxon options from the species' classification.
        const higher = Object.entries(item.higherClassificationMap || {})
            .map(([key, name]) => ({ key: parseInt(key, 10), name }))
            .sort((a, b) => a.key - b.key);

        els.higherTaxonSelect.innerHTML = higher
            .map((t, i) => `<option value="${t.key}" data-name="${escapeAttr(t.name)}">${escapeAttr(t.name)}</option>`)
            .join('');

        // Default: 5th-most-specific if available, else most specific.
        const defaultIdx = higher.length >= 5 ? 4 : higher.length - 1;
        const def = higher[defaultIdx];
        if (def) {
            els.higherTaxonSelect.value = def.key;
            state.higherTaxon = def;
        }

        els.higherTaxonPanel.hidden = false;
        els.areaPanel.hidden = false;
        els.timeSlider.hidden = false;
        els.introPanel.hidden = true;
        els.regressionTitle.textContent = `Relative observation trend for "${item.scientificName}"`;
        if (state.higherTaxon) {
            els.countTitle.textContent = `"${state.higherTaxon.name}" observations per year`;
        }

        // Background no-data check.
        try {
            const total = await totalOccurrencesSince1900(item.key);
            if (total === 0) {
                els.noDataWarning.hidden = false;
                els.totalHint.hidden = true;
            } else {
                els.noDataWarning.hidden = true;
                els.totalHint.hidden = false;
                els.totalHint.textContent = `${total.toLocaleString()} georeferenced occurrences since 1900.`;
            }
        } catch (err) {
            console.warn('totalOccurrences failed:', err);
        }

        // Show occurrence density on the map for orientation.
        updateOccurrenceLayer();

        // Auto-start drawing once species + higher taxon are picked.
        startDrawing();
    }
});

els.higherTaxonSelect.addEventListener('change', (e) => {
    const opt = e.target.selectedOptions[0];
    state.higherTaxon = { key: parseInt(opt.value, 10), name: opt.dataset.name };
    els.countTitle.textContent = `"${state.higherTaxon.name}" observations per year`;
    updateOccurrenceLayer();
    if (state.polygon) runRegression();
});

// ── Mode buttons ────────────────────────────────────────────────────────
els.modeDraw.addEventListener('click', startDrawing);
els.modeClear.addEventListener('click', clearArea);

function startDrawing() {
    els.modeDraw.classList.add('is-active');
    clearArea({ keepActive: true });
    draw.start();
}

function clearArea({ keepActive = false } = {}) {
    if (state.inflight) state.inflight.abort();
    state.inflight = null;
    state.polygon = null;
    draw.clear({ silent: true });
    els.resultsPanel.hidden = true;
    els.loader.hidden = true;
    els.mapError.hidden = true;
    if (!keepActive) els.modeDraw.classList.remove('is-active');
}

// ── Year slider ─────────────────────────────────────────────────────────
createYearSlider({
    root: els.timeSlider,
    label: els.timeSliderLabel,
    onChange: (s, e) => {
        state.yearStart = s;
        state.yearEnd = e;
        updateOccurrenceLayer();
        if (state.polygon) runRegression();
    }
});

// ── Regression ──────────────────────────────────────────────────────────
async function runRegression() {
    if (!state.species || !state.higherTaxon || !state.polygon) return;
    if (state.inflight) state.inflight.abort();
    const ctrl = new AbortController();
    state.inflight = ctrl;

    els.loader.hidden = false;
    els.resultsPanel.hidden = true;
    els.mapError.hidden = true;

    try {
        const wkt = polygonToWKT(state.polygon);
        const data = await regression({
            taxonKey: state.species.key,
            higherTaxonKey: state.higherTaxon.key,
            geometryWKT: wkt,
            yearStart: state.yearStart,
            yearEnd: state.yearEnd,
            minYears: 10
        }, ctrl.signal);
        if (ctrl.signal.aborted) return;
        renderResults(data);
    } catch (err) {
        if (err.name === 'AbortError') return;
        console.error(err);
        els.mapError.hidden = false;
        els.mapError.textContent = 'Could not compute regression. Make sure the polygon does not self-intersect.';
    } finally {
        if (state.inflight === ctrl) state.inflight = null;
        els.loader.hidden = true;
    }
}

function renderResults(data) {
    els.resultsPanel.hidden = false;

    // dispose old charts so they re-init at the right size
    if (regChart) regChart.dispose();
    if (cntChart) cntChart.dispose();

    regChart = regressionChart(els.regressionChart, {
        speciesCounts: data.speciesCounts || {},
        groupCounts:   data.groupCounts || {},
        slope: data.slope, intercept: data.intercept,
        yearStart: state.yearStart, yearEnd: state.yearEnd
    });
    cntChart = countChart(els.countChart, {
        groupCounts: data.groupCounts || {},
        yearStart: state.yearStart, yearEnd: state.yearEnd
    });

    const yearsWithData = Object.keys(data.groupCounts || {}).length;
    const fmt = (v) => (v == null || Number.isNaN(v)) ? '–' : (+v).toFixed(5);
    els.stats.innerHTML = [
        ['Slope',                fmt(data.slope)],
        ['Intercept',            fmt(data.intercept)],
        ['SSE',                  fmt(data.SSE)],
        ['Mean square error',    fmt(data.meanSquareError)],
        ['Significance',         fmt(data.significance)],
        ['Slope std. error',     fmt(data.slopeStdErr)],
        ['Years with data',      String(yearsWithData)]
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');

    // table — sorted by year
    const groupCounts   = data.groupCounts   || {};
    const speciesCounts = data.speciesCounts || {};
    const years = Object.keys(groupCounts).map(Number).sort((a, b) => a - b);
    els.dataTableBody.innerHTML = years.map(y =>
        `<tr><td>${y}</td><td>${(groupCounts[y] || 0).toLocaleString()}</td><td>${(speciesCounts[y] || 0).toLocaleString()}</td></tr>`
    ).join('');
}

// Resize charts when the drawer scrolls into view or window resizes.
window.addEventListener('resize', () => {
    if (regChart) regChart.resize();
    if (cntChart) cntChart.resize();
});

// ── helpers ─────────────────────────────────────────────────────────────
function escapeAttr(s) {
    return String(s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
}
