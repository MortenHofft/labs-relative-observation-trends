// Thin wrapper around @mapbox/mapbox-gl-draw, exposing the same
// `createDraw` / `polygonToWKT` API the rest of the app already uses.
// MapboxDraw is loaded as a UMD global by index.html.

// Inlined equivalent of the @mapbox/mapbox-gl-draw-static-mode package
// (CommonJS-only, six lines — not loadable directly in a build-less site).
// Registered as the `static` mode so we can park the control in a
// non-interactive state when the user isn't actively drawing or editing.
const StaticMode = {
    onSetup() {
        this.setActionableState();
        return {};
    },
    toDisplayFeatures(state, geojson, display) {
        display(geojson);
    }
};
MapboxDraw.modes.static = StaticMode;

const C = '#ec9b3b';

// Default mapbox-gl-draw styles, recoloured to the GBIF orange theme.
// Mirrors the layer-id and filter conventions of the library's built-in
// styles so hit-testing behaves exactly as documented.
const drawStyles = [
    { id: 'gl-draw-polygon-fill-inactive', type: 'fill',
      filter: ['all', ['==', 'active', 'false'], ['==', '$type', 'Polygon'], ['!=', 'mode', 'static']],
      paint: { 'fill-color': C, 'fill-outline-color': C, 'fill-opacity': 0.18 } },
    { id: 'gl-draw-polygon-fill-active', type: 'fill',
      filter: ['all', ['==', 'active', 'true'], ['==', '$type', 'Polygon']],
      paint: { 'fill-color': C, 'fill-outline-color': C, 'fill-opacity': 0.18 } },
    { id: 'gl-draw-polygon-midpoint', type: 'circle',
      filter: ['all', ['==', '$type', 'Point'], ['==', 'meta', 'midpoint']],
      paint: { 'circle-radius': 4, 'circle-color': '#fff', 'circle-stroke-color': C, 'circle-stroke-width': 1.5, 'circle-opacity': 0.85 } },
    { id: 'gl-draw-polygon-stroke-inactive', type: 'line',
      filter: ['all', ['==', 'active', 'false'], ['==', '$type', 'Polygon'], ['!=', 'mode', 'static']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': C, 'line-width': 2 } },
    { id: 'gl-draw-polygon-stroke-active', type: 'line',
      filter: ['all', ['==', 'active', 'true'], ['==', '$type', 'Polygon']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': C, 'line-dasharray': [2, 2], 'line-width': 2 } },
    { id: 'gl-draw-line-inactive', type: 'line',
      filter: ['all', ['==', 'active', 'false'], ['==', '$type', 'LineString'], ['!=', 'mode', 'static']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': C, 'line-width': 2 } },
    { id: 'gl-draw-line-active', type: 'line',
      filter: ['all', ['==', '$type', 'LineString'], ['==', 'active', 'true']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': C, 'line-dasharray': [2, 2], 'line-width': 2 } },
    { id: 'gl-draw-polygon-and-line-vertex-stroke-inactive', type: 'circle',
      filter: ['all', ['==', 'meta', 'vertex'], ['==', '$type', 'Point'], ['!=', 'mode', 'static']],
      paint: { 'circle-radius': 5, 'circle-color': '#fff' } },
    { id: 'gl-draw-polygon-and-line-vertex-inactive', type: 'circle',
      filter: ['all', ['==', 'meta', 'vertex'], ['==', '$type', 'Point'], ['!=', 'mode', 'static']],
      paint: { 'circle-radius': 3, 'circle-color': C } },
    { id: 'gl-draw-point-point-stroke-inactive', type: 'circle',
      filter: ['all', ['==', 'active', 'false'], ['==', '$type', 'Point'], ['==', 'meta', 'feature'], ['!=', 'mode', 'static']],
      paint: { 'circle-radius': 5, 'circle-opacity': 1, 'circle-color': '#fff' } },
    { id: 'gl-draw-point-inactive', type: 'circle',
      filter: ['all', ['==', 'active', 'false'], ['==', '$type', 'Point'], ['==', 'meta', 'feature'], ['!=', 'mode', 'static']],
      paint: { 'circle-radius': 3, 'circle-color': C } },
    { id: 'gl-draw-point-stroke-active', type: 'circle',
      filter: ['all', ['==', '$type', 'Point'], ['==', 'active', 'true'], ['!=', 'meta', 'midpoint']],
      paint: { 'circle-radius': 7, 'circle-color': '#fff' } },
    { id: 'gl-draw-point-active', type: 'circle',
      filter: ['all', ['==', '$type', 'Point'], ['!=', 'meta', 'midpoint'], ['==', 'active', 'true']],
      paint: { 'circle-radius': 5, 'circle-color': C } },
    { id: 'gl-draw-polygon-fill-static', type: 'fill',
      filter: ['all', ['==', 'mode', 'static'], ['==', '$type', 'Polygon']],
      paint: { 'fill-color': C, 'fill-outline-color': C, 'fill-opacity': 0.18 } },
    { id: 'gl-draw-polygon-stroke-static', type: 'line',
      filter: ['all', ['==', 'mode', 'static'], ['==', '$type', 'Polygon']],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': C, 'line-width': 2 } }
];

export function createDraw(map, { onComplete, onClear } = {}) {
    const draw = new MapboxDraw({
        displayControlsDefault: false,
        controls: {},
        modes: { ...MapboxDraw.modes, static: StaticMode },
        styles: drawStyles
    });
    map.addControl(draw);

    function getPolygon() {
        return draw.getAll().features.find(f => f.geometry.type === 'Polygon') || null;
    }

    function emit() {
        const f = getPolygon();
        if (f && onComplete) onComplete(f);
    }

    map.on('draw.create', (e) => {
        // Drop into edit mode so vertices and midpoints are immediately
        // draggable. Wrapping in a microtask avoids a known issue where
        // changeMode straight from the create handler is dropped.
        const f = e.features && e.features[0];
        if (f) setTimeout(() => draw.changeMode('direct_select', { featureId: f.id }), 0);
        emit();
    });
    map.on('draw.update', emit);
    map.on('draw.delete', () => {
        if (onClear) onClear();
    });

    // Park the control in static mode until the user explicitly starts
    // drawing — this prevents accidental selections of the existing polygon.
    map.on('load', () => draw.changeMode('static'));

    return {
        start() {
            draw.deleteAll();
            draw.changeMode('draw_polygon');
        },
        clear({ silent = false } = {}) {
            draw.deleteAll();
            draw.changeMode('static');
            if (!silent && onClear) onClear();
        },
        getFeature() {
            return getPolygon();
        }
    };
}

// GeoJSON polygon → WKT, with longitude-first order to match GBIF.
export function polygonToWKT(feature) {
    if (!feature || feature.geometry.type !== 'Polygon') return null;
    const ring = ensureCounterClockwise(feature.geometry.coordinates[0]);
    const coords = ring.map(([lng, lat]) => `${lng} ${lat}`).join(', ');
    return `POLYGON((${coords}))`;
}

// GBIF rejects polygons whose outer ring is clockwise (RFC 7946 requires
// counter-clockwise). Users naturally draw either way, so detect winding
// from the signed area and reverse when needed. With the trapezoidal
// shoelace `(x2 - x1) * (y2 + y1)`, a positive sum on a north-up map
// means the ring is clockwise.
function ensureCounterClockwise(ring) {
    let sum = 0;
    for (let i = 0; i < ring.length - 1; i++) {
        const [x1, y1] = ring[i];
        const [x2, y2] = ring[i + 1];
        sum += (x2 - x1) * (y2 + y1);
    }
    return sum > 0 ? ring.slice().reverse() : ring;
}
