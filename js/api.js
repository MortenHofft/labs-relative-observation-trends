// GBIF API helpers.
// Endpoints documented at https://www.gbif.org/developer/summary

const BACKBONE_DATASET_KEY = 'd7dddbf4-2cf0-4f39-9b2a-bb099caae36c';
const V1 = 'https://api.gbif.org/v1';
const V2 = 'https://api.gbif.org/v2';

export async function suggestSpecies(query, signal) {
    const url = new URL(V1 + '/species/suggest');
    url.searchParams.set('datasetKey', BACKBONE_DATASET_KEY);
    url.searchParams.set('limit', '10');
    url.searchParams.set('q', query);
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('species suggest failed: ' + res.status);
    return res.json();
}

export async function totalOccurrencesSince1900(taxonKey, signal) {
    const url = new URL(V1 + '/occurrence/search');
    url.searchParams.set('limit', '0');
    url.searchParams.set('taxon_key', taxonKey);
    url.searchParams.set('has_coordinate', 'true');
    url.searchParams.set('has_geospatial_issue', 'false');
    url.searchParams.set('year', '1900,*');
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('occurrence search failed: ' + res.status);
    const json = await res.json();
    return json.count;
}

export async function regression({ taxonKey, higherTaxonKey, geometryWKT, yearStart, yearEnd, minYears = 10 }, signal) {
    const url = new URL(V2 + '/map/occurrence/regression');
    url.searchParams.set('taxonKey', taxonKey);
    url.searchParams.set('higherTaxonKey', higherTaxonKey);
    url.searchParams.set('minYears', String(minYears));
    url.searchParams.set('year', yearStart + ',' + yearEnd);
    url.searchParams.set('geometry', geometryWKT);
    const res = await fetch(url, { signal });
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error('regression failed (' + res.status + '): ' + body.slice(0, 200));
    }
    const data = await res.json();
    // The API can return JSON-encoded strings for the count maps; normalise.
    if (typeof data.speciesCounts === 'string') data.speciesCounts = JSON.parse(data.speciesCounts);
    if (typeof data.groupCounts   === 'string') data.groupCounts   = JSON.parse(data.groupCounts);
    return data;
}
