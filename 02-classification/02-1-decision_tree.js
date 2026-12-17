// ============================================================
// MapBiomas Argentina · Glaciers | Script 02-1 — Decision-tree classification of dry years
// ============================================================
//
// DESCRIPTION:
//   Classifies glacier / non-glacier on the refilled mosaics of the dry years
//   with an empirical decision tree (thresholds on minimum NDSI, dry-season
//   NIR and red, and NDSI frequency). These DT maps are used only to find
//   stable pixels that feed the Random Forest training (02-2 and 04-1).
//
// METHODOLOGY:
//   1. Load the refilled mosaic of each year (fallback: preliminary mosaic).
//   2. Count, per pixel, how many scenes of the season pass the NDSI threshold.
//   3. Glacier (34) if ndsi_min, nir_median_dry and red_median_dry are above
//      their thresholds and the scene count >= frec_ndsi; otherwise
//      non-glacier (25); 27 where there is no mosaic data.
//
// INPUT:
//   - REFILLED_MOSAICS/Mosaic_{region}_{year}_final_v{version_mosaico} (01-4)
//   - Landsat C2 SR (through modules/GetImages_am_adapt.js)
//   - Study regions (vector + raster).
//
// OUTPUT:
//   - DT/Glacier-{region}-{year}-{version_clasif}, band 'classification'
//     (34 glacier, 25 non-glacier, 27 no data), int8.
//
// PREVIOUS STEP: 01-4-final_mosaics.js
// NEXT STEP:     02-2-random_forest_dry_years.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// regionGlacier, version_mosaico (01-4) and version_clasif (read as
// versionDT by 02-2 and 04-1) must stay consistent across the pipeline.
//
// Season used to build the annual mosaics. MapBiomas Argentina uses the
// austral summer (January-March) for regions 1-5. For region 12 (Eastern
// Deserts) use August-October: 'fechaInicio': '-08-01', 'fechaFin': '-10-31'.
var params = {
    'regionGlacier': 4,        // Study region (id in the regions asset)
    'pais': 'Argentina', 
    'version_mosaico': 1,      // Version of the final mosaics
    'version_clasif': 2,       // Version of the classification to export
    'exportar': true,          // true = export
    // Season used to count the NDSI frequency (see note above)
    'fechaInicio': '-01-01',
    'fechaFin': '-03-31'
};

// --- Years and decision-tree thresholds ---
// Format: [YEAR, SENSOR, <=Cloud, >=ndsi_min, >=nir_dry, >=red_dry, >=frec_ndsi]
// Landsat sensors: l5 (1985-2012), l7 (1999-2020), lx (L5+L7, 1999-2013), l8 (2013+)
// One row per dry year of the region. The rows below are those of region 4.

// ------------------------------------------------------------------------
// Thresholds optimized by MapBiomas Argentina (Glaciers Collection 1), obtained
// by maximizing F0.5 against stable inventory samples:
//   Region | Period        | ndsi_min | nir_dry | red_dry
//   1      | 2000-2019     | 135      | 1800    | 900
//   1      | 2020-2024     | 115      | 1700    | 900
//   2      | 2000-2019     | 105      | 1800    | 900
//   2      | 2020-2024     | 115      | 1000    | 900
//   3      | 2000-2019     | 115      | 1800    | 900
//   3      | 2020-2024     | 115      | 1800    | 900
//   4      | 2000-2019     | 115      | 1800    | 1100
//   4      | 2020-2024     | 115      | 1700    | 900
//   5      | 2000-2019     | 105      | 1700    | 900
//   5      | 2020-2024     | 115      | 1000    | 900
// For another region, calibrate your own thresholds.
// ------------------------------------------------------------------------
var YearsSensors = [
    // Early period (until 2019): NDSI=115, NIR=1800, RED=1100
    // Precision: 0.926, Sensitivity: 0.898, F0.5: 0.921
    [1998,  'l5',   70,  115,  1800, 1100,  1],
    [2007,  'l5',   70,  115,  1800, 1100,  1],
    [2012,  'lx',   70,  115,  1800, 1100,  1],
    [2016,  'l8',   70,  115,  1800, 1100,  1],

    // Recent period (from 2020): NDSI=115, NIR=1700, RED=900
    [2021,  'l8',   70,  115,  1700,  900,  1]
];

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// PATHS holds the study-region assets and the folders read/written here.

var PATHS = {
    // 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
    // script so the outputs of one step match the inputs of the next
    // (see docs/assets.md).
    mosaicos_finales: 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/MOSAICS/REFILLED_MOSAICS/',
    mosaicos_preliminares: 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/MOSAICS/RAW_MOSAICS/',
    clasificaciones: 'projects/YOUR-PROJECT/assets/GLACIER/CLASIFICATION/DT/',
    // 🔁 REPLACE: Study-region polygons (FeatureCollection) with an integer
    // property 'Region' holding the region id used in this script.
    // MapBiomas Argentina uses 6 glaciological regions (ids 1, 2, 3, 4, 5, 12).
    regiones_vector: 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_regions',
    // 🔁 REPLACE: Raster version of the study regions: one band whose pixel
    // value is the region id (same ids as the vector regions asset).
    regiones_raster: 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/RASTER/glacier_regions'
};

// Load region
var region = ee.FeatureCollection(PATHS.regiones_vector)
    .filterMetadata('Region', 'equals', params.regionGlacier); 

var regionRaster = ee.Image(PATHS.regiones_raster)
    .eq(params.regionGlacier)
    .selfMask();


// ============================================================
// SECTION 3 — INPUT DATA: LANDSAT MODULE
// ============================================================
// modules/GetImages_am_adapt.js (included in this repository) is used only
// to rebuild the season's scene collection and count the NDSI frequency:
//   getImages.getImages(param, extraArgs, region)
//     -> [mosaic ee.Image, list of the Landsat images of the season].
//

// 🔁 REPLACE: Path to the modules/ folder of this repository in your GEE
// Code Editor: 'users/YOUR-GEE-USERNAME/YOUR-REPO:modules/<Module>.js'.
var getImages = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/GetImages_am_adapt.js');

// ============================================================
// SECTION 4 — DECISION TREE PER YEAR AND EXPORT
// ============================================================
// One iteration per row of YearsSensors; the export (step 4 of the loop)
// runs inside the loop, one task per year.


YearsSensors.forEach(function(yearsensor) {
    
    var year = yearsensor[0];
    var sensor = yearsensor[1];
    var cloudCover = yearsensor[2];
    var tree = {
        ndsi_min: yearsensor[3],   // >= ndsi_min
        nir_dry: yearsensor[4],    // >= nir_dry
        red_dry: yearsensor[5],    // >= red_dry
        frec_ndsi: yearsensor[6]   // >= frec_ndsi
    };


    // ====================================================================
    // 1. LOAD THE FINAL REFILLED MOSAIC
    // ====================================================================
    
    var mosaicoPath = PATHS.mosaicos_finales + 
                     'Mosaic_' + params.regionGlacier + '_' + year + '_final_v' + params.version_mosaico;
    
    var Mosaic;
    var mosaicoCargado = false;
    
    try {
        Mosaic = ee.Image(mosaicoPath).updateMask(regionRaster);
        mosaicoCargado = true;
    } catch(e) {
        // If the final mosaic does not exist, try to load the preliminary one.
        
        var mosaicoPrePath = PATHS.mosaicos_preliminares + 
                            'Mosaic-' + params.regionGlacier + '-' + year + '-2';
        try {
            Mosaic = ee.Image(mosaicoPrePath).updateMask(regionRaster);
            mosaicoCargado = true;
        } catch(e2) {
            return;
        }
    }


    // ====================================================================
    // 2. COMPUTE COUNTBANDDATA (NDSI frequency)
    // ====================================================================
    
    var param = {
        't0': year + params.fechaInicio,
        't1': year + params.fechaFin,
        'satellite': sensor,
        'cloud_cover': cloudCover,
        'pais': params.pais,
        'regionMosaic': params.regionGlacier,
        'shadowSum': 3500
    };
    
    var ImagesYear = getImages.getImages(param, [], region);
    var Collection = ee.ImageCollection(ImagesYear[1]);


    // ndsi_min is the minimum of the season, so where it passes the threshold
    // every valid observation passes too: counting valid observations gives the
    // number of scenes above the threshold.
    var CountBandData = Collection.select('ndsi')
        .map(function(image) {
            return image.gte(tree.ndsi_min);
        })
        .count()
        .updateMask(regionRaster);


    // ====================================================================
    // 3. APPLY THE DECISION TREE
    // ====================================================================
    
    var Glacier = Mosaic.select('ndsi_min').gte(tree.ndsi_min)
        .and(Mosaic.select('nir_median_dry').gte(tree.nir_dry))
        .and(Mosaic.select('red_median_dry').gte(tree.red_dry))
        .and(CountBandData.gte(tree.frec_ndsi))
        .multiply(34)
        .updateMask(regionRaster);
    
    Glacier = ee.Image(27)
        .where(Mosaic.select('red_median_dry'), 25)
        .where(Glacier.eq(34), 34)
        .updateMask(regionRaster);


    var Classification = Glacier.rename('classification');
    
    Classification = Classification.toInt8()
        .set('region', params.regionGlacier)
        .set('year', year)
        .set('version', params.version_clasif)
        .set('pais', params.pais)
        .set('mosaico_version', params.version_mosaico)
        .set('mosaico_tipo', 'refilled');


    // ====================================================================
    // 4. EXPORT THE CLASSIFICATION
    // ====================================================================
    
    if (params.exportar) {
        
        var exportName = 'Glacier-' + params.regionGlacier + '-' + year + '-' + params.version_clasif;
        var assetPath = PATHS.clasificaciones + exportName;
        
        Export.image.toAsset({
            image: Classification,
            description: exportName,
            // 🔁 REPLACE: Output asset (folder set in PATHS.clasificaciones;
            // keep it consistent with 02-2 and 04-1).
            assetId: assetPath,
            scale: 30,
            pyramidingPolicy: {
                '.default': 'mode'
            },
            maxPixels: 1e13,
            // 🔁 REPLACE (via Section 2): export region = your study area.
            region: region.geometry().bounds()
        });
        
    }
    
});
