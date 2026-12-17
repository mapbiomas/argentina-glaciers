/**** Start of imports. If edited, may not auto-convert in the playground. ****/
var Glaciar = /* color: #5af2ff */ee.FeatureCollection([]),
    No_glaciar = /* color: #d63000 */ee.FeatureCollection([]),
    Glaciar_P1 = /* color: #00ffff */ee.FeatureCollection([]),
    No_glaciar_P1 = /* color: #ff8800 */ee.FeatureCollection([]),
    Glaciar_P2 = /* color: #0000ff */ee.FeatureCollection([]),
    No_glaciar_P2 = /* color: #98ff00 */ee.FeatureCollection([]);
/***** End of imports. If edited, may not auto-convert in the playground. *****/

// ============================================================
// MapBiomas Argentina · Glaciers | Script 02-2 — Random Forest classification of dry years
// ============================================================
//
// DESCRIPTION:
//   Final glacier classification of the dry years of one region with a
//   Random Forest trained on stable pixels (from the DT maps of 02-1, checked
//   against the glacier inventory) plus complementary samples drawn by hand.
//   Optional "bad-area" polygons replace a year with a better year inside them.
//
// METHODOLOGY:
//   1. Stable pixels: pixels with the same DT class in every dry year of the
//      period; glacier must fall inside the inventory, non-glacier outside.
//   2. Stratified sample of stable pixels (params.samples = [glacier, non]).
//   3. Add complementary samples: Glaciar / No_glaciar (all years) and
//      Glaciar_P1 / No_glaciar_P1, Glaciar_P2 / No_glaciar_P2 (only the years
//      of period 1 or 2 defined in regionConfig).
//   4. Train a Random Forest (params.trees) per year on the refilled mosaic +
//      slope + SMA fractions and classify.
//   5. Inside each polygon of poligonosMalos, replace the bad year with the
//      good year; mask to the region (0 outside) and export.
//
// INPUT:
//   - Geometry imports (empty here; draw your own points/polygons):
//       Glaciar, No_glaciar, Glaciar_P1, No_glaciar_P1, Glaciar_P2, No_glaciar_P2
//     and optional Malo_{badYear}_x_{goodYear} polygons.
//   - DT/Glacier-{region}-{year}-{versionDT}               (02-1)
//   - REFILLED_MOSAICS/Mosaic_{region}_{year}_final_v1      (01-4)
//   - Glacier inventory, study regions, SRTM (public).
//
// OUTPUT:
//   - RF/GLACIER-R{region}-{year}, band 'classification' (34/25, 0 outside).
//
// HOW TO RUN: run once with params.periodoActual = 1 and once with 2.
//
// NOTE: samplesConfig is keyed by region id. For a new region, add an entry
//   with [glacier, non-glacier] sample counts.
//
// PREVIOUS STEP: 02-1-decision_tree.js
// NEXT STEP:     03-1-dry_year_filters.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// regionGlacier and versionDT must match 02-1; the RF outputs are read by
// 03-1 / 04-1 using the same region id. Keep them consistent.
//
// 🔁 REPLACE (samples): the geometry imports at the top of the script are
// empty. Draw 3 sets of complementary samples in the Code Editor:
// 1. Glaciar, No_glaciar = samples for the WHOLE period
// 2. Glaciar_P1, No_glaciar_P1 = samples ONLY for period 1 (e.g. 1986-2004)
// 3. Glaciar_P2, No_glaciar_P2 = samples ONLY for period 2 (e.g. 2005-2024)
// Each must be a FeatureCollection of points or polygons (no class property
// needed: the class is assigned by the script).


var params = {
    'regionGlacier': 3,  // CHANGE PER REGION (1, 2, 3, 4, 5, 12)
    'versionDT': 2,      // version of the DT classifications from 02-1
    'pais': 'Argentina', 
    'trees': 100,
    'samples': [750, 4250],  // [glacier, non-glacier] - updated automatically
    'version':2,
    'exportar': true,
    'cloud': 20,
    'exportar_RF_puro': false,
    // Period system
    'usarPeriodos': true,   // true = use samples by period, false = use only general samples
    'periodoActual': 1      // 1 = early period (86-04), 2 = recent period (05-24)
};

// SAMPLE SIZE PER REGION
// Keys are the region ids. Region 12 uses the same samples as region 1.
var samplesConfig = {
  1:  [750, 4250],    // [glacier, non-glacier] - Desert Andes (AD)
  2:  [750, 4250],    // Central Andes (Cen)
  3:  [750, 4250],    // Northern Patagonia (PN)
  4:  [1700, 3300],   // Southern Patagonia (PS)
  5:  [3243, 1700],   // Tierra del Fuego and islands (TdF)
  12: [750, 4250]     // Eastern Deserts (DO), same as region 1
};

// Update samples according to the region
params.samples = samplesConfig[params.regionGlacier];

// REGIONAL CONFIGURATION - YEARS AND PERIODS PER REGION
var regionConfig = {
  1: {
    name: 'AD',  // Desert Andes
    season: 'Summer', 
    years: [1986, 2001, 2004, 2008, 2014, 2020, 2024],
    periodo1: [1986, 2001, 2004],        // Years of period 1
    periodo2: [2008, 2014, 2020, 2024],  // Years of period 2
    startDate: '-01-01',
    endDate: '-03-31'
  },
  12: {
    name: 'DO',
    season: 'Winter',
    years: [1986, 1991, 1996, 2000, 2005, 2010, 2015, 2019, 2024],
    periodo1: [1986, 1991, 1996, 2000],
    periodo2: [2005, 2010, 2015, 2019, 2024],
    startDate: '-08-01',
    endDate: '-10-31'
  },
  2: {
    name: 'Cen',
    season: 'Summer', 
    years: [1986, 1999, 2005, 2010, 2015, 2019, 2024],
    periodo1: [1986, 1999],
    periodo2: [2005, 2010, 2015, 2019, 2024],
    startDate: '-01-01',
    endDate: '-03-31'
  },
  3: {
    name: 'PN',
    season: 'Summer',
    years: [1986, 1999, 2005, 2009, 2014, 2021, 2024],
    periodo1: [1986, 1999, 2005],
    periodo2: [2009, 2014, 2021, 2024],
    startDate: '-01-01',
    endDate: '-03-31'
  },
  4: {
    name: 'PS',
    season: 'Summer',
    years: [1998, 2007, 2012, 2016, 2021],
    periodo1: [1998, 2007],
    periodo2: [2012, 2016, 2021],
    startDate: '-01-01',
    endDate: '-03-31'
  },
  5: {
    name: 'TdF',
    season: 'Summer',
    years: [2004, 2017],
    periodo1: [2004],
    periodo2: [2017],
    startDate: '-01-01',
    endDate: '-03-31'
  }
};

var currentRegionConfig = regionConfig[params.regionGlacier];

// Decide which years to process according to the selected period
var yearsToProcess = currentRegionConfig.years;
if (params.usarPeriodos) {
    if (params.periodoActual === 1) {
        yearsToProcess = currentRegionConfig.periodo1;
    } else if (params.periodoActual === 2) {
        yearsToProcess = currentRegionConfig.periodo2;
    }
}


var variables = [
    'swir1_median', 'nir_median', 'red_median',
    "blue_median_dry", "green_median_dry", 
    "red_median_dry", "nir_median_dry", 
    "swir1_median_dry", "swir2_median_dry",
    "ndwimf_median_dry", "ndsi_median_dry", 
    "ndsi_median_wet", "ndsi_min",
    'slope', "gv", "npv", "soil", "cloud", "snow", "shade"
];

var AllYearsSensors = [
    [1986,  'l5',      70,     1100,      1000],
    [1987,  'l5',      70,     1100,      1000],
    [1988,  'l5',      70,     1100,      1000],
    [1989,  'l5',      70,     1100,      1000],
    [1990,  'l5',      70,     1100,      1000],
    [1991,  'l5',      70,     1100,      1000],
    [1992,  'l5',      70,     1100,      1000],
    [1993,  'l5',      70,     1100,      1000],
    [1994,  'l5',      70,     1100,      1000],
    [1995,  'l5',      70,     1100,      1000],
    [1996,  'l5',      70,     1100,      1000],
    [1997,  'l5',      70,     1100,      1000],
    [1998,  'l5',      70,     1100,      1000],
    [1999,  'l5',      70,     1100,      1000],
    [2000,  'l5',      70,     1100,      1000], 
    [2001,  'l5',      70,     1100,      1000], 
    [2002,  'l5',      70,     1100,      1000], 
    [2003,  'l5',      70,     1100,      1000], 
    [2004,  'l5',      70,     1100,      1000], 
    [2005,  'l5',      70,     1100,      1000], 
    [2006,  'l5',      70,     1100,      1000], 
    [2007,  'l5',      70,     1100,      1000], 
    [2008,  'l5',      70,     1100,      1000], 
    [2009,  'l5',      70,     1100,      1000], 
    [2010,  'l5',      70,     1100,      1000], 
    [2011,  'l5',      70,     1100,      1000], 
    [2012,  'lx',      70,     1100,      1000], 
    [2013,  'l8',      70,     1100,      1000], 
    [2014,  'l8',      70,     1100,      1000], 
    [2015,  'l8',      70,     1100,      1000], 
    [2016,  'l8',      70,     1100,      1000], 
    [2017,  'l8',      70,     1100,      1000], 
    [2018,  'l8',      70,     1100,      1000], 
    [2019,  'l8',      70,     1100,      1000], 
    [2020,  'l8',      70,     1100,      1000],
    [2021,  'l8',      70,     1100,      1000],
    [2022,  'l8',      70,     1100,      1000],
    [2023,  'l8',      70,     1100,      1000],
    [2024,  'l8',      70,     1100,      1000]
];

// ============================================================
// SECTION 2 — STUDY AREA
// ============================================================
// The region objects (region, regionRaster) are built further down, right
// before the stable-pixel functions.

// 🔁 REPLACE: Study-region polygons (FeatureCollection) with an integer
// property 'Region' holding the region id used in this script.
// MapBiomas Argentina uses 6 glaciological regions (ids 1, 2, 3, 4, 5, 12).
var AssetRegions = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_regions';
// 🔁 REPLACE: Raster version of the study regions: one band whose pixel
// value is the region id (same ids as the vector regions asset).
var AssetRegionsRaster = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/RASTER/glacier_regions';

// ============================================================
// SECTION 3 — INPUT DATA
// ============================================================
// Glacier inventory, DT classifications of 02-1 (stable pixels), SRTM slope
// and, inside the per-year loop, the refilled mosaics of 01-4.

// 🔁 REPLACE: Glacier inventory polygons (FeatureCollection).
// Argentina: National Glacier Inventory (Inventario Nacional de Glaciares, IANIGLA),
// https://www.glaciaresargentinos.gob.ar
// Public global alternative in GEE: ee.FeatureCollection('GLIMS/20230607').
var inventarioGlaciares = ee.FeatureCollection('projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_inventory');

var getRegionClassificationsManual = function(regionId, years) {
  // 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
  // script so the outputs of one step match the inputs of the next
  // (see docs/assets.md).
  var baseAssetPath = 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/DT/';
  
  var classifications = years.map(function(year) {
    var assetId = baseAssetPath + 'Glacier-' + regionId + '-' + year + '-' + params.versionDT;
    return ee.Image(assetId)
      .select('classification')
      .set('year', year)
      .set('region', regionId);
  });
  
  return ee.ImageCollection(classifications);
};

var regionId = params.regionGlacier;
var regionClassifications = getRegionClassificationsManual(regionId, yearsToProcess);


var savedPointsGlaciar;
var savedPointsNoGlaciar;
    
var GlacierCol3 = regionClassifications.toBands().rename(
  regionClassifications.aggregate_array('year').map(function(year) {
    return ee.String('classification_').cat(ee.Number(year).format());
  })
);


// Public DEM (SRTM 30 m), used for the slope band.
var dem = ee.Image("USGS/SRTMGL1_003");
var slope = ee.Terrain.slope(dem).rename('slope');

var region = ee.FeatureCollection(AssetRegions).filterMetadata('Region', 'equals', params.regionGlacier);
var regionRaster = ee.Image(AssetRegionsRaster).eq(params.regionGlacier).selfMask();


// ============================================================
// SECTION 4 — STABLE PIXELS AND SAMPLE FUNCTIONS
// ============================================================

var getStablePixels = function (image, classes) {
  var bandNames = image.bandNames();
  var images = [];

  classes.forEach(function(classId){
      var previousBand = image.select([bandNames.get(0)]).eq(classId);
          
      var singleClass = ee.Image(
        bandNames.slice(1).iterate(
            function( bandName, previousBand ) {
              bandName = ee.String( bandName );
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

var getSamples = function(reference, mosaic, points) {
    var training = reference.addBands(mosaic).sampleRegions({
          collection: points,
          properties: ['reference'],
          scale: 30,
          geometries: true,
          tileScale: 4
    });
    
    return { points: points, training: training };
};

// ============================================================
// FUNCTION TO GET COMPLEMENTARY SAMPLES BY PERIOD
// ============================================================
var obtenerMuestrasComplementarias = function(MosaicForClass, periodoNum) {
    var puntosComplementarios = ee.FeatureCollection([]);
    var hayMuestras = false;


    // GENERAL SAMPLES (for the whole period)
    if (Glaciar.size().gt(0).getInfo()) {
        var puntosGlaciar = Glaciar.map(function(feat) {
            return feat.set('reference', 34).set('tipo', 'general');
        });
        puntosComplementarios = puntosComplementarios.merge(puntosGlaciar);
        hayMuestras = true;
    }
    
    if (No_glaciar.size().gt(0).getInfo()) {
        var puntosNoGlaciar = No_glaciar.map(function(feat) {
            return feat.set('reference', 25).set('tipo', 'general');
        });
        puntosComplementarios = puntosComplementarios.merge(puntosNoGlaciar);
        hayMuestras = true;
    }


    // PERIOD-SPECIFIC SAMPLES
    if (periodoNum === 1) {
        if (Glaciar_P1.size().gt(0).getInfo()) {
            var puntosGlaciarP1 = Glaciar_P1.map(function(feat) {
                return feat.set('reference', 34).set('tipo', 'periodo1');
            });
            puntosComplementarios = puntosComplementarios.merge(puntosGlaciarP1);
            hayMuestras = true;
        }
        
        if (No_glaciar_P1.size().gt(0).getInfo()) {
            var puntosNoGlaciarP1 = No_glaciar_P1.map(function(feat) {
                return feat.set('reference', 25).set('tipo', 'periodo1');
            });
            puntosComplementarios = puntosComplementarios.merge(puntosNoGlaciarP1);
            hayMuestras = true;
        }


    } else if (periodoNum === 2) {
        if (Glaciar_P2.size().gt(0).getInfo()) {
            var puntosGlaciarP2 = Glaciar_P2.map(function(feat) {
                return feat.set('reference', 34).set('tipo', 'periodo2');
            });
            puntosComplementarios = puntosComplementarios.merge(puntosGlaciarP2);
            hayMuestras = true;
        }
        
        if (No_glaciar_P2.size().gt(0).getInfo()) {
            var puntosNoGlaciarP2 = No_glaciar_P2.map(function(feat) {
                return feat.set('reference', 25).set('tipo', 'periodo2');
            });
            puntosComplementarios = puntosComplementarios.merge(puntosNoGlaciarP2);
            hayMuestras = true;
        }
        
    }
    
    if (!hayMuestras) {
        return null;
    }
    
    // Extract mosaic values
    var trainingComplementario = MosaicForClass.sampleRegions({
        collection: puntosComplementarios,
        properties: ['reference', 'tipo'],
        scale: 30,
        tileScale: 4
    });


    return trainingComplementario;
};
// ============================================================
// SECTION 5 — REPLACEMENT POLYGONS AND YEARS TO PROCESS
// ============================================================
// --- Replacement polygons Malo_X_x_Y ---
// 🔁 REPLACE (optional): draw your own polygons where a year is badly
// classified and list them here.
// List here every Malo polygon defined as an import.
// Format: { anioMalo: <year to fix>, anioBueno: <source year>, geom: <variable> }

var poligonosMalos = [
    // Example: draw a polygon named Malo_2021_x_2014 and uncomment:
    // { anioMalo: 2021, anioBueno: 2014, geom: Malo_2021_x_2014 },
];

// --- Years to process (current period + bonus years for cross-period replacements) ---
// To the years of the current period we add the "good years" that belong to another period
// but are needed for the replacements.

var aniosBonus = [];
poligonosMalos.forEach(function(p) {
    // If the bad year is in the current period and the good year is NOT in the current period
    if (yearsToProcess.indexOf(p.anioMalo) !== -1 && 
        yearsToProcess.indexOf(p.anioBueno) === -1 &&
        aniosBonus.indexOf(p.anioBueno) === -1) {
        aniosBonus.push(p.anioBueno);
    }
});


// Full list of years to classify (current period + bonus)
var aniosTotales = yearsToProcess.concat(aniosBonus);

// Filter AllYearsSensors to include every needed year
var YearsSensors = AllYearsSensors.filter(function(yearSensor) {
    return aniosTotales.indexOf(yearSensor[0]) !== -1;
});


// --- Find the period a year belongs to ---
var getPeriodoDelAnio = function(anio) {
    if (currentRegionConfig.periodo1.indexOf(anio) !== -1) return 1;
    if (currentRegionConfig.periodo2.indexOf(anio) !== -1) return 2;
    return null;
};

// --- Dictionaries that keep the classifications in memory ---
var clasificacionesEnMemoria = {};
var sensoresPorAnio = {};

// ============================================================
// SECTION 6 — RANDOM FOREST CLASSIFICATION BY YEAR
// ============================================================
YearsSensors.forEach(function(yearsensor) {
    var anioActual = yearsensor[0];


    var param = { 'satellite': yearsensor[1] };
    
    // Decide which period to use for this year's complementary samples
    var periodoDelAnio = getPeriodoDelAnio(anioActual);
    
    // LOAD PRE-BUILT MOSAIC
    // 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
    // script so the outputs of one step match the inputs of the next
    // (see docs/assets.md).
    var mosaicAssetPath = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/MOSAICS/REFILLED_MOSAICS/';
    var mosaicAssetName = 'Mosaic_' + params.regionGlacier + '_' + anioActual + '_final_v1';
    var fullMosaicPath = mosaicAssetPath + mosaicAssetName;


    var Mosaic = ee.Image(fullMosaicPath);
    Mosaic = Mosaic.addBands(slope);
    
    // modules/Sma-fractions.js (included in this repository) — provides:
    //   smafractions.getFractions(mosaic) -> mosaic + SMA fraction bands
    //   (gv, npv, soil, cloud, snow, shade) computed from the median bands.
    // 🔁 REPLACE: Path to the modules/ folder of this repository in your GEE
    // Code Editor: 'users/YOUR-GEE-USERNAME/YOUR-REPO:modules/<Module>.js'.
    var smafractions = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/Sma-fractions.js');
    Mosaic = smafractions.getFractions(Mosaic);


    // Stable pixels
    var classes = ee.List.sequence(1, 34).getInfo();
    var stablePixels = getStablePixels(GlacierCol3, classes);
    stablePixels = stablePixels.updateMask(regionRaster).rename("reference");
    
    // FILTER BY THE NATIONAL INVENTORY
    var stableGlacier = stablePixels.updateMask(stablePixels.eq(34));
    var stableNoGlacier = stablePixels.updateMask(stablePixels.eq(25));
    
    var inventarioImage = ee.Image(0).byte().paint({
            featureCollection: inventarioGlaciares,
            color: 1
        });
    
    stableGlacier = stableGlacier.updateMask(inventarioImage.eq(1));
    stableNoGlacier = stableNoGlacier.updateMask(inventarioImage.eq(0));
    
    var stablePixelsFiltered = stableGlacier.unmask(0).add(stableNoGlacier.unmask(0)).selfMask();
    
    // Random forest with filtered samples
    var points = stablePixelsFiltered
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


    var MosaicForClass = Mosaic.select(variables);
    var trainingSamples = getSamples(stablePixelsFiltered, MosaicForClass, points);
    var training = trainingSamples.training;

    // ========================================================================
    // ADD COMPLEMENTARY SAMPLES ACCORDING TO THE YEAR'S PERIOD
    // ========================================================================
    var trainingCombinado = training;
    
    if (params.usarPeriodos && periodoDelAnio !== null) {
        var muestrasComplementarias = obtenerMuestrasComplementarias(MosaicForClass, periodoDelAnio);
        if (muestrasComplementarias !== null) {
            trainingCombinado = training.merge(muestrasComplementarias);
        }
    } else {
        if (Glaciar.size().gt(0).getInfo() || No_glaciar.size().gt(0).getInfo()) {
            var muestrasGenerales = obtenerMuestrasComplementarias(MosaicForClass, 0);
            if (muestrasGenerales !== null) {
                trainingCombinado = training.merge(muestrasGenerales);
            }
        }
    }
    
    // ========================================================================
    // CLASSIFICATION WITH COMPLEMENTARY SAMPLES
    // ========================================================================
    var classifier_con_MC = ee.Classifier.smileRandomForest({
        numberOfTrees: params.trees, 
        variablesPerSplit: 1
    }).train({
        features: trainingCombinado,
        classProperty: 'reference',
        inputProperties: variables
    });
    
    var classified_con_MC = MosaicForClass.classify(classifier_con_MC);
    
    // KEEP IN MEMORY
    clasificacionesEnMemoria[anioActual] = classified_con_MC;
    sensoresPorAnio[anioActual] = param.satellite;


    savedPointsGlaciar = points.filter(ee.Filter.eq('reference', 34));
    savedPointsNoGlaciar = points.filter(ee.Filter.eq('reference', 25));
    
});


// ============================================================
// SECTION 7 — REPLACEMENTS AND EXPORT
// ============================================================

// Only the years of the current period are processed (bonus years were only needed for replacements)
yearsToProcess.forEach(function(anioActual) {
    
    var sensor = sensoresPorAnio[anioActual];
    var clasificacionFinal = clasificacionesEnMemoria[anioActual];
    
    // Find Malo polygons where anioMalo == anioActual
    var reemplazosDeEsteAnio = poligonosMalos.filter(function(p) {
        return p.anioMalo === anioActual;
    });
    
    if (reemplazosDeEsteAnio.length === 0) {
        // No replacement polygons for this year.
    } else {
        
        reemplazosDeEsteAnio.forEach(function(reemplazo) {
            
            var clasifBuena = clasificacionesEnMemoria[reemplazo.anioBueno];
            
            if (!clasifBuena) {
                return;
            }
            
            // Polygon mask
            var fcReemplazo = ee.FeatureCollection([ee.Feature(reemplazo.geom)]);
            var maskReemplazo = ee.Image(0).byte().paint({
                featureCollection: fcReemplazo,
                color: 1
            });
            
            // Replace inside the polygon
            clasificacionFinal = clasificacionFinal.where(maskReemplazo.eq(1), clasifBuena);
        });
    }
    
    // After applying every replacement
    clasificacionFinal = clasificacionFinal
      .updateMask(regionRaster)   // masks outside the region
      .unmask(0)          // masked pixels become 0
      .rename('classification');


    var regionBounds = region.geometry().bounds(1000);
    // ========================================================================
    // EXPORT TO RF
    // ========================================================================
    if (params.exportar) {
        
        var ClasificationExport = clasificacionFinal.toInt8()
            .set('region', params.regionGlacier)
            .set('year', anioActual)
            .set('version', params.version)
            .set('pais', params.pais)
            .set('satellite', sensor)
            .set('metodo', 'RF-FINAL-CON-REEMPLAZOS')
            .set('periodo', params.usarPeriodos ? params.periodoActual : 0)
            .set('season', currentRegionConfig.season)
            .set('n_reemplazos', reemplazosDeEsteAnio.length);
        
        Export.image.toAsset({
            image: ClasificationExport,
            description: 'GLACIER' + '-R' + params.regionGlacier + '-' + anioActual,
            // 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
            // script so the outputs of one step match the inputs of the next
            // (see docs/assets.md).
            assetId: 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/RF/' +
                     'GLACIER' + '-R' + params.regionGlacier + '-' + anioActual,
            scale: 30,
            pyramidingPolicy: {'.default': 'mode'},
            maxPixels: 1e13,
            // 🔁 REPLACE (via Section 2): regionBounds = bounding box of your
            // study region (1 km error margin).
            region: regionBounds
        });
        
    }
});
