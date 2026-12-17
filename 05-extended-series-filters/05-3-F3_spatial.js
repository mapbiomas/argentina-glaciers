// ============================================================
// MapBiomas Argentina · Glaciers | Script 05-3 — Filter F3: spatial filter, holes and special zones
// ============================================================
//
// DESCRIPTION:
//   Spatial clean-up of every year of the series, with an exception for
//   special zones (large ice fields) where the spatial filter removes too much.
//
// METHODOLOGY:
//   1. Spatial filter: glacier patches need >= MIN_PIXELS_GLACIAR connected
//      pixels and a bounding box >= MIN_DIM_BBOX; patches that saturate the
//      1024-pixel count pass (ice fields).
//   2. Hole filling: morphological closing (radius RADIO_KERNEL_HUECOS).
//   3. Inside the special zone of the region (zonasEspeciales), use F2 + hole
//      filling only. Not-observed pixels (27) are kept.
//
// INPUT:
//   - FILTERS/GLACIER-F2-R{region}-{ANIO_INICIO}-{ANIO_FIN}-{VERSION_F2_IN} (05-2)
//   - Optional special-zone polygon per region (examples kept for regions 4, 5).
//
// OUTPUT:
//   - FILTERS/GLACIER-F3-R{region}-{ANIO_INICIO}-{ANIO_FIN}-{VERSION_F3_OUT}
//
// PREVIOUS STEP: 05-2-F2_temporal.js
// NEXT STEP:     05-4-reviewer_corrections.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// REGION, ANIO_INICIO, ANIO_FIN and the version suffixes must stay
// consistent across the pipeline (04-1 -> 05-1 -> 05-2 -> 05-3 -> 05-4 -> 06-1).
var REGION =12;        // 1, 2, 3, 4, 5, 12
var ANIO_INICIO = 1986;
var ANIO_FIN = 2025;
var EXPORTAR = true;

// Input F2 version and output F3 version
var VERSION_F2_IN = 'v2';   // which F2 version to read
var VERSION_F3_OUT = 'v2';  // suffix of the exported F3 asset

// Spatial filter parameters
var MIN_PIXELS_GLACIAR = 11;   // minimum number of connected pixels
var MIN_DIM_BBOX = 2;          // minimum bounding box in each dimension

// Hole-filling parameters
var RADIO_KERNEL_HUECOS = 2;   // fills compact holes up to ~5 px

// Classes
var GLACIAR = 34;
var NO_GLACIAR = 25;

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// Asset folders read and written by this step, and the study regions.
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathF2 = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/FILTERS/';
var pathF3 = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/FILTERS/';
// 🔁 REPLACE: Study-region polygons (FeatureCollection) with an integer
// property 'Region' holding the region id used in this script.
// MapBiomas Argentina uses 6 glaciological regions (ids 1, 2, 3, 4, 5, 12).
var pathRegiones = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_regions';

// Study region
var region = ee.FeatureCollection(pathRegiones)
  .filterMetadata('Region', 'equals', REGION);

var regionConfig = {
  1:  { name: 'AD',  center: [-69.5, -25.0] },
  2:  { name: 'Cen', center: [-70.0, -33.0] },
  3:  { name: 'PN',  center: [-71.5, -42.5] },
  4:  { name: 'PS',  center: [-72.5, -49.0] },
  5:  { name: 'TdF', center: [-68.5, -54.5] },
  12: { name: 'DO',  center: [-65.5, -30.0] }
};

var config = regionConfig[REGION];

// --- Special zones (R4 ice field, R5 South Georgia) ---
// 🔁 REPLACE: polygons (ee.Geometry) where the spatial filter must not
// remove glacier (large ice fields, small islands). Use your own zones.
var zonaCampoHielo = ee.Geometry.Polygon(
  [[[-73.70277318751391, -49.493411154460745],
    [-73.64234838282641, -49.73543443192343],
    [-73.76869115626391, -50.180716147679625],
    [-73.61313751100076, -50.49400237524287],
    [-73.41712865626391, -50.69849432591277],
    [-73.35993505706487, -50.79879528199552],
    [-73.15531469573675, -50.8560470210887],
    [-72.80512548675237, -50.71713368324791],
    [-73.21714515561197, -50.27863844450795],
    [-72.89785410471512, -49.114005751701924],
    [-73.51858164377762, -49.020432475195086]]]);

var zonaSandwich = ee.Geometry.Polygon(
  [[[-37.974112885394426, -53.83755793646135],
    [-38.111441986956926, -54.0412678217156],
    [-37.172110932269426, -54.37217839644152],
    [-36.573356049456926, -54.58919322569867],
    [-36.100943940081926, -54.9346573266683],
    [-35.645011322894426, -54.77021655992269],
    [-36.056998627581926, -54.452097132353465],
    [-36.403067963519426, -54.32415235668831],
    [-36.760123627581926, -54.173307097460345],
    [-36.798575776019426, -54.06061691094654],
    [-37.188590424456926, -54.02836342262337]]]);

// Region → special geometry mapping (null = no special zone)
var zonasEspeciales = {
  1: null,
  2: null,
  3: null,
  4: zonaCampoHielo,
  5: zonaSandwich,
  12: null
};

var zonaEspecial = zonasEspeciales[REGION];


// ============================================================
// SECTION 3 — INPUT DATA: F2 SERIES (05-2)
// ============================================================
var assetIdInput = pathF2 + 'GLACIER-F2-R' + REGION + '-' +
                   ANIO_INICIO + '-' + ANIO_FIN + '-' + VERSION_F2_IN;
var imgF2 = ee.Image(assetIdInput);

// List of band names
var bandNames = [];
for (var a = ANIO_INICIO; a <= ANIO_FIN; a++) {
  bandNames.push('classification_' + a);
}

// ============================================================
// SECTION 4 — STEP 1: SPATIAL FILTER
// ============================================================
// connectedPixelCount has a hard cap of 1024. We use that saturation as a
// signal of an "ice field" and let those patches pass unfiltered.
// NoData (27) does NOT enter the connectivity because only eq(GLACIAR) is evaluated.


var aplicarFiltroEspacial = function(stack, bandNames, minPixels, minDim) {
  var bandasFiltradas = bandNames.map(function(bn) {
    var banda = stack.select(bn);
    var glaciar = banda.eq(GLACIAR);

    // Count of connected pixels (saturated at 1024)
    var conteo = glaciar.selfMask().connectedPixelCount(1024, true);

    // The patch is an "ice field": it reached the count cap
    var esCampoHielo = conteo.gte(1024);

    // The patch passes the minimum count
    var pasaConteo = conteo.gte(minPixels);

    // Bounding box ≥ minDim x minDim
    var labeled = glaciar.selfMask().connectedComponents({
      connectedness: ee.Kernel.plus(1),
      maxSize: 1024
    });
    var lonLat = ee.Image.pixelCoordinates('EPSG:3857');
    var x = lonLat.select('x');
    var y = lonLat.select('y');
    var labelBand = labeled.select('labels');
    var stats = x.addBands(y).addBands(labelBand)
      .reduceConnectedComponents({
        reducer: ee.Reducer.minMax(),
        labelBand: 'labels',
        maxSize: 1024
      });
    var widthMeters = stats.select('x_max').subtract(stats.select('x_min'));
    var heightMeters = stats.select('y_max').subtract(stats.select('y_min'));
    var minMeters = (minDim - 1) * 30;
    var pasaBbox = widthMeters.gte(minMeters).and(heightMeters.gte(minMeters));

    // Passes if: (count >= minPixels AND bbox OK)  OR  (is an ice field)
    var pasaTodo = pasaConteo.and(pasaBbox).or(esCampoHielo).unmask(0);

    // Where it was glacier and does NOT pass → NO_GLACIAR (25)
    return banda.where(banda.eq(GLACIAR).and(pasaTodo.not()), NO_GLACIAR);
  });
  return ee.Image(bandasFiltradas).rename(bandNames);
};

var stackEspacial = aplicarFiltroEspacial(imgF2, bandNames, MIN_PIXELS_GLACIAR, MIN_DIM_BBOX);

// ============================================================
// SECTION 5 — STEP 2: HOLE FILLING (morphological closing)
// ============================================================

var aplicarRellenoHuecos = function(stack, bandNames, radioKernel) {
  var bandasFiltradas = bandNames.map(function(bn) {
    var banda = stack.select(bn);
    var glaciar = banda.eq(GLACIAR);

    // Morphological closing: dilation + erosion
    var cerrado = glaciar
      .focal_max(radioKernel, 'circle', 'pixels')
      .focal_min(radioKernel, 'circle', 'pixels');

    // Where the closing says glacier and the band says NO_GLACIAR → GLACIAR
    // (27 is not touched, so NoData is preserved)
    return banda.where(banda.eq(NO_GLACIAR).and(cerrado.eq(1)), GLACIAR);
  });
  return ee.Image(bandasFiltradas).rename(bandNames);
};

var stackHuecos = aplicarRellenoHuecos(stackEspacial, bandNames, RADIO_KERNEL_HUECOS);

// ============================================================
// SECTION 6 — STEP 3: SPECIAL-ZONE CORRECTION
// ============================================================
// For R4 (Ice Field) and R5 (South Georgia): inside the zone the spatial filter
// is too aggressive. We replace with F2 + holes (skipping
// the spatial filter). Outside the zone, the Step 2 result is kept.


var stackFinal;
if (zonaEspecial !== null) {
  // "No spatial filter" version: F2 → holes directly
  var stackSinEspacial = aplicarRellenoHuecos(imgF2, bandNames, RADIO_KERNEL_HUECOS);

  // Binary mask of the special zone (1 inside, 0 outside)
  var mascaraZona = ee.Image.constant(1).clip(zonaEspecial).mask();

  // Where the mask is 1 → use the version without the spatial filter; outside → Step 2
  var bandasCombinadas = bandNames.map(function(bn) {
    var conEspacial = stackHuecos.select(bn);
    var sinEspacial = stackSinEspacial.select(bn);
    return conEspacial.where(mascaraZona.eq(1), sinEspacial);
  });
  stackFinal = ee.Image(bandasCombinadas).rename(bandNames);

} else {
  stackFinal = stackHuecos;
}




// ============================================================
// SECTION 7 — EXPORT
// ============================================================
if (EXPORTAR) {

  var regionBounds = region.geometry().bounds(1000);
  var nombreAsset = 'GLACIER-F3-R' + REGION + '-' +
                    ANIO_INICIO + '-' + ANIO_FIN + '-' + VERSION_F3_OUT;

  var imgExport = stackFinal.toInt8()
    .set('region', REGION)
    .set('region_nombre', config.name)
    .set('anio_inicio', ANIO_INICIO)
    .set('anio_fin', ANIO_FIN)
    .set('metodo', 'F3-ESPACIAL+HUECOS+ZONAS')
    .set('paso', 'F3')
    .set('f2_input', VERSION_F2_IN)
    .set('min_pixels_glaciar', MIN_PIXELS_GLACIAR)
    .set('min_dim_bbox', MIN_DIM_BBOX)
    .set('radio_kernel_huecos', RADIO_KERNEL_HUECOS)
    .set('zona_especial_aplicada', zonaEspecial !== null ? 'si' : 'no')
    .set('description', 'Spatial + morphological holes + special-zone correction R4/R5');

  Export.image.toAsset({
    image: imgExport,
    description: nombreAsset,
    // 🔁 REPLACE: Output asset (folder set in Section 2; keep it
    // consistent with the next step).
    assetId: pathF3 + nombreAsset,
    scale: 30,
    pyramidingPolicy: {'.default': 'mode'},
    maxPixels: 1e13,
    // 🔁 REPLACE (via Section 2): regionBounds = bounding box of your
    // study region (1 km error margin).
    region: regionBounds
  });

}
