// ============================================================
// MapBiomas Argentina · Glaciers | Script 07-2 — Glacier area by province from the regional series
// ============================================================
//
// DESCRIPTION:
//   Glacier area (km² and ha) per province and year, computed from the
//   regional filtered series (before integration) and summed across regions
//   (a province can intersect several regions).
//
// METHODOLOGY:
//   1. For each region, multiply the glacier mask of every year by the pixel area.
//   2. Sum it over every province with glaciers (reduceRegions).
//   3. Add up the regions that share a province (e.g. Mendoza = 1 + 2).
//   4. Export one row per province and year.
//
// SERIES: SUFIJO_FILTRO = 'F3' measures the series before the reviewer
//   corrections (05-4). The areas of the final national map are those of 07-1.
//
// INPUT:
//   - FILTERS/GLACIER-{SUFIJO_FILTRO}-R{region}-{years}-v2 (05) or
//     RF-EXTENDIDO/... (04-1) if USAR_FILTRADO = false
//   - Province boundaries (name field NOMBRE_CAMPO), study-region raster.
//
// OUTPUT:
//   - Drive/{CARPETA_DRIVE}/glaciares_por_provincia_{prefix}_{years}.csv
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
// ANIO_INICIO / ANIO_FIN and the asset names must match the outputs of
// the step read here.
var TILE_SCALE = 16;
var ANIO_INICIO = 1986;
var ANIO_FIN = 2025;
// 🔁 REPLACE: Google Drive folder where the CSV tables are written.
// Export.table.toDrive is the only export option here (tables, not assets).
var CARPETA_DRIVE = 'GEE_glaciares';

// Which asset to use
var USAR_FILTRADO = true;
var SUFIJO_FILTRO = 'F3';   // F1, F2, F3, etc.

// Argentine provinces with glaciers
var PROVINCIAS_CON_GLACIARES = [
  'Jujuy',
  'Salta',
  'Catamarca',
  'Tucuman',
  'La Rioja',
  'San Juan',
  'Mendoza',
  'Neuquén',
  'Río Negro',
  'Chubut',
  'Santa Cruz',
  'Tierra del Fuego, Antártida e Islas del Atlántico Sur'   // full official name
];

// All regions to process (R5 included)
var REGIONES = [1, 2, 3, 4, 5, 12];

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
// 🔁 REPLACE: Raster version of the study regions: one band whose pixel
// value is the region id (same ids as the vector regions asset).
var pathRegionesRaster = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/RASTER/glacier_regions';
// 🔁 REPLACE: Province boundaries (FeatureCollection). Public alternative:
// ee.FeatureCollection('FAO/GAUL/2015/level1') (name field 'ADM1_NAME').
// Update the province-name field used below if you change the source.
var pathProvincias = 'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/province_boundaries';

// ============================================================
// SECTION 3 — INPUT DATA: PROVINCES
// ============================================================
var provinciasFC = ee.FeatureCollection(pathProvincias);

// Field with the province name
var NOMBRE_CAMPO = 'LEVEL_2';

// Keep only provinces with glaciers
var provinciasFiltradas = provinciasFC.filter(
  ee.Filter.inList(NOMBRE_CAMPO, PROVINCIAS_CON_GLACIARES)
);

// ============================================================
// SECTION 4 — FUNCTION: AREAS BY PROVINCE FOR ONE REGION
// ============================================================
// For a given region, returns a FeatureCollection where each feature is
// (province, year, glacier_m2_in_this_province_and_region)

var calcularAreasRegion = function(regionId) {
  var config = regionConfig[regionId];
  
  // Load asset
  var assetId;
  if (USAR_FILTRADO) {
    assetId = pathFilter + 'GLACIER-' + SUFIJO_FILTRO + '-R' + regionId + '-' +
              ANIO_INICIO + '-' + ANIO_FIN + '-v2';
  } else {
    assetId = pathExtendido + 'GLACIER-EXT-R' + regionId + '-' +
              ANIO_INICIO + '-' + ANIO_FIN + '-v2';
  }
  
  var imgMulti = ee.Image(assetId);
  var regionRaster = ee.Image(pathRegionesRaster).eq(regionId);
  
  // List of bands
  var bandNames = [];
  for (var a = ANIO_INICIO; a <= ANIO_FIN; a++) {
    bandNames.push('classification_' + a);
  }
  
  // Multiband glacier (only inside the region)
  var glaciarMulti = imgMulti.eq(34).updateMask(regionRaster);
  var areaMulti = glaciarMulti.multiply(ee.Image.pixelArea());
  
  // For each province overlapping the region, compute areas
  // reduceRegions returns an FC with one feature per province,
  // and each feature holds the m² of every band (every year)
  var resultados = areaMulti.reduceRegions({
    collection: provinciasFiltradas,
    reducer: ee.Reducer.sum(),
    scale: 30,
    tileScale: TILE_SCALE
  });
  
  // Add region metadata to each feature
  return resultados.map(function(f) {
    return f.set('region_id', regionId)
            .set('region_nombre', config.name);
  });
};

// ============================================================
// SECTION 5 — COMPUTE FOR ALL REGIONS AND MERGE
// ============================================================
var todasLasFCs = REGIONES.map(function(regionId) {
  return calcularAreasRegion(regionId);
});

// Concatenate all FCs (province × region × year = one feature)
var fcUnificada = ee.FeatureCollection(todasLasFCs).flatten();

// ============================================================
// SECTION 6 — CONVERT TO LONG FORMAT: (province, year) and sum regions
// ============================================================
// The current FC has one column per year (classification_1986, ...).
// It must be converted to long format where each row is (province, year, m²).

var bandNamesAll = [];
for (var aa = ANIO_INICIO; aa <= ANIO_FIN; aa++) {
  bandNamesAll.push('classification_' + aa);
}

// For each year, build an FC with (province, year, km²)
var fcsPorAnio = bandNamesAll.map(function(bn) {
  var anio = parseInt(bn.replace('classification_', ''), 10);
  
  // Group by province and sum that band's value across all regions
  // Manual reduce: for each province, sum the field bn
  return ee.FeatureCollection(
    PROVINCIAS_CON_GLACIARES.map(function(nomProv) {
      var fcProv = fcUnificada.filter(ee.Filter.eq(NOMBRE_CAMPO, nomProv));
      var sumaM2 = fcProv.aggregate_sum(bn);
      return ee.Feature(null, {
        provincia: nomProv,
        year: anio,
        km2: ee.Number(sumaM2).divide(1e6),
        hectareas: ee.Number(sumaM2).divide(10000)
      });
    })
  );
});

var fcFinal = ee.FeatureCollection(fcsPorAnio).flatten();

// ============================================================
// SECTION 7 — EXPORT TO DRIVE
// ============================================================
var prefijo = USAR_FILTRADO ? SUFIJO_FILTRO : 'EXT';
var nombreArchivo = 'glaciares_por_provincia_' + prefijo +
                    '_' + ANIO_INICIO + '-' + ANIO_FIN;

Export.table.toDrive({
  collection: fcFinal,
  description: nombreArchivo,
  folder: CARPETA_DRIVE,
  fileNamePrefix: nombreArchivo,
  fileFormat: 'CSV',
  selectors: ['provincia', 'year', 'km2', 'hectareas']
});
