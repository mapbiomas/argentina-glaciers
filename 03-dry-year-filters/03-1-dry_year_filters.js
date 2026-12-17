// ============================================================
// MapBiomas Argentina · Glaciers | Script 03-1 — Temporal and spatial filters on dry years
// ============================================================
//
// DESCRIPTION:
//   Cleans the Random Forest maps of the dry years of one region with five
//   filters that can be switched on/off. The filtered dry years become the
//   "anchors" for the extension of the series (04-1).
//
// METHODOLOGY:
//   1. Gap fill: 0 (no data) takes the previous year (first year: next one).
//   2. Glacier frequency: glacier must appear in >= 2 dry years, or in the
//      first dry year of the region; otherwise it becomes non-glacier.
//   3. Non-glacier frequency: non-glacier needs a non-glacier temporal
//      neighbour; the last dry year is not evaluated.
//   4. Spatial: patches >= minPixelsGlaciar connected pixels and a bounding
//      box >= minDimBbox x minDimBbox; patches that saturate the 1024-pixel
//      count (ice fields) always pass.
//   5. Holes: morphological closing (radius 2) fills small non-glacier holes.
//
// INPUT:
//   - RF/GLACIER-R{region}-{year} (02-2), study regions.
//
// OUTPUT:
//   - RF-FILTRADO/GLACIER-FILT-R{region}-{year}-v3, band 'classification'.
//
// PREVIOUS STEP: 02-2-random_forest_dry_years.js
// NEXT STEP:     04-1-series_extension.js (region 5 goes through 03-2 and 03-3)
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// regionGlacier must match 02-2; the output name (…-v3) is the one read by
// 03-2, 03-3 and 04-1. Keep them consistent across the pipeline.
var params = {
    'regionGlacier': 4,
    'pais': 'Argentina',
    'version': 2,
    'exportar': true,
    'minPixelsGlaciar': 11,    // minimum number of connected pixels
    'minDimBbox': 2,            // minimum bounding box in each dimension
    'minPixelsHueco': 5,    // NG holes inside glacier ≤ this size are filled
    // Filter switches (true/false for each one)
    'usarFiltro1_gap': true,
    'usarFiltro2_frecGlaciar': true,
    'usarFiltro3_frecNoGlaciar': true,
    'usarFiltro4_espacial': true,
    'usarFiltro5_huecos': true,
};

// --- Regional configuration (the DRY YEARS of each region) ---
var regionConfig = {
  1: {
    name: 'AD',
    years: [1986, 2001, 2004, 2008, 2014, 2020, 2024]
  },
  2: {
    name: 'Cen',
    years: [1986, 1999, 2005, 2010, 2015, 2019, 2024]
  },
  3: {
    name: 'PN',
    years: [1986, 1999, 2005, 2009, 2014, 2021, 2024]
  },
  4: {
    name: 'PS',
    years: [1998, 2007, 2012, 2016, 2021]
  },
  5: {
    name: 'TdF',
    years: [2004, 2017]   // only two dry years: use 03-2 for this region
  },
  12: {
    name: 'DO',
    years: [1986, 1991, 1996, 2000, 2005, 2010, 2015, 2019, 2024]
  }
};

var currentRegionConfig = regionConfig[params.regionGlacier];
var anios = currentRegionConfig.years;
var primerAnio = anios[0];


// ============================================================
// SECTION 2 — STUDY AREA
// ============================================================
// 🔁 REPLACE: Study-region polygons (FeatureCollection) with an integer
// property 'Region' holding the region id used in this script.
// MapBiomas Argentina uses 6 glaciological regions (ids 1, 2, 3, 4, 5, 12).
var region = ee.FeatureCollection('projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_regions')
    .filterMetadata('Region', 'equals', params.regionGlacier);

// ============================================================
// SECTION 3 — INPUT DATA: RF CLASSIFICATIONS OF THE DRY YEARS (02-2)
// ============================================================
var AllYearsSensors = [
    [1986, 'l5'], [1987, 'l5'], [1988, 'l5'], [1989, 'l5'], [1990, 'l5'],
    [1991, 'l5'], [1992, 'l5'], [1993, 'l5'], [1994, 'l5'], [1995, 'l5'],
    [1996, 'l5'], [1997, 'l5'], [1998, 'l5'], [1999, 'l5'], [2000, 'l5'],
    [2001, 'l5'], [2002, 'l5'], [2003, 'l5'], [2004, 'l5'], [2005, 'l5'],
    [2006, 'l5'], [2007, 'l5'], [2008, 'l5'], [2009, 'l5'], [2010, 'l5'],
    [2011, 'l5'], [2012, 'lx'], [2013, 'l8'], [2014, 'l8'], [2015, 'l8'],
    [2016, 'l8'], [2017, 'l8'], [2018, 'l8'], [2019, 'l8'], [2020, 'l8'],
    [2021, 'l8'], [2022, 'l8'], [2023, 'l8'], [2024, 'l8']
];

var getSensor = function(anio) {
    for (var i = 0; i < AllYearsSensors.length; i++) {
        if (AllYearsSensors[i][0] === anio) return AllYearsSensors[i][1];
    }
    return null;
};

// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var basePath = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/RF/';

var clasificaciones = anios.map(function(anio) {
    var assetId = basePath + 'GLACIER-R' + params.regionGlacier + 
                  '-' + anio;
    return ee.Image(assetId)
        .rename('classification')
        .set('year', anio);
});

// Multiband stack: one band per year, in chronological order
var bandNames = anios.map(function(a) { return 'cls_' + a; });
var stackOriginal = ee.ImageCollection(clasificaciones).toBands().rename(bandNames);



// ============================================================
// SECTION 4 — FILTER 1: GAP FILL
// ============================================================
// Fills pixels == 0 (NoData outside the mask, set by unmask(0)) with
// the previous year. The first year uses the next one.
// Assumes valid values: 25 (non-glacier), 34 (glacier), 0 (no data).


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
            // Middle and last years: filled with the previous, already filled, year
            var anterior = bandasRellenadas[i - 1];
            rellenada = bandaActual.where(bandaActual.eq(0), anterior);
        }
        
        bandasRellenadas.push(rellenada);
    }
    
    return ee.Image(bandasRellenadas).rename(bandNames);
};

var stackF1 = params.usarFiltro1_gap 
    ? aplicarGapFill(stackOriginal, bandNames)
    : stackOriginal;


// ============================================================
// SECTION 5 — FILTER 2: GLACIER FREQUENCY
// ============================================================
// For a pixel to be glacier in a given year, it has to appear as glacier
// in at least 2 dry years of the WHOLE series. Exception: if it appears in the FIRST
// DRY YEAR of the region's series (1986, 1998 or 2004 depending on the region), that
// is enough.
//
// Logic:
//   Total count of years with glacier = N
//   If N >= 2: the pixel "qualifies" as glacier
//   If N == 1 and that year is the first dry year of the region: it qualifies
//   If N == 1 and it is NOT the first year: that year changes from glacier to non-glacier
//   If N == 0: there was no glacier, unchanged
//
// Result: for each year, glacier if (it was glacier) AND (the pixel qualifies).
// If it does not qualify, its glacier years become non-glacier (25).


var aplicarFrecuenciaGlaciar = function(stack, bandNames, primerAnio) {
    // Binary glacier stack (1 if glacier, 0 otherwise)
    var stackGlaciar = stack.eq(34);
    var conteoGlaciar = stackGlaciar.reduce(ee.Reducer.sum());  // years with glacier
    
    // Band of the first dry year of the region (1986, 1998 or 2004 depending on the region)
    var primerAnioBand = stack.select('cls_' + primerAnio);
    var glaciarEnPrimerAnio = primerAnioBand.eq(34);
    
    // The pixel qualifies if: count >= 2  OR  (count >= 1 AND glacier in the first year)
    var califica = conteoGlaciar.gte(2).or(glaciarEnPrimerAnio);
    
    // Apply to every band
    var bandasFiltradas = bandNames.map(function(bn) {
        var banda = stack.select(bn);
        // Where it does NOT qualify and was glacier (34) → non-glacier (25)
        return banda.where(banda.eq(34).and(califica.not()), 25);
    });
    
    return ee.Image(bandasFiltradas).rename(bandNames);
};

var stackF2 = params.usarFiltro2_frecGlaciar
    ? aplicarFrecuenciaGlaciar(stackF1, bandNames, primerAnio)
    : stackF1;


// ============================================================
// SECTION 6 — FILTER 3: NON-GLACIER FREQUENCY
// ============================================================
// For a pixel to be non-glacier in year X, it has to be non-glacier in X
// AND in at least one neighbouring year (X-1 or X+1).
//
// Exceptions:
//   - First year (1986): only neighbour X+1
//   - Last year: only neighbour X-1
//
// Otherwise that year becomes glacier (34).


var aplicarFrecuenciaNoGlaciar = function(stack, bandNames) {
    var bandasFiltradas = [];
    
    for (var i = 0; i < bandNames.length; i++) {
        var bandaActual = stack.select(bandNames[i]);
        
        // EXCEPTION: the last dry year is NOT evaluated and stays as it is
        if (i === bandNames.length - 1) {
            bandasFiltradas.push(bandaActual);
            continue;
        }
        
        var esNoGlaciar = bandaActual.eq(25);
        var vecinoNG;
        
        if (i === 0) {
            // First year: only the next neighbour
            var siguiente = stack.select(bandNames[i + 1]);
            vecinoNG = siguiente.eq(25);
        } else {
            // Middle year: any neighbour
            var anterior = stack.select(bandNames[i - 1]);
            var siguiente2 = stack.select(bandNames[i + 1]);
            vecinoNG = anterior.eq(25).or(siguiente2.eq(25));
        }
        
        // If it was non-glacier but has NO non-glacier neighbour → glacier
        var bandaFiltrada = bandaActual.where(esNoGlaciar.and(vecinoNG.not()), 34);
        bandasFiltradas.push(bandaFiltrada);
    }
    
    return ee.Image(bandasFiltradas).rename(bandNames);
};

var stackF3 = params.usarFiltro3_frecNoGlaciar
    ? aplicarFrecuenciaNoGlaciar(stackF2, bandNames)
    : stackF2;


// ============================================================
// SECTION 7 — FILTER 4: SPATIAL (connectedPixels + bbox + ice-field bypass)
// ============================================================
// Rules:
//   - Count of connected pixels ≥ minPixels
//   - Bounding box ≥ minDim x minDim pixels
//   - Large patches (≥1024, where connectedPixelCount saturates) pass
//     directly WITHOUT filtering, assuming they are genuine ice fields.
//
// connectedPixelCount has a hard limit of 1024 in GEE, so the
// saturation of the count is used as an "ice field signal".


var aplicarFiltroEspacial = function(stack, bandNames, minPixels, minDim) {
    var bandasFiltradas = bandNames.map(function(bn) {
        var banda = stack.select(bn);
        var glaciar = banda.eq(34);
        
        // Count of connected pixels (saturated at 1024)
        var conteo = glaciar.selfMask().connectedPixelCount(1024, true);
        
        // The patch is an "ice field": it reached the count cap
        var esCampoHielo = conteo.gte(1024);
        
        // The patch passes the minimum count (ice fields included implicitly)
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
        
        return banda.where(banda.eq(34).and(pasaTodo.not()), 25);
    });
    
    return ee.Image(bandasFiltradas).rename(bandNames);
};

var stackF4 = params.usarFiltro4_espacial
    ? aplicarFiltroEspacial(stackF3, bandNames, params.minPixelsGlaciar, params.minDimBbox)
    : stackF3;


// ============================================================
// SECTION 8 — FILTER 5: HOLE FILLING (small NON-GLACIER patches)
// ============================================================
// If small "holes" remain inside a glacier patch (≤ minPixelsHueco
// connected non-glacier 25 pixels), they are turned into glacier.
// This avoids loose pixels in the middle of a glacier.


var aplicarRellenoHuecos = function(stack, bandNames, minPixelsHueco) {
    // Kernel radius: roughly fills holes up to
    // (2*radius+1)^2 compact pixels. With radius=2 it fills holes up to ~5 px.
    var radioKernel = 2;
    
    var bandasFiltradas = bandNames.map(function(bn) {
        var banda = stack.select(bn);
        var glaciar = banda.eq(34);
        
        // Morphological closing: dilation + erosion
        // Fills small holes inside glacier patches without changing the edges
        var cerrado = glaciar
            .focal_max(radioKernel, 'circle', 'pixels')
            .focal_min(radioKernel, 'circle', 'pixels');
        
        // Where the closing says glacier and the original is NG → glacier
        return banda.where(banda.eq(25).and(cerrado.eq(1)), 34);
    });
    
    return ee.Image(bandasFiltradas).rename(bandNames);
};

var stackF5 = params.usarFiltro5_huecos
    ? aplicarRellenoHuecos(stackF4, bandNames, params.minPixelsHueco)
    : stackF4;


// ============================================================
// SECTION 9 — EXPORT
// ============================================================
if (params.exportar) {
    
    var regionBounds = region.geometry().bounds(1000);
    
    // Build the string of applied filters dynamically
    var filtrosAplicados = [];
    if (params.usarFiltro1_gap) filtrosAplicados.push('gap');
    if (params.usarFiltro2_frecGlaciar) filtrosAplicados.push('frec_glaciar');
    if (params.usarFiltro3_frecNoGlaciar) filtrosAplicados.push('frec_noglaciar');
    if (params.usarFiltro4_espacial) filtrosAplicados.push('espacial');
    var filtrosStr = filtrosAplicados.join('+');
    
    anios.forEach(function(anio, idx) {
        var bn = bandNames[idx];
        
        var imgFinal = stackF5.select(bn)
            .rename('classification')
            .toInt8()
            .set('region', params.regionGlacier)
            .set('year', anio)
            .set('version', params.version)
            .set('pais', params.pais)
            .set('satellite', getSensor(anio))
            .set('metodo', 'RF-FINAL-FILTRADO')
            .set('filtros_aplicados', filtrosStr);
        
        var nombre = 'GLACIER-FILT-R' + params.regionGlacier + 
                     '-' + anio + '-v3';
        
        Export.image.toAsset({
            image: imgFinal,
            description: nombre,
            // 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
            // script so the outputs of one step match the inputs of the next
            // (see docs/assets.md).
            assetId: 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/RF-FILTRADO/' + nombre,
            scale: 30,
            pyramidingPolicy: {'.default': 'mode'},
            maxPixels: 1e13,
            // 🔁 REPLACE (via Section 2): regionBounds = bounding box of your
            // study region (1 km error margin).
            region: regionBounds
        });
        
    });
}
