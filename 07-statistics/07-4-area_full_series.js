// ============================================================
// MapBiomas Argentina · Glaciers | Script 07-4 — Glacier area of the full series of one region
// ============================================================
//
// DESCRIPTION:
//   Glacier area (km² and ha) per year for one region, with a flag for dry
//   years. A single reduceRegion over all bands (efficient).
//
// METHODOLOGY:
//   1. Mask the glacier class of every year to the region and the country.
//   2. Multiply by the pixel area and sum all the bands in one reduceRegion.
//   3. Export one row per year, flagging the dry years.
//
// SERIES: SUFIJO_FILTRO = 'F3' measures the series before the reviewer
//   corrections (05-4). The areas of the final national map are those of 07-1.
//
// INPUT:
//   - FILTERS/GLACIER-{SUFIJO_FILTRO}-R{region}-{years}-v2 (05) or
//     RF-EXTENDIDO/... (04-1) if USAR_FILTRADO = false
//   - Study regions (vector + raster), country boundary.
//
// OUTPUT:
//   - Drive/{CARPETA_DRIVE}/new_glaciares_{prefix}_R{region}_{name}_{years}.csv
//
// PREVIOUS STEP: 05-3-F3_spatial.js
// NEXT STEP:     none
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// The region and years must match the 05-x outputs.
var REGION_A_CALCULAR = 2;     // 1, 2, 3, 4, 5 or 12
var TILE_SCALE = 16;
 
var ANIO_INICIO = 1986;
var ANIO_FIN = 2025;
// 🔁 REPLACE: Google Drive folder where the CSV tables are written.
// Export.table.toDrive is the only export option here (tables, not assets).
var CARPETA_DRIVE = 'GEE_glaciares';

// Which asset to use
var USAR_FILTRADO = true;      // true = filtered (F1/F2/F3), false = extended, unfiltered
var SUFIJO_FILTRO = 'F3';      // F1, F2, F3, etc. (only used if USAR_FILTRADO=true)

// --- Regional configuration ---
var regionConfig = {
  1:  { name: 'AD',  aniosSecos: [1986, 2001, 2004, 2008, 2014, 2020, 2024] },
  2:  { name: 'Cen', aniosSecos: [1986, 1999, 2005, 2010, 2015, 2019, 2024] },
  3:  { name: 'PN',  aniosSecos: [1986, 1999, 2005, 2009, 2014, 2021, 2024] },
  4:  { name: 'PS',  aniosSecos: [1998, 2007, 2012, 2016, 2021] },
  5:  { name: 'TdF', aniosSecos: [2004, 2017] },
  12: { name: 'DO',  aniosSecos: [1986, 1991, 1996, 2000, 2005, 2010, 2015, 2019, 2024] }
};

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// Boundaries of the study area and asset folders read by this step.
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathExtendido = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/RF-EXTENDIDO/';
var pathFilter = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/FILTERS/';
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
// SECTION 3 — INPUT DATA: PREPARATION
// ============================================================
var regionId = REGION_A_CALCULAR;
var config = regionConfig[regionId];

if (!config) {
  // Unknown region id: nothing is computed.
} else {
  
  // Build assetId according to the configuration
  var assetId;
  if (USAR_FILTRADO) {
    assetId = pathFilter + 'GLACIER-' + SUFIJO_FILTRO + '-R' + regionId + '-' +
              ANIO_INICIO + '-' + ANIO_FIN + '-v2';
  } else {
    assetId = pathExtendido + 'GLACIER-EXT-R' + regionId + '-' +
              ANIO_INICIO + '-' + ANIO_FIN + '-v2';
  }
  
  var imgMulti = ee.Image(assetId);
  
  // Masks
  var paisArg = ee.FeatureCollection(pathPaisArg);
  var mascaraArg = ee.Image.constant(1).clip(paisArg).mask();
  
  var regionFC = ee.FeatureCollection(pathRegiones)
    .filterMetadata('Region', 'equals', regionId);
  var regionGeom = regionFC.geometry();
  var regionRaster = ee.Image(pathRegionesRaster).eq(regionId);
  
  // ============================================================
  // SECTION 4 — GLACIER AREA PER YEAR
  // ============================================================
  // Key idea: build ONE multiband image with the area per pixel per year
  // and run ONE reduceRegion.
  
  // List of band names
  var bandNames = [];
  for (var a = ANIO_INICIO; a <= ANIO_FIN; a++) {
    bandNames.push('classification_' + a);
  }
  
  // Step 1: glacier mask (1 if glacier, 0 otherwise) per band
  // imgMulti.eq(34) works on ALL bands at once
  var glaciarMulti = imgMulti.eq(34)
    .updateMask(regionRaster)
    .updateMask(mascaraArg);
  
  // Step 2: multiply by pixel area (m²)
  // The result is a multiband image where each band holds m² of glacier
  var areaMulti = glaciarMulti.multiply(ee.Image.pixelArea());
  
  // Step 3: ONE reduceRegion that returns a dictionary with
  // {classification_1986: m², classification_1987: m², ..., classification_2025: m²}
  var dictAreas = areaMulti.reduceRegion({
    reducer: ee.Reducer.sum(),
    geometry: regionGeom,
    scale: 30,
    maxPixels: 1e13,
    tileScale: TILE_SCALE
  });


  // ============================================================
  // SECTION 5 — TABLE: ONE FEATURE PER YEAR
  // ============================================================
  var features = bandNames.map(function(bn) {
    var anio = parseInt(bn.replace('classification_', ''), 10);
    var areaM2 = ee.Number(dictAreas.get(bn));
    var esSeco = (config.aniosSecos.indexOf(anio) !== -1) ? 1 : 0;
    
    return ee.Feature(null, {
      region_id: regionId,
      region_nombre: config.name,
      year: anio,
      km2: areaM2.divide(1e6),
      hectareas: areaM2.divide(10000),
      es_seco: esSeco
    });
  });
  
  var fc = ee.FeatureCollection(features);
  
  // ============================================================
  // SECTION 6 — EXPORT TO DRIVE (CSV)
  // ============================================================
  var prefijo = USAR_FILTRADO ? SUFIJO_FILTRO : 'EXT';
  var nombreArchivo = 'new_glaciares_' + prefijo + '_R' + regionId + '_' +
                      config.name + '_' + ANIO_INICIO + '-' + ANIO_FIN;
  
  Export.table.toDrive({
    collection: fc,
    description: nombreArchivo,
    folder: CARPETA_DRIVE,
    fileNamePrefix: nombreArchivo,
    fileFormat: 'CSV',
    selectors: ['region_id', 'region_nombre', 'year', 'km2', 'hectareas', 'es_seco']
  });
  
}
