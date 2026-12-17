// ============================================================
// MapBiomas Argentina · Glaciers | Script 01-1 — Preliminary annual mosaics
// ============================================================
//
// DESCRIPTION:
//   Builds the annual Landsat mosaic of one region for every year in
//   YearsSensors and exports it as an asset (RAW_MOSAICS). These mosaics are
//   the base for the dry-year refill (01-2 to 01-4) and for the extension of
//   the series to non-dry years (04).
//
// METHODOLOGY:
//   1. For each [year, sensor, cloud cover, ...] row, getImages() builds the
//      Surface Reflectance mosaic for the selected season (no cloud/shadow
//      mask, Argentina v2 method).
//   2. Years with no images produce an empty, fully masked image.
//   3. The mosaic is masked to the region and exported with its metadata.
//
// INPUT:
//   - Study regions (vector + raster) with the region id.
//   - Landsat 5/7/8 Collection 2 Level-2 (public, read by modules/).
//
// OUTPUT:
//   - RAW_MOSAICS/Mosaic-{region}-{year}-{version}  (multiband ee.Image)
//
// HOW TO RUN: set params.regionGlacier, the season dates and
//   params.exportar_mosaicos = true, then run all tasks.
//
// PREVIOUS STEP: none
// NEXT STEP:     01-2-select_refill_images.js (dry years) and
//                04-1-series_extension.js (other years)
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// regionGlacier and version must stay consistent across the pipeline:
// later steps read these mosaics by region id and version.
//
// Season used to build the annual mosaics. MapBiomas Argentina uses the
// austral summer (January-March) for regions 1-5. For region 12 (Eastern
// Deserts) use August-October: 'fechaInicio': '-08-01', 'fechaFin': '-10-31'.
// Region 12 also needs 'version': 3, because 04-1 reads its preliminary
// mosaics with the suffix '-3' (mosaicSuffix in regionConfig).
var params = {
    'regionGlacier': 1,        // Change per region
    'pais': 'Argentina',       // Options: 'Argentina', 'Chile'
    'shadowSum': 3500, 
    'version': 2,
    'exportar_mosaicos': false,  // true to export the mosaics
    // Mosaic season (see note): austral summer for regions 1-5
    'fechaInicio': '-01-01',
    'fechaFin': '-03-31'
};

// --- Years, sensors and parameters ---
// Format: [YEAR, SENSOR, <=Cloud, >=ndsi_min, >=nir_dry, >=red_dry, >=frec_ndsi]
// The thresholds are stored as image metadata.

var YearsSensors = [
    // Landsat 5 (1986-2011) - early-period parameters
    [1986,  'l5',   70,  105,  1800,  900,  1],
    [1987,  'l5',   70,  105,  1800,  900,  1],
    [1988,  'l5',   70,  105,  1800,  900,  1],
    [1989,  'l5',   70,  105,  1800,  900,  1],
    [1990,  'l5',   70,  105,  1800,  900,  1],
    [1991,  'l5',   70,  105,  1800,  900,  1],
    [1992,  'l5',   70,  105,  1800,  900,  1],
    [1993,  'l5',   70,  105,  1800,  900,  1],
    [1994,  'l5',   70,  105,  1800,  900,  1],
    [1995,  'l5',   70,  105,  1800,  900,  1],
    [1996,  'l5',   70,  105,  1800,  900,  1],
    [1997,  'l5',   70,  105,  1800,  900,  1],
    [1998,  'l5',   70,  105,  1800,  900,  1],
    [1999,  'l5',   70,  105,  1800,  900,  1],
    [2000,  'l5',   70,  105,  1800,  900,  1],
    [2001,  'l5',   70,  105,  1800,  900,  1],
    [2002,  'l5',   70,  105,  1800,  900,  1],
    [2003,  'l5',   70,  105,  1800,  900,  1],
    [2004,  'l5',   70,  105,  1800,  900,  1],
    [2005,  'l5',   70,  105,  1800,  900,  1],
    [2006,  'l5',   70,  105,  1800,  900,  1],
    [2007,  'l5',   70,  105,  1800,  900,  1],
    [2008,  'l5',   70,  105,  1800,  900,  1],
    [2009,  'l5',   70,  105,  1800,  900,  1],
    [2010,  'l5',   70,  105,  1800,  900,  1],
    [2011,  'l5',   70,  105,  1800,  900,  1],
    
    // Transition period (2012) - L5+L7
    [2012,  'lx',   70,  105,  1800,  900,  1],
    
    // Landsat 8 (2013-2019) - early-period parameters
    [2013,  'l8',   70,  105,  1800,  900,  1],
    [2014,  'l8',   70,  105,  1800,  900,  1],
    [2015,  'l8',   70,  105,  1800,  900,  1],
    [2016,  'l8',   70,  105,  1800,  900,  1],
    [2017,  'l8',   70,  105,  1800,  900,  1],
    [2018,  'l8',   70,  105,  1800,  900,  1],
    [2019,  'l8',   70,  105,  1800,  900,  1],
    
    // Landsat 8 (2020-2025) - recent-period parameters
    // NDSI=115, NIR=1000, RED=900
    // Precision: 0.9997, Sensitivity: 0.799, F0.5: 0.952
    [2020,  'l8',   70,  115,  1000,  900,  1],
    [2021,  'l8',   70,  115,  1000,  900,  1],
    [2022,  'l8',   70,  115,  1000,  900,  1],
    [2023,  'l8',   70,  115,  1000,  900,  1],
    [2024,  'l8',   70,  115,  1000,  900,  1],
    [2025,  'l8',   70,  115,  1000,  900,  1]
];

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

var region = ee.FeatureCollection(AssetRegions)
    .filterMetadata('Region', 'equals', params.regionGlacier);
var regionRaster = ee.Image(AssetRegionsRaster)
    .eq(params.regionGlacier)
    .selfMask();

// ============================================================
// SECTION 3 — INPUT DATA (LANDSAT VIA MODULES)
// ============================================================
// modules/GetImages_am_adapt.js (included in this repository) — provides:
//   getImages.getImages(param, extraArgs, region)
//     Builds the Landsat Collection 2 Level-2 mosaic for the season
//     param.t0–param.t1 and sensor param.satellite ('l5', 'l7', 'l8', 'lx').
//     Returns [mosaic ee.Image, list of the images used].
//
// 🔁 REPLACE: Path to the modules/ folder of this repository in your GEE
// Code Editor: 'users/YOUR-GEE-USERNAME/YOUR-REPO:modules/<Module>.js'.
var getImages = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/GetImages_am_adapt.js');

// ============================================================
// SECTION 4 — ANNUAL MOSAICS AND EXPORT
// ============================================================
// The export runs inside the per-year loop (one task per year), so the
// processing and export steps share this section.

YearsSensors.forEach(function(yearsensor) {
    
    var tree = {
        ndsi_min: yearsensor[3],
        nir_dry: yearsensor[4],
        red_dry: yearsensor[5],
        frec_ndsi: yearsensor[6]
    };
    
    var param = {
        't0': yearsensor[0] + params.fechaInicio,
        't1': yearsensor[0] + params.fechaFin,
        'satellite': yearsensor[1],
        'cloud_cover': yearsensor[2],
        'pais': params.pais,
        'regionMosaic': params.regionGlacier,
        'shadowSum': params.shadowSum
    };
    
    // Get images and mosaic
    var ImagesYear = getImages.getImages(param, [], region);
    var MosaicRaw = ImagesYear[0];
    var Collection = ee.ImageCollection(ImagesYear[1]);
    var imageCount = Collection.size();
    
    // Continue only if there are images
    var condition = imageCount.gt(0);
    
    var Mosaic = ee.Image(
        ee.Algorithms.If(
            condition,
            MosaicRaw.updateMask(regionRaster),
            ee.Image().updateMask(ee.Image(0)) // empty image
        )
    );


    // Export the mosaic if enabled
    if (params.exportar_mosaicos) {
        // Add metadata to the mosaic
        var MosaicExport = Mosaic.set({
            'year': yearsensor[0],
            'sensor': yearsensor[1],
            'region': params.regionGlacier,
            'version': params.version,
            'pais': params.pais,
            'image_count': imageCount,
            'ndsi_threshold': tree.ndsi_min,
            'nir_threshold': tree.nir_dry,
            'red_threshold': tree.red_dry
        });
        
        Export.image.toAsset({
            image: MosaicExport,
            description: 'Mosaic-' + params.regionGlacier + '-' + yearsensor[0] + '-' + params.version,
            // 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
            // script so the outputs of one step match the inputs of the next
            // (see docs/assets.md).
            assetId: 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/MOSAICS/RAW_MOSAICS/' + 
                    'Mosaic-' + params.regionGlacier + '-' + yearsensor[0] + '-' + params.version,
            scale: 30,
            pyramidingPolicy: {
                '.default': 'mean'
            },
            maxPixels: 1e13,
            // 🔁 REPLACE (via Section 2): export region = your study area.
            region: region.geometry().bounds()
        });
    }
});
