// ============================================================
// MapBiomas Argentina · Glaciers | Script 05-2 — Filter F2: temporal moving windows
// ============================================================
//
// DESCRIPTION:
//   Moving-window temporal filter adapted from the MapBiomas Atlantic Forest
//   filter to the binary glacier case. It fills interruptions of 1, 2 or 3
//   years surrounded by the same class on both sides.
//
// METHODOLOGY:
//   1. Pass 1, glacier (34): windows of 3, 4 and 5 years.
//   2. Pass 2, non-glacier (25): windows of 3, 4 and 5 years.
//   3. Remaining no data (0) becomes "not observed" (27).
//
// INPUT:
//   - FILTERS/GLACIER-F1-R{region}-{ANIO_INICIO}-{ANIO_FIN}-v2 (05-1)
//
// OUTPUT:
//   - FILTERS/GLACIER-F2-R{region}-{ANIO_INICIO}-{ANIO_FIN}-v2
//
// PREVIOUS STEP: 05-1-F1_gap_fill.js
// NEXT STEP:     05-3-F3_spatial.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// REGION, ANIO_INICIO, ANIO_FIN and the version suffixes must stay
// consistent across the pipeline (04-1 -> 05-1 -> 05-2 -> 05-3 -> 05-4 -> 06-1).
var REGION = 5;        // 1, 2, 3, 4, 5, 12
var ANIO_INICIO = 1986;
var ANIO_FIN = 2025;
var EXPORTAR = true;

// Classes
var GLACIAR = 34;
var NO_GLACIAR = 25;
var NO_OBSERVADO = 27;

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// Asset folders read and written by this step, and the study regions.
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathF1 = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/FILTERS/';
var pathF2 = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/FILTERS/';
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
// SECTION 3 — INPUT DATA: F1 SERIES (05-1)
// ============================================================
var assetIdInput = pathF1 + 'GLACIER-F1-R' + REGION + '-' +
                   ANIO_INICIO + '-' + ANIO_FIN + '-v2';
var imgF1 = ee.Image(assetIdInput);

// List of band names
var bandNames = [];
for (var a = ANIO_INICIO; a <= ANIO_FIN; a++) {
  bandNames.push('classification_' + a);
}

// ============================================================
// SECTION 4 — TEMPORAL MASK FUNCTIONS
// ============================================================
// Each mask{N} function checks whether a pixel changed from `valor` to something else
// during N-2 intermediate years, surrounded by `valor` before and after.
// If the condition holds, those N-2 years are forced to `valor`.

// W3: glacier → X → glacier  ⟹  X becomes glacier
var mask3 = function(valor, ano, imagen) {
  var mask = imagen.select('classification_' + (parseInt(ano) - 1)).eq(valor)
    .and(imagen.select('classification_' + (ano)).neq(valor))
    .and(imagen.select('classification_' + (parseInt(ano) + 1)).eq(valor));
  var muda = imagen.select('classification_' + ano)
    .mask(mask.eq(1)).where(mask.eq(1), valor);
  return imagen.select('classification_' + ano).blend(muda);
};

// W4: glacier → X → X → glacier  ⟹  both X become glacier
var mask4 = function(valor, ano, imagen) {
  var mask = imagen.select('classification_' + (parseInt(ano) - 1)).eq(valor)
    .and(imagen.select('classification_' + (ano)).neq(valor))
    .and(imagen.select('classification_' + (parseInt(ano) + 1)).neq(valor))
    .and(imagen.select('classification_' + (parseInt(ano) + 2)).eq(valor));
  var muda0 = imagen.select('classification_' + (ano))
    .mask(mask.eq(1)).where(mask.eq(1), valor);
  var muda1 = imagen.select('classification_' + (parseInt(ano) + 1))
    .mask(mask.eq(1)).where(mask.eq(1), valor);
  return imagen.select('classification_' + ano).blend(muda0).blend(muda1);
};

// W5: glacier → X → X → X → glacier  ⟹  the 3 X become glacier
var mask5 = function(valor, ano, imagen) {
  var mask = imagen.select('classification_' + (parseInt(ano) - 1)).eq(valor)
    .and(imagen.select('classification_' + (ano)).neq(valor))
    .and(imagen.select('classification_' + (parseInt(ano) + 1)).neq(valor))
    .and(imagen.select('classification_' + (parseInt(ano) + 2)).neq(valor))
    .and(imagen.select('classification_' + (parseInt(ano) + 3)).eq(valor));
  var muda0 = imagen.select('classification_' + (ano))
    .mask(mask.eq(1)).where(mask.eq(1), valor);
  var muda1 = imagen.select('classification_' + (parseInt(ano) + 1))
    .mask(mask.eq(1)).where(mask.eq(1), valor);
  var muda2 = imagen.select('classification_' + (parseInt(ano) + 2))
    .mask(mask.eq(1)).where(mask.eq(1), valor);
  return imagen.select('classification_' + ano).blend(muda0).blend(muda1).blend(muda2);
};

// ============================================================
// SECTION 5 — WINDOW FUNCTIONS (run over the whole series)
// ============================================================
// Build the lists of valid years for each window size (they need
// room "ahead" to evaluate the condition).

var anios = [];
for (var y = ANIO_INICIO; y <= ANIO_FIN; y++) anios.push(y);

var anios_W3 = anios.slice(1, anios.length - 1);                // needs -1 and +1
var anios_W4 = anios.slice(1, anios.length - 2);                // needs -1, +1, +2
var anios_W5 = anios.slice(1, anios.length - 3);                // needs -1, +1, +2, +3

// Applies W3 to the whole series for one class
var ventana3 = function(imagen, valor) {
  var img_out = imagen.select(bandNames[0]); // first year unchanged
  for (var i = 0; i < anios_W3.length; i++) {
    img_out = img_out.addBands(mask3(valor, anios_W3[i], imagen));
  }
  // Last years without room ahead: unchanged
  img_out = img_out.addBands(imagen.select(bandNames[bandNames.length - 1]));
  return img_out.rename(bandNames);
};

// Applies W4 to the whole series
var ventana4 = function(imagen, valor) {
  var img_out = imagen.select(bandNames[0]);
  for (var i = 0; i < anios_W4.length; i++) {
    img_out = img_out.addBands(mask4(valor, anios_W4[i], imagen));
  }
  // Last 2 years unchanged
  img_out = img_out.addBands(imagen.select(bandNames[bandNames.length - 2]));
  img_out = img_out.addBands(imagen.select(bandNames[bandNames.length - 1]));
  return img_out.rename(bandNames);
};

// Applies W5 to the whole series
var ventana5 = function(imagen, valor) {
  var img_out = imagen.select(bandNames[0]);
  for (var i = 0; i < anios_W5.length; i++) {
    img_out = img_out.addBands(mask5(valor, anios_W5[i], imagen));
  }
  // Last 3 years unchanged
  img_out = img_out.addBands(imagen.select(bandNames[bandNames.length - 3]));
  img_out = img_out.addBands(imagen.select(bandNames[bandNames.length - 2]));
  img_out = img_out.addBands(imagen.select(bandNames[bandNames.length - 1]));
  return img_out.rename(bandNames);
};

// ============================================================
// SECTION 6 — APPLY THE FILTER
// ============================================================
var stackF2 = imgF1;

// Pass 1: GLACIER (34) — fills gaps where there was glacier before and after
stackF2 = ventana3(stackF2, GLACIAR);
stackF2 = ventana4(stackF2, GLACIAR);
stackF2 = ventana5(stackF2, GLACIAR);

// Pass 2: NON-GLACIER (25) — removes isolated glacier spikes
stackF2 = ventana3(stackF2, NO_GLACIAR);
stackF2 = ventana4(stackF2, NO_GLACIAR);
stackF2 = ventana5(stackF2, NO_GLACIAR);

// Final reassignment: NoData (0) → Not observed (27)
var stackFinal = stackF2.where(stackF2.eq(0), NO_OBSERVADO);




// ============================================================
// SECTION 7 — EXPORT
// ============================================================
if (EXPORTAR) {

  var regionBounds = region.geometry().bounds(1000);
  var nombreAsset = 'GLACIER-F2-R' + REGION + '-' +
                    ANIO_INICIO + '-' + ANIO_FIN + '-v2';

  var imgExport = stackFinal.toInt8()
    .set('region', REGION)
    .set('region_nombre', config.name)
    .set('anio_inicio', ANIO_INICIO)
    .set('anio_fin', ANIO_FIN)
    .set('metodo', 'F2-TEMPORAL-W3-W4-W5')
    .set('paso', 'F2')
    .set('clases_filtradas', 'glaciar(34)_y_no_glaciar(25)')
    .set('nodata_reasignado', 'NoData(0)→No_observado(27)')
    .set('description', 'Temporal filter W3-W4-W5: glacier first, then non-glacier');

  Export.image.toAsset({
    image: imgExport,
    description: nombreAsset,
    // 🔁 REPLACE: Output asset (folder set in Section 2; keep it
    // consistent with the next step).
    assetId: pathF2 + nombreAsset,
    scale: 30,
    pyramidingPolicy: {'.default': 'mode'},
    maxPixels: 1e13,
    // 🔁 REPLACE (via Section 2): regionBounds = bounding box of your
    // study region (1 km error margin).
    region: regionBounds
  });

}
