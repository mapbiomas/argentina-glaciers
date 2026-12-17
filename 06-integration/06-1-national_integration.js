// ============================================================
// MapBiomas Argentina · Glaciers | Script 06-1 — National integration
// ============================================================
//
// DESCRIPTION:
//   Joins the final maps of all regions into a single multiband image (one
//   band per year), clips it to the country boundary and exports it.
//
// METHODOLOGY:
//   1. Load GLACIER-FINAL-R{n} of every region in REGIONES.
//   2. ee.ImageCollection(...).mosaic(): where regions overlap, the LAST
//      region of the list wins. Order REGIONES accordingly.
//   3. Clip to the country boundary and export.
//
// INPUT:
//   - FILTERS/GLACIER-FINAL-R{region}-{ANIO_INICIO}-{ANIO_FIN} (05-4)
//   - Country boundary.
//
// OUTPUT:
//   - INTEGRATION/GLACIER-ARG-{ANIO_INICIO}-{ANIO_FIN}
//     bands classification_YYYY (34 glacier, 25 non-glacier, 27 not observed).
//
// PREVIOUS STEP: 05-4-reviewer_corrections.js
// NEXT STEP:     06-2-overlap_correction.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// ANIO_INICIO / ANIO_FIN must match the 05-x outputs. VERSION_REMAP_IN is only
// stored as image metadata.
var ANIO_INICIO = 1986;
var ANIO_FIN = 2025;

var VERSION_REMAP_IN = 'v1';   // version of the input F3-REMAP
var EXPORTAR = true;

var REGIONES = [1, 2, 3, 4, 5, 12];

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// Boundaries of the study area and asset folders read by this step.
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathFilter     = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/FILTERS/';
var pathIntegrated = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/INTEGRATION/';
// 🔁 REPLACE: Country boundary (FeatureCollection). Public alternative:
// ee.FeatureCollection('FAO/GAUL/2015/level0')
//   .filter(ee.Filter.eq('ADM0_NAME', 'Argentina'))
var pathPais       = 'projects/YOUR-PROJECT/assets/ANCILLARY_DATA/country_boundary';

// ============================================================
// SECTION 3 — INPUT DATA: FINAL REGIONAL SERIES (05-4)
// ============================================================
var cargarRemap = function(region) {
  return ee.Image(pathFilter + 'GLACIER-FINAL-R' + region + '-' +
                  ANIO_INICIO + '-' + ANIO_FIN);
};

var bandNames = [];
for (var a = ANIO_INICIO; a <= ANIO_FIN; a++) {
  bandNames.push('classification_' + a);
}


// ImageCollection with the 6 regions; simple mosaic() (the last one wins)
var imgsRegionales = REGIONES.map(function(r) {
  return cargarRemap(r).select(bandNames);
});
var mosaicoNacional = ee.ImageCollection(imgsRegionales).mosaic();

// ============================================================
// SECTION 4 — CLIP TO THE POLITICAL BOUNDARY OF ARGENTINA
// ============================================================
var argentina = ee.FeatureCollection(pathPais);
var argGeom = argentina.geometry();

var nacionalRecortado = mosaicoNacional.clip(argGeom);


// ============================================================
// SECTION 5 — EXPORT
// ============================================================
if (EXPORTAR) {

  var nombreAsset = 'GLACIER-ARG-' + ANIO_INICIO + '-' + ANIO_FIN;

  var imgExport = nacionalRecortado.toInt8()
    .set('anio_inicio', ANIO_INICIO)
    .set('anio_fin', ANIO_FIN)
    .set('metodo', 'INTEGRACION-NACIONAL-F3-REMAP')
    .set('paso', 'INTEGRADO')
    .set('regiones', REGIONES.join(','))
    .set('remap_input', VERSION_REMAP_IN)
    .set('recorte', 'ARG-Political_Level_1-Pais')
    .set('description', 'National integration');

  Export.image.toAsset({
    image: imgExport,
    description: nombreAsset,
    // 🔁 REPLACE: Output asset (folder set in Section 2; keep it consistent
    // with the next step).
    assetId: pathIntegrated + nombreAsset,
    scale: 30,
    pyramidingPolicy: {'.default': 'mode'},
    maxPixels: 1e13,
    // 🔁 REPLACE (via Section 2): export region = your study area.
    region: argGeom.bounds()
  });

}
