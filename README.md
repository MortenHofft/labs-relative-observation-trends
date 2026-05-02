# GBIF · Relative observation trends

A small, self-contained tool that estimates whether the trend in
GBIF-mediated observations for a species is likely useful for
researchers studying population trends. It does so by **normalising
the species' annual count against the annual count of a higher
taxon** in a user-drawn area, compensating for changes in overall
recording effort.

This is a port of the original Angular 1 tool that lived in
[`gbif/portal16`](https://github.com/gbif/portal16/tree/master/app/views/pages/tools/observationTrends),
rewritten as a static site with no build step.

## How it works

Given a target species (e.g. *Selenia dentaria*) and a higher taxon
(e.g. *Lepidoptera*), the tool divides the number of observations of
the species in each year by the number of observations of the higher
taxon in that year. A linear regression over those ratios across the
selected years gives a *relative observation trend*. A positive slope
means the species is being recorded more often relative to its peer
group; a negative slope means less often.

The maths is computed server-side by the GBIF
[`/v2/map/occurrence/regression`](https://api.gbif.org/v2/map/occurrence/regression)
endpoint; this app just collects inputs and renders the response.

## Stack

* **Vanilla JS** with ES modules, served as plain static files
* [**MapLibre GL**](https://maplibre.org) for the map (vendored in `vendor/`)
* [**Mapbox GL Draw**](https://github.com/mapbox/mapbox-gl-draw) for polygon drawing (vendored)
* [**ECharts**](https://echarts.apache.org) for the two charts (vendored)
* Google Fonts (Bitter, Rubik) loaded from `fonts.googleapis.com`
* Hand-rolled CSS using GBIF brand tokens
* No build step, no package manager, no transpiler

The whole tool is a handful of files. To inspect or tweak it, open the
files directly in your editor — there is nothing to install.

## Running locally

ES modules require a real HTTP origin (they will not load over
`file://`). Any static-file server works:

```bash
# Python (built-in)
python3 -m http.server 8080

# or Node, if you have it
npx --yes http-server -p 8080
```

Then open <http://localhost:8080>.


## Vendored dependencies

For longevity (no reliance on a CDN) the JS/CSS libraries are checked
into `vendor/`:

```
vendor/maplibre-gl.js       MapLibre GL 5.24.0
vendor/maplibre-gl.css
vendor/mapbox-gl-draw.js    Mapbox GL Draw 1.5.0
vendor/mapbox-gl-draw.css
vendor/echarts.min.js       ECharts 5.5.1
```

To refresh them:

```bash
curl -L -o vendor/maplibre-gl.js     https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.js
curl -L -o vendor/maplibre-gl.css    https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.0/dist/maplibre-gl.css
curl -L -o vendor/mapbox-gl-draw.js  https://cdn.jsdelivr.net/npm/@mapbox/mapbox-gl-draw@1.5.0/dist/mapbox-gl-draw.js
curl -L -o vendor/mapbox-gl-draw.css https://cdn.jsdelivr.net/npm/@mapbox/mapbox-gl-draw@1.5.0/dist/mapbox-gl-draw.css
curl -L -o vendor/echarts.min.js     https://cdn.jsdelivr.net/npm/echarts@5.5.1/dist/echarts.min.js
```

## Project layout

```
index.html               Entry point. Loads CSS, vendor libs, and js/app.js
css/styles.css           All styles (no preprocessor)
js/app.js                Orchestrates state, panels, map, charts
js/api.js                GBIF API helpers (suggest, occurrence, regression)
js/taxonSearch.js        Species autocomplete dropdown
js/yearSlider.js         Two-handle year range slider
js/charts.js             ECharts wrappers for the two charts
assets/favicon.svg       Tiny GBIF-coloured favicon
```

## API endpoints used

| Purpose | Endpoint |
|---|---|
| Species autocomplete | `https://api.gbif.org/v1/species/suggest?datasetKey=d7dddbf4-2cf0-4f39-9b2a-bb099caae36c&q=…` |
| Total occurrence count (no-data warning) | `https://api.gbif.org/v1/occurrence/search?taxon_key=…&has_coordinate=true&has_geospatial_issue=false&year=1900,*&limit=0` |
| Regression for an area | `https://api.gbif.org/v2/map/occurrence/regression?geometry=…&taxonKey=…&higherTaxonKey=…&year=…,…&minYears=10` |
| Map raster tiles | `https://tile.gbif.org/3857/omt/{z}/{x}/{y}@1x.png?style=gbif-natural` |

The hexagon vector-tile mode from the original tool is currently
disabled. The "Hexagon" button is present but disabled as a
placeholder for when the
`/v2/map/occurrence/regression/{z}/{x}/{y}.mvt` endpoint comes back
online.

## Limitations

* The polygon is sent to GBIF as WKT; self-intersecting polygons will
  fail server-side. The UI will surface the error.