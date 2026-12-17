// ============================================================
// MapBiomas Argentina · Glaciers | Script 05-1 — Filter F1: gap fill on the full series
// ============================================================
//
// DESCRIPTION:
//   Fills no-data (0) pixels of the extended series with the previous year;
//   the first year takes the next available year.
//
// METHODOLOGY:
//   1. Load the extended series of one region (04-1).
//   2. First year: where it is 0, take the next year that has data.
//   3. Every other year: where it is 0, take the previous, already filled, year.
//   4. Export the filled series, one band per year.
//
// INPUT:
//   - RF-EXTENDIDO/GLACIER-EXT-R{region}-{ANIO_INICIO}-{ANIO_FIN}-v2 (04-1)
//
// OUTPUT:
//   - FILTERS/GLACIER-F1-R{region}-{ANIO_INICIO}-{ANIO_FIN}-v2
//
// PREVIOUS STEP: 04-1-series_extension.js
// NEXT STEP:     05-2-F2_temporal.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// REGION, ANIO_INICIO, ANIO_FIN and the version suffixes must stay
// consistent across the pipeline (04-1 -> 05-1 -> 05-2 -> 05-3 -> 05-4 -> 06-1).
var REGION = 12;        // 1, 2, 3, 4, 5, 12
var ANIO_INICIO = 1986;
var ANIO_FIN = 2025;
var EXPORTAR = true;

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// Asset folders read and written by this step, and the study regions.
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathExtendido = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/RF-EXTENDIDO/';
var pathF1 = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/FILTERS/';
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


// ============================================================
// SECTION 3 — INPUT DATA: EXTENDED SERIES (04-1)
// ============================================================
var assetIdInput = pathExtendido + 'GLACIER-EXT-R' + REGION + '-' +
                   ANIO_INICIO + '-' + ANIO_FIN + '-v2';
var imgMulti = ee.Image(assetIdInput);

// List of band names
var bandNames = [];
for (var a = ANIO_INICIO; a <= ANIO_FIN; a++) {
  bandNames.push('classification_' + a);
}


// ============================================================
// SECTION 4 — APPLY GAP FILL
// ============================================================
// Same logic as the dry-year filter:
// - First year (1986): filled with the next available year
// - Later years: filled with the previous, already filled, year

var aplicarGapFill = function(stack, bandNames) {
  var bandasRellenadas = [];
  
  for (var i = 0; i < bandNames.length; i++) {
    var bandaActual = stack.select(bandNames[i]);
    var rellenada;
    
    if (i === 0) {
      // First year: filled with the next available year
      rellenada = bandaActual;
      for (var j = 1; j < bandNames.length; j++) {
        var siguiente = stack.select(bandNames[j]);
        rellenada = rellenada.where(rellenada.eq(0).and(siguiente.neq(0)), siguiente);
      }
    } else {
      // Later year: filled with the previous, already filled, year
      var anterior = bandasRellenadas[i - 1];
      rellenada = bandaActual.where(bandaActual.eq(0), anterior);
    }
    
    bandasRellenadas.push(rellenada);
  }
  
  return ee.Image(bandasRellenadas).rename(bandNames);
};

var stackF1 = aplicarGapFill(imgMulti, bandNames);



// ============================================================
// SECTION 5 — EXPORT
// ============================================================
if (EXPORTAR) {
  
  var regionBounds = region.geometry().bounds(1000);
  var nombreAsset = 'GLACIER-F1-R' + REGION + '-' +
                    ANIO_INICIO + '-' + ANIO_FIN + '-v2';
  
  var imgExport = stackF1.toInt8()
    .set('region', REGION)
    .set('region_nombre', config.name)
    .set('anio_inicio', ANIO_INICIO)
    .set('anio_fin', ANIO_FIN)
    .set('metodo', 'F1-GAP-FILL')
    .set('paso', 'F1')
    .set('description', 'Gap fill on the extended 1986-2025 series');
  
  Export.image.toAsset({
    image: imgExport,
    description: nombreAsset,
    // 🔁 REPLACE: Output asset (folder set in Section 2; keep it
    // consistent with the next step).
    assetId: pathF1 + nombreAsset,
    scale: 30,
    pyramidingPolicy: {'.default': 'mode'},
    maxPixels: 1e13,
    // 🔁 REPLACE (via Section 2): regionBounds = bounding box of your
    // study region (1 km error margin).
    region: regionBounds
  });
  
}
