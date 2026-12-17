// ============================================================
// MapBiomas Argentina · Glaciers | Script 06-3 — Region 5 over the national map (final map)
// ============================================================
//
// DESCRIPTION:
//   Pastes the whole classification of region 5 over the national map of
//   06-2. This brings back the South Georgia Islands, which the clip to the
//   country boundary of 06-1 leaves out. The output is the final glacier map.
//
// METHODOLOGY:
//   1. In region 5, the 2025 band takes the map of 2024 (see 06-2).
//   2. Mosaic per year: region 5 wins where it has data; elsewhere the
//      national map stays.
//
// INPUT:
//   - INTEGRATION/GLACIER-ARG-{ANIO_INICIO}-{ANIO_FIN}-{VERSION_IN} (06-2)
//   - FILTERS/GLACIER-FINAL-R5-{ANIO_INICIO}-{ANIO_FIN} (05-4)
//
// OUTPUT:
//   - INTEGRATION/GLACIER-ARG-{ANIO_INICIO}-{ANIO_FIN}-v3 (final map), bands
//     classification_YYYY (34 glacier, 25 non-glacier, 27 not observed).
//
// PREVIOUS STEP: 06-2-overlap_correction.js
// NEXT STEP:     07-statistics/
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================


// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// VERSION_IN must match the output of 06-2. VERSION_OUT is read by 07-1.
var ANIO_INICIO = 1986;
var ANIO_FIN = 2025;
var VERSION_IN = 'v2';
var VERSION_OUT = 'v3';
var EXPORTAR = true;

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// The export region is built in Section 5 from the two input images.
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathIntegrated = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/INTEGRATION/';
var pathFilter     = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/FILTERS/';

// ============================================================
// SECTION 3 — INPUT DATA: NATIONAL MAP (06-2) AND REGION 5 (05-4)
// ============================================================
var imgIntegrado = ee.Image(pathIntegrated + 'GLACIER-ARG-' + ANIO_INICIO + '-' + ANIO_FIN + '-' + VERSION_IN);
var imgR5 = ee.Image(pathFilter + 'GLACIER-FINAL-R5-' + ANIO_INICIO + '-' + ANIO_FIN);

var bandNames = [];
for (var a = ANIO_INICIO; a <= ANIO_FIN; a++) {
  bandNames.push('classification_' + a);
}

// Region 5: the 2025 band takes the map of 2024
var r5_2024 = imgR5.select('classification_2024');
var r5Bandas = bandNames.map(function(bn) {
  if (bn === 'classification_2025') {
    return r5_2024.rename('classification_2025');
  }
  return imgR5.select(bn);
});
var imgR5fix = ee.Image(r5Bandas);

// ============================================================
// SECTION 4 — PASTE REGION 5 OVER THE NATIONAL MAP
// ============================================================
// In mosaic() the last image wins where it has data, so region 5 goes last.
var bandasFinales = bandNames.map(function(bn) {
  var integrado = imgIntegrado.select(bn);
  var r5 = imgR5fix.select(bn);
  return ee.ImageCollection([integrado, r5]).mosaic().rename(bn);
});
var imgFinal = ee.Image(bandasFinales);

// ============================================================
// SECTION 5 — EXPORT
// ============================================================
if (EXPORTAR) {

  var nombreAsset = 'GLACIER-ARG-' + ANIO_INICIO + '-' + ANIO_FIN + '-' + VERSION_OUT;

  // Bounding box of both images, so that the islands are included
  var regionExport = imgIntegrado.geometry().bounds()
    .union(imgR5.geometry().bounds(), 1000);

  var imgExport = imgFinal.toInt8()
    .set('anio_inicio', ANIO_INICIO)
    .set('anio_fin', ANIO_FIN)
    .set('metodo', 'INTEGRACION-NACIONAL-CORREGIDO')
    .set('paso', 'INTEGRADO-CORREGIDO')
    .set('base', 'GLACIER-ARG-' + ANIO_INICIO + '-' + ANIO_FIN + '-' + VERSION_IN)
    .set('correccion', 'Whole R5 pasted over the national map (South Georgia); R5 band 2025 = 2024')
    .set('description', 'National glacier map, final version');

  Export.image.toAsset({
    image: imgExport,
    description: nombreAsset,
    // 🔁 REPLACE: Output asset (folder set in Section 2; keep it consistent
    // with the next step).
    assetId: pathIntegrated + nombreAsset,
    scale: 30,
    pyramidingPolicy: {'.default': 'mode'},
    maxPixels: 1e13,
    // 🔁 REPLACE (via Section 3): export region = extent of both inputs.
    region: regionExport
  });

}
