// ============================================================
// MapBiomas Argentina · Glaciers | Script 07-3 — Glacier area of the dry years of one region
// ============================================================
//
// DESCRIPTION:
//   Glacier area (km² and ha) of each filtered dry year of one region,
//   inside the country boundary. Useful to check step 03 before extending.
//
// METHODOLOGY:
//   1. Mask the glacier class of each dry year to the region and the country.
//   2. Sum the pixel area over the region (one reduceRegion per year).
//   3. Export one CSV per sequence, with one row per dry year.
//
// INPUT:
//   - RF-FILTRADO/GLACIER-FILT-R{region}-{year}-{sequence} (03)
//   - Study regions (vector + raster), country boundary.
//
// OUTPUT:
//   - Drive/{CARPETA_DRIVE}/glaciares_R{region}_{name}_{sequence}.csv
//
// PREVIOUS STEP: 03-1-dry_year_filters.js
// NEXT STEP:     none
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// The region and sequence must match the 03 outputs.
// change only this line per run
var REGION_A_CALCULAR = 12;   // 1, 2, 3, 4, 5 or 12

// 🔁 REPLACE: Google Drive folder where the CSV tables are written.
// Export.table.toDrive is the only export option here (tables, not assets).
var CARPETA_DRIVE = 'GEE_glaciares';

// --- Regional configuration ---
var regionConfig = {
  1: { name: 'AD',  years: [1986, 2001, 2004, 2008, 2014, 2020, 2024] },
  2: { name: 'Cen', years: [1986, 1999, 2005, 2010, 2015, 2019, 2024] },
  3: { name: 'PN',  years: [1986, 1999, 2005, 2009, 2014, 2021, 2024] },
  4: { name: 'PS',  years: [1998, 2007, 2012, 2016, 2021] },
  5: { name: 'TdF', years: [2004, 2017] },
  12:{ name: 'DO',  years: [1986, 1991, 1996, 2000, 2005, 2010, 2015, 2019, 2024] }
};

var SECUENCIAS = ['v3'];

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// Boundaries of the study area and asset folders read by this step.
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathFiltrado = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/RF-FILTRADO/';
// 🔁 REPLACE: Study-region polygons (FeatureCollection) with an integer
// property 'Region' holding the region id used in this script.
// MapBiomas Argentina uses 6 glaciological regions (ids 1, 2, 3, 4, 5, 12).
var pathRegiones = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_regions';
// 🔁 REPLACE: Raster version of the study regions: one band whose pixel
// value is the region id (same ids as the vector regions asset).
var pathRegionesRaster = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/RASTER/glacier_regions';
// 🔁 REPLACE: Country boundary (FeatureCollection). Public alternative:
// ee.FeatureCollection('FAO/GAUL/2015/level0')
//   .filter(ee.Filter.eq('ADM0_NAME', 'Argentina'))
var pathPaisArg = 'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/country_boundary';

// ============================================================
// SECTION 3 — INPUT DATA: LOAD FUNCTION (FILTERED DRY YEARS, 03)
// ============================================================
var cargarFiltradoFinal = function(region, anio, secuencia) {
  var assetId = pathFiltrado + 'GLACIER-FILT-R' + region + '-' + anio + '-' + secuencia;
  return ee.Image(assetId).rename('classification');
};

// ============================================================
// SECTION 4 — MASKS
// ============================================================
var paisArg = ee.FeatureCollection(pathPaisArg);
var mascaraArg = ee.Image.constant(1).clip(paisArg).mask();

var regionId = REGION_A_CALCULAR;
var config = regionConfig[regionId];

if (!config) {
  // Unknown region id: nothing is computed.
} else {
  
  var regionFC = ee.FeatureCollection(pathRegiones)
    .filterMetadata('Region', 'equals', regionId);
  var regionGeom = regionFC.geometry();
  var regionRaster = ee.Image(pathRegionesRaster).eq(regionId);
  
  // ============================================================
  // SECTION 5 — AREA PER DRY YEAR AND EXPORT (one CSV task per sequence)
  // ============================================================
  SECUENCIAS.forEach(function(secuencia) {
    
    var features = config.years.map(function(anio) {
      var img = cargarFiltradoFinal(regionId, anio, secuencia);
      var glaciar = img.eq(34)
        .updateMask(regionRaster)
        .updateMask(mascaraArg);
      var areaM2 = glaciar.multiply(ee.Image.pixelArea()).reduceRegion({
        reducer: ee.Reducer.sum(),
        geometry: regionGeom,
        scale: 30,
        maxPixels: 1e13,
        tileScale: 4
      }).get('classification');
      var areaKm2 = ee.Number(areaM2).divide(1e6);
      var areaHa = ee.Number(areaM2).divide(10000);
      
      return ee.Feature(null, {
        region_id: regionId,
        region_nombre: config.name,
        secuencia: secuencia,
        year: anio,
        km2: areaKm2,
        hectareas: areaHa
      });
    });
    
    var fc = ee.FeatureCollection(features);
    var nombreArchivo = 'glaciares_R' + regionId + '_' + config.name + '_' + secuencia;
    
    Export.table.toDrive({
      collection: fc,
      description: nombreArchivo,
      folder: CARPETA_DRIVE,
      fileNamePrefix: nombreArchivo,
      fileFormat: 'CSV',
      selectors: ['region_id', 'region_nombre', 'secuencia', 'year', 'km2', 'hectareas']
    });
    
  });
  
}
