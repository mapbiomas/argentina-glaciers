// ============================================================
// MapBiomas Argentina · Glaciers | Script 03-2 — Filters for regions with only two dry years
// ============================================================
//
// DESCRIPTION:
//   Variant of 03-1 for regions where only two dry years are reliable
//   (in MapBiomas Argentina: region 5, Tierra del Fuego, 2004 and 2017).
//   With two dates the frequency filters make no sense, so only gap fill,
//   spatial and hole filters are applied, plus a land-cover filter.
//
// METHODOLOGY:
//   1. Gap fill between the two years.
//   4. Spatial filter (same rules as 03-1).
//   5. Hole filling (morphological closing, radius radioKernelF5).
//   6. Land-cover filter: glacier pixels that the MapBiomas land-cover map
//      labels as water (33) or not observed (27) become non-glacier.
//
// INPUT:
//   - RF/GLACIER-R{region}-{year} (02-2)
//   - MapBiomas land cover, one band per year 'classification_YYYY'.
//   - Study regions.
//
// OUTPUT:
//   - RF-FILTRADO/GLACIER-FILT-R{region}-{year}-v3
//
// HOW TO ADAPT: set params.regionGlacier and currentRegionConfig.years.
//
// PREVIOUS STEP: 02-2-random_forest_dry_years.js
// NEXT STEP:     03-3-special_zone_correction.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// regionGlacier must match 02-2; the output name (…-v3) is the one
// read by 03-3 and 04-1. Keep them consistent across the pipeline.
var params = {
    'regionGlacier': 5,
    'pais': 'Argentina',
    'version': 2,
    'exportar': true,
    'minPixelsGlaciar': 11,
    'minDimBbox': 2,
    'radioKernelF5': 2,    // kernel radius to close holes (2 ≈ holes up to ~5-7 px; 1 = ~3x3, 2 = ~5x5)
    // Filter switches
    'usarFiltro1_gap': true,
    'usarFiltro4_espacial': true,
    'usarFiltro5_huecos': true,
    'usarFiltro6_cobertura': true,
    
};

// --- Regional configuration ---
// For TdF only the 2 good dry years are used: 2004 and 2017.
var currentRegionConfig = {
    name: 'TdF',
    season: 'Verano',
    years: [2004, 2017]
};

var anios = currentRegionConfig.years;


// ============================================================
// SECTION 2 — STUDY AREA
// ============================================================
// 🔁 REPLACE: Study-region polygons (FeatureCollection) with an integer
// property 'Region' holding the region id used in this script.
// MapBiomas Argentina uses 6 glaciological regions (ids 1, 2, 3, 4, 5, 12).
var region = ee.FeatureCollection('projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_regions')
    .filterMetadata('Region', 'equals', params.regionGlacier);

// Input data: the land-cover map used by Filter 6 and the RF
// classifications of the dry years (02-2).

// 🔁 REPLACE (optional): MapBiomas land cover with one band per year
// named 'classification_YYYY'. This Patagonia asset is public; the national
// public alternative is:
// projects/mapbiomas-public/assets/argentina/lulc/collection2/mapbiomas_argentina_collection2_integration_v3
// Legend codes: https://argentina.mapbiomas.org/codigos-de-la-leyenda/
var pathLULC = 'projects/mapbiomas-argentina/assets/LAND-COVER/COLLECTION-2/GENERAL/CLASSIFICATION/FINAL_CLASSIFICATION/PAT/PAT-INTEGRACION-FINAL-v4';
var lulcImage = ee.Image(pathLULC);

// ============================================================
// SECTION 3 — INPUT DATA
// ============================================================
var AllYearsSensors = [
    [1986,'l5'],[1987,'l5'],[1988,'l5'],[1989,'l5'],[1990,'l5'],
    [1991,'l5'],[1992,'l5'],[1993,'l5'],[1994,'l5'],[1995,'l5'],
    [1996,'l5'],[1997,'l5'],[1998,'l5'],[1999,'l5'],[2000,'l5'],
    [2001,'l5'],[2002,'l5'],[2003,'l5'],[2004,'l5'],[2005,'l5'],
    [2006,'l5'],[2007,'l5'],[2008,'l5'],[2009,'l5'],[2010,'l5'],
    [2011,'l5'],[2012,'lx'],[2013,'l8'],[2014,'l8'],[2015,'l8'],
    [2016,'l8'],[2017,'l8'],[2018,'l8'],[2019,'l8'],[2020,'l8'],
    [2021,'l8'],[2022,'l8'],[2023,'l8'],[2024,'l8']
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
var bandNames = anios.map(function(a) { return 'cls_' + a; });
var stackOriginal = ee.ImageCollection(clasificaciones).toBands().rename(bandNames);



// ============================================================
// SECTION 4 — FILTER 1: GAP FILL
// ============================================================
// Fills pixels == 0 (NoData) with the other available year.
// For 2004 (first year): filled with 2017 if available.
// For 2017 (last year): filled with 2004 if available.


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
            // Later years: filled with the previous, already filled, year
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
// SECTION 5 — FILTER 4: SPATIAL (connectedPixels + bbox + ice-field bypass)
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
    ? aplicarFiltroEspacial(stackF1, bandNames, params.minPixelsGlaciar, params.minDimBbox)
    : stackF1;


// ============================================================
// SECTION 6 — FILTER 5: HOLE FILLING (morphological closing)
// ============================================================
// Closing = dilation + erosion. Fills small NG holes inside glacier
// patches without changing the outer edges. Does NOT depend on tiles.


var aplicarRellenoHuecos = function(stack, bandNames, radioKernel) {
    var bandasFiltradas = bandNames.map(function(bn) {
        var banda = stack.select(bn);
        var glaciar = banda.eq(34);
        
        // Morphological closing: dilation + erosion
        var cerrado = glaciar
            .focal_max(radioKernel, 'circle', 'pixels')
            .focal_min(radioKernel, 'circle', 'pixels');
        
        // Where the closing says glacier and the original is NG → glacier
        return banda.where(banda.eq(25).and(cerrado.eq(1)), 34);
    });
    
    return ee.Image(bandasFiltradas).rename(bandNames);
};

var stackF5 = params.usarFiltro5_huecos
    ? aplicarRellenoHuecos(stackF4, bandNames, params.radioKernelF5)
    : stackF4;


// ============================================================
// SECTION 7 — FILTER 6: EXCLUDE WATER AND NOT OBSERVED (from the land-cover map)
// ============================================================
// Loads the land cover/land use map of the PAT team and, where it says 33 (water)
// or 27 (not observed), removes those pixels from the glacier classification.
// The LULC image (lulcImage, loaded in Section 3) is assumed to have one
// band per year: classification_{year}


var aplicarFiltroLULC = function(stack, bandNames, anios) {
    var bandasFiltradas = bandNames.map(function(bn, idx) {
        var banda = stack.select(bn);
        var anio = anios[idx];
        
        // Load the LULC band of the matching year
        var lulcAnio = lulcImage.select('classification_' + anio);
        
        // Pixels to exclude: water (33) or not observed (27)
        var excluir = lulcAnio.eq(33).or(lulcAnio.eq(27));
        
        // Where it was glacier (34) and must be excluded → non-glacier (25)
        return banda.where(banda.eq(34).and(excluir), 25);
    });
    
    return ee.Image(bandasFiltradas).rename(bandNames);
};

var stackF6 = params.usarFiltro6_cobertura
    ? aplicarFiltroLULC(stackF5, bandNames, anios)
    : stackF5;


// ============================================================
// SECTION 8 — EXPORT
// ============================================================
// One asset per dry year, with the same name pattern as 03-1.

if (params.exportar) {
    
    var regionBounds = region.geometry().bounds(1000);
    
    var filtrosAplicados = [];
    if (params.usarFiltro1_gap) filtrosAplicados.push('gap');
    if (params.usarFiltro4_espacial) filtrosAplicados.push('espacial');
    if (params.usarFiltro5_huecos) filtrosAplicados.push('huecos');
    if (params.usarFiltro6_cobertura) filtrosAplicados.push('lulc');
    var filtrosStr = filtrosAplicados.join('+');
    
    anios.forEach(function(anio, idx) {
        var bn = bandNames[idx];
        
        var imgFinal = stackF6.select(bn)
            .rename('classification')
            .toInt8()
            .set('region', params.regionGlacier)
            .set('year', anio)
            .set('version', params.version)
            .set('pais', params.pais)
            .set('satellite', getSensor(anio))
            .set('metodo', 'RF-FINAL-FILTRADO-TDF')
            .set('filtros_aplicados', filtrosStr)
            .set('note', 'Short series (2 years): F2 and F3 skipped');
        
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
            // 🔁 REPLACE (via Section 2): regionBounds = bounding box of
            // your study region (1 km error margin).
            region: regionBounds
        });
    });
}
