// ============================================================
// MapBiomas Argentina · Glaciers | Script 07-1 — Glacier area by country, region and province
// ============================================================
//
// DESCRIPTION:
//   Glacier area (hectares) per year from the integrated national map, at
//   three levels: country, region and province. One CSV per level to Drive.
//
// METHODOLOGY:
//   1. Multiply the glacier mask of every year by the pixel area (one
//      multiband image, in hectares).
//   2. Country: one reduceRegion over the country boundary.
//   3. Region: reduceRegions over the study regions.
//   4. Province: reduceRegions over the provinces.
//
// INPUT:
//   - INTEGRATION/GLACIER-ARG-{ANIO_INICIO}-{ANIO_FIN}-v3 (06-3)
//   - Country and province boundaries (province name field: 'NAM'),
//     study regions (field 'Region').
//
// OUTPUT:
//   - Drive/{CARPETA_DRIVE}/glaciares_{PAIS|REGION|PROVINCIA}_{years}.csv
//
// PREVIOUS STEP: 06-3-region5_south_georgia.js
// NEXT STEP:     none
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// ANIO_INICIO / ANIO_FIN and the asset names must match the outputs of
// the step read here.
var ANIO_INICIO = 1986;
var ANIO_FIN = 2025;
var GLACIAR = 34;
var TILE_SCALE = 16;
// 🔁 REPLACE: Google Drive folder where the CSV tables are written.
// Export.table.toDrive is the only export option here (tables, not assets).
var CARPETA_DRIVE = 'GEE_glaciares';

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// Boundaries of the study area and asset folders read by this step.
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathIntegrated = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/INTEGRATION/';
// 🔁 REPLACE: Country boundary (FeatureCollection). Public alternative:
// ee.FeatureCollection('FAO/GAUL/2015/level0')
//   .filter(ee.Filter.eq('ADM0_NAME', 'Argentina'))
var pathPais       = 'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/country_boundary';
// 🔁 REPLACE: Province boundaries (FeatureCollection). Public alternative:
// ee.FeatureCollection('FAO/GAUL/2015/level1') (name field 'ADM1_NAME').
// Update the province-name field used below if you change the source.
var pathProvincias = 'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/province_boundaries';
// 🔁 REPLACE: Study-region polygons (FeatureCollection) with an integer
// property 'Region' holding the region id used in this script.
// MapBiomas Argentina uses 6 glaciological regions (ids 1, 2, 3, 4, 5, 12).
var pathRegiones   = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_regions';

// ============================================================
// SECTION 3 — INPUT DATA: NATIONAL MAP (06-3) AND BOUNDARIES
// ============================================================
var assetId = pathIntegrated + 'GLACIER-ARG-' + ANIO_INICIO + '-' + ANIO_FIN + '-v3';
var imgMulti = ee.Image(assetId);

var paisArg    = ee.FeatureCollection(pathPais);
var provincias = ee.FeatureCollection(pathProvincias);
var regiones   = ee.FeatureCollection(pathRegiones);


// List of band names
var bandNames = [];
for (var a = ANIO_INICIO; a <= ANIO_FIN; a++) {
  bandNames.push('classification_' + a);
}

// ============================================================
// SECTION 4 — GLACIER AREA IMAGE PER YEAR (multiband, in hectares)
// ============================================================
// eq(34) on all bands → 1 where glacier. × pixelArea (m²) / 10000 → ha
var areaGlaciarHa = imgMulti.eq(GLACIAR)
  .multiply(ee.Image.pixelArea())
  .divide(10000);

// ============================================================
// SECTION 5 — LEVEL 1: COUNTRY
// ============================================================

var dictPais = areaGlaciarHa.reduceRegion({
  reducer: ee.Reducer.sum(),
  geometry: paisArg.geometry(),
  scale: 30,
  maxPixels: 1e13,
  tileScale: TILE_SCALE
});

// One feature per year
var featuresPais = bandNames.map(function(bn) {
  var anio = parseInt(bn.replace('classification_', ''), 10);
  return ee.Feature(null, {
    nivel: 'pais',
    unidad: 'Argentina',
    year: anio,
    hectareas: ee.Number(dictPais.get(bn))
  });
});
var fcPais = ee.FeatureCollection(featuresPais);

Export.table.toDrive({
  collection: fcPais,
  description: 'glaciares_PAIS_' + ANIO_INICIO + '-' + ANIO_FIN,
  folder: CARPETA_DRIVE,
  fileNamePrefix: 'glaciares_PAIS_' + ANIO_INICIO + '-' + ANIO_FIN,
  fileFormat: 'CSV',
  selectors: ['nivel', 'unidad', 'year', 'hectareas']
});

// ============================================================
// SECTION 6 — LEVEL 2: REGION (reduceRegions over the 6 regions)
// ============================================================

// reduceRegions returns each region with one property per band (the band
// name becomes the property holding the area value)
var regionesConAreas = areaGlaciarHa.reduceRegions({
  collection: regiones,
  reducer: ee.Reducer.sum(),
  scale: 30,
  tileScale: TILE_SCALE
});

// Reshape to long format: one feature per (region × year)
var featuresRegion = regionesConAreas.map(function(feat) {
  var regionId = feat.get('Region');
  var perAnio = bandNames.map(function(bn) {
    var anio = parseInt(bn.replace('classification_', ''), 10);
    return ee.Feature(null, {
      nivel: 'region',
      region_id: regionId,
      year: anio,
      hectareas: feat.get(bn)
    });
  });
  return ee.FeatureCollection(perAnio);
}).flatten();

Export.table.toDrive({
  collection: featuresRegion,
  description: 'glaciares_REGION_' + ANIO_INICIO + '-' + ANIO_FIN,
  folder: CARPETA_DRIVE,
  fileNamePrefix: 'glaciares_REGION_' + ANIO_INICIO + '-' + ANIO_FIN,
  fileFormat: 'CSV',
  selectors: ['nivel', 'region_id', 'year', 'hectareas']
});

// ============================================================
// SECTION 7 — LEVEL 3: PROVINCE (reduceRegions over all provinces)
// ============================================================

var provinciasConAreas = areaGlaciarHa.reduceRegions({
  collection: provincias,
  reducer: ee.Reducer.sum(),
  scale: 30,
  tileScale: TILE_SCALE
});

// Reshape to long format: one feature per (province × year)
// The province name is in the field 'NAM'
var featuresProvincia = provinciasConAreas.map(function(feat) {
  var nombreProv = feat.get('NAM');
  var perAnio = bandNames.map(function(bn) {
    var anio = parseInt(bn.replace('classification_', ''), 10);
    return ee.Feature(null, {
      nivel: 'provincia',
      provincia: nombreProv,
      year: anio,
      hectareas: feat.get(bn)
    });
  });
  return ee.FeatureCollection(perAnio);
}).flatten();

Export.table.toDrive({
  collection: featuresProvincia,
  description: 'glaciares_PROVINCIA_' + ANIO_INICIO + '-' + ANIO_FIN,
  folder: CARPETA_DRIVE,
  fileNamePrefix: 'glaciares_PROVINCIA_' + ANIO_INICIO + '-' + ANIO_FIN,
  fileFormat: 'CSV',
  selectors: ['nivel', 'provincia', 'year', 'hectareas']
});
