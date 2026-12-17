// ============================================================
// MapBiomas Argentina · Glaciers | Script 03-3 — Correction of over-filtered special zones
// ============================================================
//
// DESCRIPTION:
//   The spatial filter of 03-1 can remove too much in very large or very
//   fragmented ice masses. Inside a "special zone" polygon this script
//   rebuilds the dry years from the unfiltered RF maps with only gap fill and
//   hole filling, and pastes the result over the filtered maps.
//   MapBiomas Argentina used it for the South Georgia Islands (region 5).
//
// METHODOLOGY:
//   1. Load the RF maps of the dry years and clip them to the zone.
//   2. Apply gap fill and hole filling (skip the spatial filter).
//   3. Inside the zone use the new result; outside keep RF-FILTRADO.
//
// INPUT:
//   - RF/GLACIER-R{region}-{year} (02-2)
//   - RF-FILTRADO-ORIGINAL/GLACIER-FILT-R{region}-{year}-{SECUENCIA}: the 03-1 /
//     03-2 output of the years to correct, moved to this backup folder first.
//   - Special-zone polygon(s) in zonasEspeciales, study regions.
//
// OUTPUT:
//   - RF-FILTRADO/GLACIER-FILT-R{region}-{year}-{SECUENCIA}, same name as the
//     03-1 / 03-2 output, so that 04-1 reads the corrected image. GEE does not
//     overwrite assets, so move the 03-1 / 03-2 asset of each year to correct
//     into RF-FILTRADO-ORIGINAL/ before running this script.
//
// HOW TO ADAPT: draw your zone, add it to zonasEspeciales and regionConfig,
//   and list the region in REGIONES_A_PROCESAR.
//
// PREVIOUS STEP: 03-2-short_series_filters.js
// NEXT STEP:     04-1-series_extension.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// SECUENCIA must match the suffix used by 03-1 / 03-2 and read by 04-1.
var SECUENCIA = 'v3';  // only v3 is processed
var EXPORTAR = true;

// ============================================================
// SECTION 2 — STUDY AREA: SPECIAL ZONES
// ============================================================
// 🔁 REPLACE: Special-zone polygons (ee.Geometry) where the 03-1 / 03-2
// filters removed real glacier (e.g. large ice fields or small islands).
// The zone below is the one used by MapBiomas Argentina.
// With a bounding box: ee.Geometry.Rectangle([lon_min, lat_min, lon_max, lat_max])
// With a polygon: ee.Geometry.Polygon([[[lon1,lat1], [lon2,lat2], ...]])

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

// Region → special geometry mapping
var zonasEspeciales = {
  5: zonaSandwich       // Tierra del Fuego and islands (South Georgia)
};

var REGIONES_A_PROCESAR = [5];

// --- Regional configuration (dry years of each region to correct) ---
var regionConfig = {
  5: { name: 'TdF', years: [2004, 2017],                  center: [-68.5, -54.5] }
};

// ============================================================
// SECTION 3 — INPUT DATA (ASSET PATHS)
// ============================================================
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathOriginal = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/RF/';
// Backup folder holding the 03-1 / 03-2 output moved here before the correction
var pathFiltrado = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/RF-FILTRADO-ORIGINAL/';
var pathCorregido = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/RF-FILTRADO/';
// 🔁 REPLACE: Study-region polygons (FeatureCollection) with an integer
// property 'Region' holding the region id used in this script.
// MapBiomas Argentina uses 6 glaciological regions (ids 1, 2, 3, 4, 5, 12).
var pathRegiones = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_regions';
// ============================================================
// SECTION 4 — LOAD FUNCTIONS
// ============================================================
var cargarOriginal = function(region, anio) {
  var assetId = pathOriginal + 'GLACIER-R' + region + '-' + anio;
  return ee.Image(assetId).rename('classification');
};

var cargarFiltrado = function(region, anio, secuencia) {
  var assetId = pathFiltrado + 'GLACIER-FILT-R' + region + '-' + anio + '-' + secuencia;
  return ee.Image(assetId).rename('classification');
};

// ============================================================
// SECTION 5 — FILTERS APPLIED TO THE SPECIAL ZONE
// ============================================================
// F1 (gap fill): fills value 0 with the previous year. Long series need
// a stack; for special zones it is applied band by band.

var aplicarGapFillSimple = function(stack, bandNames) {
  var bandasRellenadas = [];
  for (var i = 0; i < bandNames.length; i++) {
    var bandaActual = stack.select(bandNames[i]);
    var rellenada;
    if (i === 0) {
      rellenada = bandaActual;
      for (var j = 1; j < bandNames.length; j++) {
        var siguiente = stack.select(bandNames[j]);
        rellenada = rellenada.where(rellenada.eq(0).and(siguiente.neq(0)), siguiente);
      }
    } else {
      var anterior = bandasRellenadas[i - 1];
      rellenada = bandaActual.where(bandaActual.eq(0), anterior);
    }
    bandasRellenadas.push(rellenada);
  }
  return ee.Image(bandasRellenadas).rename(bandNames);
};


// F5 (morphological closing): fills small holes
var aplicarRellenoHuecos = function(stack, bandNames, radioKernel) {
  var bandasFiltradas = bandNames.map(function(bn) {
    var banda = stack.select(bn);
    var glaciar = banda.eq(34);
    
    // Closing = dilation + erosion
    var cerrado = glaciar
      .focal_max(radioKernel, 'circle', 'pixels')
      .focal_min(radioKernel, 'circle', 'pixels');
    
    return banda.where(banda.eq(25).and(cerrado.eq(1)), 34);
  });
  return ee.Image(bandasFiltradas).rename(bandNames);
};

// ============================================================
// SECTION 6 — PROCESSING BY REGION AND EXPORT
// ============================================================

REGIONES_A_PROCESAR.forEach(function(regionId) {
  var config = regionConfig[regionId];
  var zonaEspecial = zonasEspeciales[regionId];


  // 1. Load the original stack of the dry years
  var clasifs = config.years.map(function(anio) {
    return cargarOriginal(regionId, anio);
  });
  var bandNames = config.years.map(function(a) { return 'cls_' + a; });
  var stackOrig = ee.ImageCollection(clasifs).toBands().rename(bandNames);
  
  // 2. Clip to the special zone (everything outside stays masked)
  var stackOrigZona = stackOrig.clip(zonaEspecial);
  
// 3. Apply F1 + F5 (skip F4)
var stackF1 = aplicarGapFillSimple(stackOrigZona, bandNames);
var stackF5 = aplicarRellenoHuecos(stackF1, bandNames, 2);


  // 4. MERGE: for each year, combine the F5 of the special zone with the
  //    existing filtered asset. Inside the special zone the new result is used;
  //    outside, the original RF-FILTRADO.
  
  config.years.forEach(function(anio, idx) {
    var bn = bandNames[idx];
    
    // Processed band of the special zone (only valid inside the zone)
    var zonaProcesada = stackF5.select(bn);
    
    // Existing filtered asset (covers the WHOLE region)
    var filtradoExistente = cargarFiltrado(regionId, anio, SECUENCIA);
    
    // Binary mask of the special zone (1 inside, 0 outside)
    var mascaraZona = ee.Image.constant(1).clip(zonaEspecial).mask();
    
    // Combine: where the mask is 1 use the new result, otherwise the existing one
    var combinado = filtradoExistente
      .where(mascaraZona.eq(1), zonaProcesada)
      .rename('classification');


    // EXPORT
    if (EXPORTAR) {
      var region = ee.FeatureCollection(pathRegiones)
        .filterMetadata('Region', 'equals', regionId);
      var regionBounds = region.geometry().bounds(1000);
      
      var imgFinal = combinado
        .toInt8()
        .set('region', regionId)
        .set('year', anio)
        .set('secuencia', SECUENCIA)
        .set('metodo', 'RF-FILTRADO-CORREGIDO')
        .set('note', 'Special zone processed with F1+F5 and merged into RF-FILTRADO');
      
      // Same name as the 03-1 / 03-2 output, so 04-1 reads the corrected image.
      var nombre = 'GLACIER-FILT-R' + regionId + '-' + anio + '-' + SECUENCIA;
      
      Export.image.toAsset({
        image: imgFinal,
        description: nombre + '-CORREGIDO',
        // 🔁 REPLACE: Output asset (folder set in pathCorregido, Section 3;
        // keep it consistent with 04-1).
        assetId: pathCorregido + nombre,
        scale: 30,
        pyramidingPolicy: {'.default': 'mode'},
        maxPixels: 1e13,
        // 🔁 REPLACE (via Section 3): regionBounds = bounding box of the
        // study region read from pathRegiones.
        region: regionBounds
      });
      
    }
  });
  
});
