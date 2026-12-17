// ============================================================
// MapBiomas Argentina · Glaciers | Script 05-4 — Manual corrections by reviewers
// ============================================================
//
// DESCRIPTION:
//   Applies the corrections that reviewers draw over the F3 series of one
//   region. Each correction is a geometry whose NAME encodes the action.
//
// NAMING OF THE GEOMETRIES:
//   reemplazar_BAD_x_GOOD          inside the polygon, year BAD is replaced by
//                                  year GOOD (all classes)
//   reemplazar_del_INI_al_FIN_x_GOOD  every year INI..FIN is replaced by GOOD
//   remapear_glaciar               the whole series becomes glacier (34)
//   remapear_noglaciar             the whole series becomes non-glacier (25)
//   obs_...                        note only, no change
//
// METHODOLOGY:
//   1. Draw the geometries and list them in CORRECCIONES (name as a string,
//      because GEE does not expose variable names at runtime).
//   2. Corrections are applied in the order of the list.
//
// INPUT:
//   - FILTERS/GLACIER-F3-R{region}-{ANIO_INICIO}-{ANIO_FIN}-{VERSION_F3_IN} (05-3)
//   - Your correction geometries (none included).
//
// OUTPUT:
//   - FILTERS/GLACIER-FINAL-R{region}-{ANIO_INICIO}-{ANIO_FIN}
//
// PREVIOUS STEP: 05-3-F3_spatial.js
// NEXT STEP:     06-1-national_integration.js (once every region is done)
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// REGION, ANIO_INICIO, ANIO_FIN and the version suffixes must stay
// consistent across the pipeline (04-1 -> 05-1 -> 05-2 -> 05-3 -> 05-4 -> 06-1).
var REGION = 5;              // 1, 2, 3, 4, 5, 12
var ANIO_INICIO = 1986;
var ANIO_FIN = 2025;
var VERSION_F3_IN = 'v2';    // version of the input F3
var EXPORTAR = true;

var GLACIAR = 34;
var NO_GLACIAR = 25;

// --- Correction geometries ---
// 🔁 REPLACE: draw your own correction polygons (Geometry Imports) and
// list them in CORRECCIONES. None are included in this repository.
// Paste the Geometry Imports above the code (as usual in GEE) and then
// load them in this list. 'nombre' must match EXACTLY the name
// of the import (repeated as a string, because GEE does not expose the
// variable name at runtime).
//
//
var CORRECCIONES = [
  // Examples (draw the geometry with that name and uncomment the line):
  // { nombre: 'reemplazar_2003_x_2004',             geom: reemplazar_2003_x_2004 },
  // { nombre: 'reemplazar_del_1986_al_2006_x_2007', geom: reemplazar_del_1986_al_2006_x_2007 },
  // { nombre: 'remapear_glaciar',                   geom: remapear_glaciar },
  // { nombre: 'remapear_noglaciar',                 geom: remapear_noglaciar },
  // { nombre: 'obs_revisar_2010',                   geom: obs_revisar_2010 },
];

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// Asset folders read and written by this step, and the study regions.
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathFilter    = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/FILTERS/';
var pathRemap     = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/FILTERS/';
// 🔁 REPLACE: Study-region polygons (FeatureCollection) with an integer
// property 'Region' holding the region id used in this script.
// MapBiomas Argentina uses 6 glaciological regions (ids 1, 2, 3, 4, 5, 12).
var pathRegiones  = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_regions';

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
// SECTION 3 — INPUT DATA: F3 SERIES (05-3)
// ============================================================
var assetF3 = pathFilter + 'GLACIER-F3-R' + REGION + '-' +
              ANIO_INICIO + '-' + ANIO_FIN + '-' + VERSION_F3_IN;
var imgF3 = ee.Image(assetF3);

var bandNames = [];
for (var a = ANIO_INICIO; a <= ANIO_FIN; a++) {
  bandNames.push('classification_' + a);
}


// ============================================================
// SECTION 4 — NAME PARSING AND APPLICATION
// ============================================================
// Turns a name into an action and applies it to the stack.

var bandaDe = function(stack, anio) {
  return stack.select('classification_' + anio);
};

// Inside geom, replaces the band of a target year with that of a source year
var reemplazarBandaEnZona = function(stack, anioDestino, anioFuente, geom) {
  var mascara = ee.Image.constant(1).clip(geom).mask();
  var fuente = bandaDe(stack, anioFuente);
  var bandas = bandNames.map(function(bn) {
    if (bn === 'classification_' + anioDestino) {
      var destino = stack.select(bn);
      // Inside the zone: copy the source; outside: keep the target
      return destino.where(mascara.eq(1), fuente).rename(bn);
    }
    return stack.select(bn);
  });
  return ee.Image(bandas).rename(bandNames);
};

// Inside geom, remaps the WHOLE series to a class value
var remapearSerieEnZona = function(stack, valorClase, geom) {
  var mascara = ee.Image.constant(1).clip(geom).mask();
  var bandas = bandNames.map(function(bn) {
    var banda = stack.select(bn);
    return banda.where(mascara.eq(1), valorClase).rename(bn);
  });
  return ee.Image(bandas).rename(bandNames);
};

// Applies a correction according to its prefix. Returns the modified stack.
var aplicarCorreccion = function(stack, correccion) {
  var nombre = correccion.nombre;
  var geom = correccion.geom;

  // obs_... → no hace nada
  if (nombre.indexOf('obs_') === 0) {
    return stack;
  }

  // remapear_glaciar / remapear_noglaciar
  if (nombre.indexOf('remapear_glaciar') === 0) {
    return remapearSerieEnZona(stack, GLACIAR, geom);
  }
  if (nombre.indexOf('remapear_noglaciar') === 0) {
    return remapearSerieEnZona(stack, NO_GLACIAR, geom);
  }

  // reemplazar_del_STARTYEAR_al_ENDYEAR_x_GOODYEAR
  var mRango = nombre.match(/^reemplazar_del_(\d{4})_al_(\d{4})_x_(\d{4})$/);
  if (mRango) {
    var ini = parseInt(mRango[1], 10);
    var fin = parseInt(mRango[2], 10);
    var buenoR = parseInt(mRango[3], 10);
    var s = stack;
    for (var y = ini; y <= fin; y++) {
      s = reemplazarBandaEnZona(s, y, buenoR, geom);
    }
    return s;
  }

  // reemplazar_BADYEAR_x_GOODYEAR
  var mSimple = nombre.match(/^reemplazar_(\d{4})_x_(\d{4})$/);
  if (mSimple) {
    var malo = parseInt(mSimple[1], 10);
    var bueno = parseInt(mSimple[2], 10);
    return reemplazarBandaEnZona(stack, malo, bueno, geom);
  }

  // No known pattern matched
  return stack;
};

// ============================================================
// SECTION 5 — APPLY ALL CORRECTIONS IN ORDER
// ============================================================
var stackRemap = imgF3;
CORRECCIONES.forEach(function(c) {
  stackRemap = aplicarCorreccion(stackRemap, c);
});



// ============================================================
// SECTION 6 — EXPORT
// ============================================================
if (EXPORTAR) {

  var regionBounds = region.geometry().bounds(1000);
  var nombreAsset = 'GLACIER-FINAL-R' + REGION + '-' +
                    ANIO_INICIO + '-' + ANIO_FIN;

  // List of applied corrections for metadata (notes excluded)
  var aplicadas = CORRECCIONES
    .filter(function(c) { return c.nombre.indexOf('obs_') !== 0; })
    .map(function(c) { return c.nombre; })
    .join(';');

  var imgExport = stackRemap.toInt8()
    .set('region', REGION)
    .set('region_nombre', config.name)
    .set('anio_inicio', ANIO_INICIO)
    .set('anio_fin', ANIO_FIN)
    .set('metodo', 'F3-REMAP-REVISORES')
    .set('paso', 'F3-REMAP')
    .set('f3_input', VERSION_F3_IN)
    .set('n_correcciones', CORRECCIONES.length)
    .set('correcciones', aplicadas)
    .set('description', 'F3 with manual reviewer remapping applied');

  Export.image.toAsset({
    image: imgExport,
    description: nombreAsset,
    // 🔁 REPLACE: Output asset (folder set in Section 2; keep it
    // consistent with the next step).
    assetId: pathRemap + nombreAsset,
    scale: 30,
    pyramidingPolicy: {'.default': 'mode'},
    maxPixels: 1e13,
    // 🔁 REPLACE (via Section 2): regionBounds = bounding box of your
    // study region (1 km error margin).
    region: regionBounds
  });

}
