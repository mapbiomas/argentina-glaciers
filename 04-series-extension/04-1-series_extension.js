/**** Start of imports. If edited, may not auto-convert in the playground. ****/
var Glaciar = /* color: #5af2ff */ee.FeatureCollection([]),
    No_glaciar = /* color: #d63000 */ee.FeatureCollection([]),
    Glaciar_P1 = /* color: #00ffff */ee.FeatureCollection([]),
    No_glaciar_P1 = /* color: #ff8800 */ee.FeatureCollection([]),
    Glaciar_P2 = /* color: #0000ff */ee.FeatureCollection([]),
    No_glaciar_P2 = /* color: #98ff00 */ee.FeatureCollection([]);
/***** End of imports. If edited, may not auto-convert in the playground. *****/

// ============================================================
// MapBiomas Argentina · Glaciers | Script 04-1 — Extend the classification to every year (1986-2025)
// ============================================================
//
// DESCRIPTION:
//   Produces one map per year between anioInicio and anioFin for one region.
//   Dry years are copied from the filtered maps (03); the other years are
//   classified with one Random Forest trained on samples from all dry years
//   (region 12: only from the first dry year, 1986),
//   and constrained by the neighbouring dry years ("anchoring").
//
// METHODOLOGY:
//   1. Stable samples from the DT maps (02-1) inside/outside the inventory,
//      plus the complementary samples drawn by hand (general and by period).
//   2. Extract mosaic values of every training year for those samples and train a
//      single Random Forest (params.trees).
//   3. For each non-dry year, classify the preliminary mosaic (01-1). A pixel
//      can only be glacier if it is glacier in the previous OR next filtered
//      dry year; otherwise it becomes non-glacier.
//   4. Years without a usable mosaic repeat the previous year; years inside
//      gapInicial repeat the year given in usarAnio.
//   5. Export one multiband image (one band per year).
//
// INPUT:
//   - Geometry imports (empty here; draw your own):
//       Glaciar, No_glaciar, Glaciar_P1, No_glaciar_P1, Glaciar_P2, No_glaciar_P2
//   - DT/Glacier-{region}-{year}-{versionDT}                 (02-1)
//   - RF-FILTRADO/GLACIER-FILT-R{region}-{year}-v3           (03)
//   - REFILLED_MOSAICS/Mosaic_{region}_{year}_final_v1       (01-4)
//   - RAW_MOSAICS/Mosaic-{region}-{year}-{mosaicSuffix}      (01-1)
//   - Glacier inventory, study regions, SRTM (public).
//
// OUTPUT:
//   - RF-EXTENDIDO/GLACIER-EXT-R{region}-{anioInicio}-{anioFin}-v{version}
//     bands classification_YYYY (34 glacier, 25 non-glacier, 0 no data).
//
// PREVIOUS STEP: 03-1-dry_year_filters.js (+ 03-2 / 03-3 if used)
// NEXT STEP:     05-1-F1_gap_fill.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// regionGlacier, versionDT (02-1), anioInicio / anioFin and version must
// stay consistent across the pipeline: 05-x read GLACIER-EXT-R{r}-{start}-{end}-v{version}.
//
// 🔁 REPLACE (samples): the geometry imports at the top of the script are
// empty. Draw your complementary samples (FeatureCollections of points or
// polygons): Glaciar / No_glaciar (all dry years) and Glaciar_P1 /
// No_glaciar_P1, Glaciar_P2 / No_glaciar_P2 (only the dry years of period
// 1 or 2 in regionConfig). Usually the same samples as in 02-2.
var params = {
    'regionGlacier': 1,    // CHANGE PER REGION (1, 2, 3, 4, 5, 12)
    'versionDT': 2,        // version of the DT classifications from 02-1
    'pais': 'Argentina',
    'trees': 100,
    'samples': [750, 4250],
    'version': 2,
    'exportar': true,
    'anioInicio': 1986,
    'anioFin': 2025
};

// Samples per region
var samplesConfig = {
  1: [750, 4250],
  2: [750, 4250],
  3: [750, 4250],
  4: [1700, 3300],
  5: [3243, 1700],
  12: [750, 4250]
};
params.samples = samplesConfig[params.regionGlacier];

// --- Regional configuration ---
var regionConfig = {
  1:  { name: 'AD',  years: [1986, 2001, 2004, 2008, 2014, 2020, 2024],
        periodo1: [1986, 2001, 2004],
        periodo2: [2008, 2014, 2020, 2024],
        mosaicSuffix: '2', gapInicial: null },
  2:  { name: 'Cen', years: [1986, 1999, 2005, 2010, 2015, 2019, 2024],
        periodo1: [1986, 1999],
        periodo2: [2005, 2010, 2015, 2019, 2024],
        mosaicSuffix: '2', gapInicial: null },
  3:  { name: 'PN',  years: [1986, 1999, 2005, 2009, 2014, 2021, 2024],
        periodo1: [1986, 1999, 2005],
        periodo2: [2009, 2014, 2021, 2024],
        mosaicSuffix: '2',
        gapInicial: {desde: 1987, hasta: 1996, usarAnio: 1986} },
  4:  { name: 'PS',  years: [1998, 2007, 2012, 2016, 2021],
        periodo1: [1998, 2007],
        periodo2: [2012, 2016, 2021],
        mosaicSuffix: '2',
        gapInicial: {desde: 1986, hasta: 1997, usarAnio: 1998} },
  5:  { name: 'TdF', years: [2004, 2017],
        periodo1: [2004],
        periodo2: [2017],
        mosaicSuffix: '2',
        gapInicial: {desde: 1986, hasta: 2003, usarAnio: 2004} },
  12: { name: 'DO',  years: [1986, 1991, 1996, 2000, 2005, 2010, 2015, 2019, 2024],
        periodo1: [1986, 1991, 1996, 2000],
        periodo2: [2005, 2010, 2015, 2019, 2024],
        mosaicSuffix: '3', gapInicial: null,
        soloPrimerAnioSeco: true }
};

var currentConfig = regionConfig[params.regionGlacier];
var aniosSecos = currentConfig.years;
var primerAnioSeco = aniosSecos[0];

// Dry years whose mosaics train the Random Forest: all of them, or only the
// first one (region 12).
var aniosEntrenamiento = currentConfig.soloPrimerAnioSeco ? [primerAnioSeco] : aniosSecos;


// ============================================================
// SECTION 2 — STUDY AREA
// ============================================================
// 🔁 REPLACE: Study-region polygons (FeatureCollection) with an integer
// property 'Region' holding the region id used in this script.
// MapBiomas Argentina uses 6 glaciological regions (ids 1, 2, 3, 4, 5, 12).
var AssetRegions = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_regions';
// 🔁 REPLACE: Raster version of the study regions: one band whose pixel
// value is the region id (same ids as the vector regions asset).
var AssetRegionsRaster = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/RASTER/glacier_regions';
var region = ee.FeatureCollection(AssetRegions).filterMetadata('Region', 'equals', params.regionGlacier);
var regionRaster = ee.Image(AssetRegionsRaster).eq(params.regionGlacier).selfMask();

// ============================================================
// SECTION 3 — INPUT DATA
// ============================================================
// Filtered dry-year classifications (03), refilled (01-4) and raw (01-1)
// mosaics, the output folder, the glacier inventory and SRTM slope.
// 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
// script so the outputs of one step match the inputs of the next
// (see docs/assets.md).
var pathFiltrado = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/RF-FILTRADO/';
var pathRefilled = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/MOSAICS/REFILLED_MOSAICS/';
var pathRaw = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/MOSAICS/RAW_MOSAICS/';
var pathExtendido = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/RF-EXTENDIDO/';

var proyeccionReferencia = ee.Image(pathFiltrado + 'GLACIER-FILT-R' +
    params.regionGlacier + '-' + primerAnioSeco + '-v3').projection();

var inventarioGlaciares = ee.FeatureCollection(
    // 🔁 REPLACE: Glacier inventory polygons (FeatureCollection).
    // Argentina: National Glacier Inventory (Inventario Nacional de Glaciares, IANIGLA),
    // https://www.glaciaresargentinos.gob.ar
    // Public global alternative in GEE: ee.FeatureCollection('GLIMS/20230607').
    'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_inventory');



// Public DEM (SRTM 30 m), used for the slope band.
var dem = ee.Image("USGS/SRTMGL1_003");
var slope = ee.Terrain.slope(dem).rename('slope');

var variables = [
    'swir1_median', 'nir_median', 'red_median',
    "blue_median_dry", "green_median_dry",
    "red_median_dry", "nir_median_dry",
    "swir1_median_dry", "swir2_median_dry",
    "ndwimf_median_dry", "ndsi_median_dry",
    "ndsi_median_wet", "ndsi_min",
    'slope', "gv", "npv", "soil", "cloud", "snow", "shade"
];

// ============================================================
// SECTION 4 — HELPER TO LOAD + PROCESS A MOSAIC (RAW or REFILLED)
// ============================================================
// modules/Sma-fractions.js (included in this repository) — provides:
//   smafractions.getFractions(mosaic) -> mosaic + SMA fraction bands
//   (gv, npv, soil, cloud, snow, shade) computed from the median bands.
// 🔁 REPLACE: Path to the modules/ folder of this repository in your GEE
// Code Editor: 'users/YOUR-GEE-USERNAME/YOUR-REPO:modules/<Module>.js'.
var smafractions = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/Sma-fractions.js');

var procesarMosaico = function(rawImg) {
    return smafractions.getFractions(rawImg.addBands(slope));
};

var cargarMosaicoRefilled = function(anio) {
    var asset = pathRefilled + 'Mosaic_' + params.regionGlacier + '_' + anio + '_final_v1';
    return procesarMosaico(ee.Image(asset));
};

// ============================================================
// SECTION 5 — LOAD DT CLASSIFICATIONS (for stable pixels)
// ============================================================
var getRegionClassificationsManual = function(regionId, years) {
  // 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
  // script so the outputs of one step match the inputs of the next
  // (see docs/assets.md).
  var baseAssetPath = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/DT/';
  var classifications = years.map(function(year) {
    var assetId = baseAssetPath + 'Glacier-' + regionId + '-' + year + '-' + params.versionDT;
    return ee.Image(assetId).select('classification').set('year', year);
  });
  return ee.ImageCollection(classifications);
};

var regionClassifications = getRegionClassificationsManual(params.regionGlacier, aniosSecos);
var GlacierCol3 = regionClassifications.toBands().rename(
  regionClassifications.aggregate_array('year').map(function(year) {
    return ee.String('classification_').cat(ee.Number(year).format());
  })
);

// ============================================================
// SECTION 6 — HELPER FUNCTIONS
// ============================================================
var getStablePixels = function (image, classes) {
  var bandNames = image.bandNames();
  var images = [];
  classes.forEach(function(classId){
    var previousBand = image.select([bandNames.get(0)]).eq(classId);
    var singleClass = ee.Image(
      bandNames.slice(1).iterate(
        function(bandName, previousBand) {
          bandName = ee.String(bandName);
          return image.select(bandName).eq(classId).multiply(previousBand);
        },
        previousBand
      )
    );
    singleClass = singleClass.updateMask(singleClass.eq(1)).multiply(classId);
    images.push(singleClass);
  });
  var allStable = ee.Image();
  for(var i = 0; i < classes.length; i++)
    allStable = allStable.blend(images[i]);
  return allStable;
};

// ============================================================
// SECTION 7 — GENERATE STABLE SAMPLES (once; their locations are fixed)
// ============================================================

var classes = ee.List.sequence(1, 34).getInfo();
var stablePixels = getStablePixels(GlacierCol3, classes);
stablePixels = stablePixels.updateMask(regionRaster).rename("reference");

var stableGlacier = stablePixels.updateMask(stablePixels.eq(34));
var stableNoGlacier = stablePixels.updateMask(stablePixels.eq(25));

var inventarioImage = ee.Image(0).byte().paint({
    featureCollection: inventarioGlaciares,
    color: 1
});

stableGlacier = stableGlacier.updateMask(inventarioImage.eq(1));
stableNoGlacier = stableNoGlacier.updateMask(inventarioImage.eq(0));

var stablePixelsFiltered = stableGlacier.unmask(0).add(stableNoGlacier.unmask(0)).selfMask();

var puntosEstables = stablePixelsFiltered
    .addBands(ee.Image.pixelLonLat())
    .stratifiedSample({
        numPoints: 0,
        classBand: 'reference',
        region: region.geometry().bounds(),
        scale: 30,
        seed: 1,
        geometries: true,
        dropNulls: true,
        classValues: [34, 25],
        classPoints: params.samples
    });


// ============================================================
// SECTION 8 — COMPLEMENTARY SAMPLES — general + by period
// ============================================================

// General: used in EVERY dry year
var puntosCompGenerales = ee.FeatureCollection([]);
if (Glaciar.size().gt(0).getInfo()) {
    puntosCompGenerales = puntosCompGenerales.merge(
        Glaciar.map(function(feat) { return feat.set('reference', 34); })
    );
}
if (No_glaciar.size().gt(0).getInfo()) {
    puntosCompGenerales = puntosCompGenerales.merge(
        No_glaciar.map(function(feat) { return feat.set('reference', 25); })
    );
}

// Period 1: used only in the years of period 1
var puntosCompP1 = ee.FeatureCollection([]);
if (Glaciar_P1.size().gt(0).getInfo()) {
    puntosCompP1 = puntosCompP1.merge(
        Glaciar_P1.map(function(feat) { return feat.set('reference', 34); })
    );
}
if (No_glaciar_P1.size().gt(0).getInfo()) {
    puntosCompP1 = puntosCompP1.merge(
        No_glaciar_P1.map(function(feat) { return feat.set('reference', 25); })
    );
}

// Period 2: used only in the years of period 2
var puntosCompP2 = ee.FeatureCollection([]);
if (Glaciar_P2.size().gt(0).getInfo()) {
    puntosCompP2 = puntosCompP2.merge(
        Glaciar_P2.map(function(feat) { return feat.set('reference', 34); })
    );
}
if (No_glaciar_P2.size().gt(0).getInfo()) {
    puntosCompP2 = puntosCompP2.merge(
        No_glaciar_P2.map(function(feat) { return feat.set('reference', 25); })
    );
}

// Helper: which period samples apply to a given dry year
var getCompPorAnio = function(anioSeco) {
    // Region 12 uses the general samples only
    if (currentConfig.soloPrimerAnioSeco) return ee.FeatureCollection([]);
    if (currentConfig.periodo1.indexOf(anioSeco) !== -1) return puntosCompP1;
    if (currentConfig.periodo2.indexOf(anioSeco) !== -1) return puntosCompP2;
    return ee.FeatureCollection([]);
};
// ============================================================
// SECTION 9 — EXTRACT FEATURES FROM THE TRAINING YEARS AND CONCATENATE
// ============================================================

var trainingPorAnio = aniosEntrenamiento.map(function(anioSeco) {
    var periodo = (currentConfig.periodo1.indexOf(anioSeco) !== -1) ? 'P1' :
                  (currentConfig.periodo2.indexOf(anioSeco) !== -1) ? 'P2' : 'N/A';
    var mosaico = cargarMosaicoRefilled(anioSeco);
    var mosaicForClass = mosaico.select(variables);
    
    // Stable samples: always apply
    var trainEstables = mosaicForClass.sampleRegions({
        collection: puntosEstables,
        properties: ['reference'],
        scale: 30,
        tileScale: 4
    }).map(function(feat) {
        return feat.set('year_source', anioSeco).set('tipo', 'estable');
    });
    
    // GENERAL complementary samples: always apply
    var trainCompGen = mosaicForClass.sampleRegions({
        collection: puntosCompGenerales,
        properties: ['reference'],
        scale: 30,
        tileScale: 4
    }).map(function(feat) {
        return feat.set('year_source', anioSeco).set('tipo', 'comp_general');
    });
    
    // PERIOD complementary samples: only those of the matching period
    var compPeriodo = getCompPorAnio(anioSeco);
    var trainCompPer = mosaicForClass.sampleRegions({
        collection: compPeriodo,
        properties: ['reference'],
        scale: 30,
        tileScale: 4
    }).map(function(feat) {
        return feat.set('year_source', anioSeco).set('tipo', 'comp_' + periodo.toLowerCase());
    });
    
    return trainEstables.merge(trainCompGen).merge(trainCompPer);
});

// Concatenate all FeatureCollections
var trainingCombinado = ee.FeatureCollection(trainingPorAnio).flatten();

// ============================================================
// SECTION 10 — TRAIN THE RF
// ============================================================

var clasificadorRF = ee.Classifier.smileRandomForest({
    numberOfTrees: params.trees,
    variablesPerSplit: 1
}).train({
    features: trainingCombinado,
    classProperty: 'reference',
    inputProperties: variables
});


// ============================================================
// SECTION 11 — LOAD ANCHORS: FILTERED dry-year classifications
// ============================================================

var anclasGlaciar = {};
aniosSecos.forEach(function(anioSeco) {
    var assetId = pathFiltrado + 'GLACIER-FILT-R' + params.regionGlacier +
                  '-' + anioSeco + '-v3';
    anclasGlaciar[anioSeco] = ee.Image(assetId).eq(34);
});

// ============================================================
// SECTION 12 — FUNCTIONS TO FIND THE ADJACENT DRY YEARS
// ============================================================
var anioSecoAnterior = function(anio) {
    var anterior = null;
    for (var i = 0; i < aniosSecos.length; i++) {
        if (aniosSecos[i] <= anio) anterior = aniosSecos[i];
    }
    return anterior;
};

var anioSecoPosterior = function(anio) {
    for (var i = 0; i < aniosSecos.length; i++) {
        if (aniosSecos[i] >= anio) return aniosSecos[i];
    }
    return null;
};

// ============================================================
// SECTION 13 — YEAR-BY-YEAR CLASSIFICATION + ANCHORING
// ============================================================

var todasLasBandas = [];
var nombresBandas = [];

for (var anio = params.anioInicio; anio <= params.anioFin; anio++) {
    var nombreBanda = 'classification_' + anio;
    nombresBandas.push(nombreBanda);
    
    // CASE 1: year inside the initial gap
    if (currentConfig.gapInicial &&
        anio >= currentConfig.gapInicial.desde &&
        anio <= currentConfig.gapInicial.hasta) {
        todasLasBandas.push(null);
        continue;
    }
    
    // CASE 2: dry year
    if (aniosSecos.indexOf(anio) !== -1) {
        var assetSeco = pathFiltrado + 'GLACIER-FILT-R' + params.regionGlacier +
                        '-' + anio + '-v3';
        todasLasBandas.push(ee.Image(assetSeco).rename(nombreBanda));
        continue;
    }
    
    // CASE 3: regular non-dry year
    var rawAssetId = pathRaw + 'Mosaic-' + params.regionGlacier + '-' + anio +
                     '-' + currentConfig.mosaicSuffix;
    
    // Check that the mosaic has the required bands
    var mosaicoOk = true;
    try {
        var bandasMosaico = ee.Image(rawAssetId).bandNames().getInfo();
        if (bandasMosaico.indexOf('blue_median_dry') === -1) {
            mosaicoOk = false;
        }
    } catch (e) {
        mosaicoOk = false;
    }
    
    if (!mosaicoOk) {
        var bandaAnterior = todasLasBandas[todasLasBandas.length - 1];
        if (bandaAnterior) {
            todasLasBandas.push(bandaAnterior.rename(nombreBanda));
        } else {
            todasLasBandas.push(null);
        }
        continue;
    }
    
    var mosaicForClass = procesarMosaico(ee.Image(rawAssetId)).select(variables);
    var clasificado = mosaicForClass.classify(clasificadorRF);
    
    // Anchoring: G in year Y only if it was G in the previous OR next dry year
    var anioAntSeco = anioSecoAnterior(anio);
    var anioPosSeco = anioSecoPosterior(anio);
    
    var anclaCombinada;
    if (anioAntSeco !== null && anioPosSeco !== null) {
        anclaCombinada = anclasGlaciar[anioAntSeco].or(anclasGlaciar[anioPosSeco]);
    } else if (anioAntSeco !== null) {
        anclaCombinada = anclasGlaciar[anioAntSeco];
    } else if (anioPosSeco !== null) {
        anclaCombinada = anclasGlaciar[anioPosSeco];
    } else {
        anclaCombinada = ee.Image(0);
    }
    
    var clasificadoConAncla = clasificado.where(
        clasificado.eq(34).and(anclaCombinada.not()), 25
    );
    
    clasificadoConAncla = clasificadoConAncla
        .updateMask(regionRaster)
        .unmask(0)
        .rename(nombreBanda)
        .toInt8()
        .reproject(proyeccionReferencia.atScale(30));
    
    todasLasBandas.push(clasificadoConAncla);
}

// ============================================================
// SECTION 14 — POST-PROCESSING: fill the initial gap
// ============================================================
if (currentConfig.gapInicial) {
    var anioFuente = currentConfig.gapInicial.usarAnio;
    var idxFuente = anioFuente - params.anioInicio;
    var bandaFuente = todasLasBandas[idxFuente];
    
    for (var a = currentConfig.gapInicial.desde; a <= currentConfig.gapInicial.hasta; a++) {
        var idx = a - params.anioInicio;
        var nb = 'classification_' + a;
        todasLasBandas[idx] = bandaFuente.rename(nb);
    }
}

// ============================================================
// SECTION 15 — BUILD THE MULTIBAND IMAGE
// ============================================================
var stackFinal = ee.Image(todasLasBandas);

// ============================================================
// SECTION 16 — EXPORT
// ============================================================
if (params.exportar) {
    var regionBounds = region.geometry().bounds(1000);
    var nombreAsset = 'GLACIER-EXT-R' + params.regionGlacier + '-' +
                      params.anioInicio + '-' + params.anioFin +
                      '-v' + params.version;
    
    var exportImg = stackFinal
        .set('region', params.regionGlacier)
        .set('region_nombre', currentConfig.name)
        .set('anio_inicio', params.anioInicio)
        .set('anio_fin', params.anioFin)
        .set('version', params.version)
        .set('pais', params.pais)
        .set('metodo', 'RF-EXTENDIDO-CON-ANCLAJE')
        .set('training_years', aniosEntrenamiento.join(','))
        .set('anclaje', 'glaciar_si_es_glaciar_en_seco_anterior_o_posterior')
        .set('mosaic_suffix', currentConfig.mosaicSuffix);
    
    Export.image.toAsset({
        image: exportImg,
        description: nombreAsset,
        // 🔁 REPLACE: Output asset (folder set in pathExtendido, Section 3;
        // keep it consistent with 05-1).
        assetId: pathExtendido + nombreAsset,
        scale: 30,
        pyramidingPolicy: {'.default': 'mode'},
        maxPixels: 1e13,
        // 🔁 REPLACE (via Section 2): regionBounds = bounding box of your
        // study region (1 km error margin).
        region: regionBounds
    });
    
}
