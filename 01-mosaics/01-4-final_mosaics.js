// ============================================================
// MapBiomas Argentina · Glaciers | Script 01-4 — Final (refilled) dry-year mosaics
// ============================================================
//
// DESCRIPTION:
//   Creates the final mosaic of each dry year by replacing, inside every
//   refill polygon exported in 01-3, the preliminary mosaic with the chosen
//   Landsat scene or with the mosaic of another year.
//
// METHODOLOGY:
//   1. Load the preliminary mosaic of each dry year (01-1).
//   2. Load the refill polygons of that year (version = year).
//   3. For each polygon, build the source image (scene processed with the
//      same indices and SMA fractions, bands renamed to the mosaic names, or
//      the mosaic of another year) and paste the common bands inside it.
//   4. Export the refilled mosaic.
//
// INPUT:
//   - RAW_MOSAICS/Mosaic-{region}-{year}-{version_preliminar}   (01-1)
//   - POLYGONS_REFILL/Poligonos_relleno_region_{region}_v{year}  (01-3)
//   - Study regions (vector + raster).
//
// OUTPUT:
//   - REFILLED_MOSAICS/Mosaic_{region}_{year}_final_v{version_final}
//
// PREVIOUS STEP: 01-3-export_refill_polygons.js
// NEXT STEP:     02-1-decision_tree.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// region and version_preliminar must match 01-1 (region 12: version 3);
// version_final must match
// the version read by 02-1 / 02-2 / 04-1 (Mosaic_{r}_{year}_final_v1).

var CONFIG = {
    region: 4,                    // Study region (id in the regions asset)
    version_preliminar: 2,        // Version of the preliminary mosaics
    version_final: 1,             // Version of the final mosaics to export
    
    // DRY YEARS: define here the base-mosaic years to process
    // The polygon version matches the year (e.g. v2016 for year 2016)
    años_secos: [
        1998, 
        2007, 
        2012, 
        2016, 
        2021
    ],
    
    
    // Export control
    exportar: true,               // true = export the final mosaics
    exportar_solo_año: null       // null = all, or a specific year (e.g. 2016)
};

// ============================================================
// SECTION 2 — STUDY AREA AND ASSET PATHS
// ============================================================
// PATHS holds both the study-region assets and the mosaic folders read and
// written by this step (kept in one object).

var PATHS = {
    // 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
    // script so the outputs of one step match the inputs of the next
    // (see docs/assets.md).
    mosaicos_preliminares: 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/MOSAICS/RAW_MOSAICS/',
    poligonos_relleno: 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/MOSAICS/POLYGONS_REFILL/',
    mosaicos_finales: 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/MOSAICS/REFILLED_MOSAICS/',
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
    .filterMetadata('Region', 'equals', CONFIG.region);
    
var regionRaster = ee.Image(PATHS.regiones_raster)
    .eq(CONFIG.region)
    .selfMask();

// ============================================================
// SECTION 3 — INPUT DATA: LANDSAT MODULES
// ============================================================
// Modules of this repository (modules/) used to process refill scenes:
//   BandNames.js       bns.get(bandId) -> {bandNames, newNames}: renames
//                      Landsat Collection 2 bands to common names.
//   SpectralIndexes.js ind.getNDSI / getNDWImf / getCSI / getANDSI(image)
//                      -> image with the index band added.
//   SmaAndNdfi.js      sma.endmembers, sma.getFractions(image, endmembers),
//                      sma.getNDFI(image) -> spectral unmixing fractions.
//

// 🔁 REPLACE: Path to the modules/ folder of this repository in your GEE
// Code Editor: 'users/YOUR-GEE-USERNAME/YOUR-REPO:modules/<Module>.js'.
var bns = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/BandNames.js');
var ind = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/SpectralIndexes.js');
var sma = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/SmaAndNdfi.js');

var collectionIds = {
    'l4': 'LANDSAT/LT04/C02/T1_L2',
    'l5': 'LANDSAT/LT05/C02/T1_L2',
    'l7': 'LANDSAT/LE07/C02/T1_L2',
    'l8': 'LANDSAT/LC08/C02/T1_L2',
    'lx': 'LANDSAT/LT05/C02/T1_L2'
};

var bandIds = {
    'LANDSAT/LT04/C02/T1_L2': 'l4_sr2',
    'LANDSAT/LT05/C02/T1_L2': 'l5_sr2',
    'LANDSAT/LE07/C02/T1_L2': 'l7_sr2',
    'LANDSAT/LC08/C02/T1_L2': 'l8_sr2',
};

var endmembers = {
    'l4': sma.endmembers['landsat-4'],
    'l5': sma.endmembers['landsat-5'],
    'l7': sma.endmembers['landsat-7'],
    'l8': sma.endmembers['landsat-8'],
    'lx': sma.endmembers['landsat-5'],
};

// Scale-factor function
var scaleFactors = function(image) {
    var optical = ['blue', 'green', 'red', 'nir', 'swir1', 'swir2'];
    var opticalBands = image.select(optical).multiply(0.0000275).add(-0.2).multiply(10000);
    var thermalBand = image.select('temp*').multiply(0.00341802).add(149.0);
    return image.addBands(opticalBands, null, true).addBands(thermalBand, null, true);
};

// ============================================================
// SECTION 4 — FUNCTIONS TO PROCESS THE REFILL SOURCES
// ============================================================

// Loads and processes a single Landsat image
var procesarImagenLandsat = function(imageId, geometria) {
    
    var sensorPrefix = imageId.substring(0, 4);
    var sensorMap = {
        'LC08': 'l8',
        'LC09': 'l8',
        'LE07': 'l7',
        'LT05': 'l5',
        'LT04': 'l4'
    };
    var sensor = sensorMap[sensorPrefix];
    
    var collectionId = collectionIds[sensor];
    var imagePath = collectionId + '/' + imageId;
    
    var image = ee.Image(imagePath);
    var bandId = bandIds[collectionId];
    var bands = bns.get(bandId);
    
    image = image.select(bands.bandNames, bands.newNames);
    image = scaleFactors(image);
    
    image = ind.getNDSI(image);
    image = ind.getNDWImf(image);
    image = ind.getCSI(image);
    image = ind.getANDSI(image);
    
    image = sma.getFractions(image, endmembers[sensor]);
    image = sma.getNDFI(image);
    
    // RENAME BANDS TO MATCH THE MOSAIC
    var bandMapping = {
        'blue': 'blue_median_dry',
        'green': 'green_median_dry',
        'red': 'red_median_dry',
        'nir': 'nir_median_dry',
        'swir1': 'swir1_median_dry',
        'swir2': 'swir2_median_dry',
        'ndsi': 'ndsi_min',
        'ndwimf': 'ndwimf_median_dry',
        'csi': 'csi_median_dry',
        'andsi': 'andsi_median_dry',
        'gv': 'gv',
        'npv': 'npv',
        'soil': 'soil',
        'cloud': 'cloud',
        'shade': 'shade',
        'gvs': 'gvs',
        'ndfi': 'ndfi'
    };
    
    var bandasDisponibles = image.bandNames().getInfo();
    var bandasOriginales = [];
    var bandasNuevas = [];
    
    bandasDisponibles.forEach(function(banda) {
        if (bandMapping[banda]) {
            bandasOriginales.push(banda);
            bandasNuevas.push(bandMapping[banda]);
        }
    });
    
    image = image.select(bandasOriginales, bandasNuevas);
    
    return image.clip(geometria);
};

// Loads the mosaic of another year
var cargarMosaico = function(yearMosaico, geometria) {
    
    var mosaicoPath = PATHS.mosaicos_preliminares + 
                     'Mosaic-' + CONFIG.region + '-' + yearMosaico + '-' + CONFIG.version_preliminar;
    
    var mosaico = ee.Image(mosaicoPath).clip(geometria);
    
    return mosaico;
};

// ============================================================
// SECTION 5 — REFILL EACH DRY-YEAR MOSAIC AND EXPORT
// ============================================================
// One iteration per dry year; the export (step 4 of the loop) runs inside
// the loop, one task per year.


CONFIG.años_secos.forEach(function(año) {


    // ====================================================================
    // 1. LOAD THE PRELIMINARY MOSAIC
    // ====================================================================
    
    var mosaicoPreliminarPath = PATHS.mosaicos_preliminares + 
                               'Mosaic-' + CONFIG.region + '-' + año + '-' + CONFIG.version_preliminar;
    
    var mosaicoPreliminar;
    try {
        mosaicoPreliminar = ee.Image(mosaicoPreliminarPath).updateMask(regionRaster);
    } catch(e) {
        return;
    }


    // ====================================================================
    // 2. LOAD THIS YEAR'S POLYGONS (version = year)
    // ====================================================================
    
    var poligonosPath = PATHS.poligonos_relleno + 
                       'Poligonos_relleno_region_' + CONFIG.region + '_v' + año;
    
    var poligonosAño;
    var tienePoligonos = false;
    
    try {
        poligonosAño = ee.FeatureCollection(poligonosPath);
        var numPoligonos = poligonosAño.size().getInfo();
        
        if (numPoligonos > 0) {
            tienePoligonos = true;
        } else {
            // No polygons for this year: the preliminary mosaic is kept as is.
        }
    } catch(e) {
        // No polygon table for this year: the preliminary mosaic is kept.
    }
    
    // ====================================================================
    // 3. BUILD THE FINAL MOSAIC
    // ====================================================================
    
    var mosaicoFinal = mosaicoPreliminar;
    
    if (tienePoligonos) {


        // ================================================================
        // PROCESS EACH POLYGON AND REFILL
        // ================================================================
        
        var poligonosList = poligonosAño.toList(1000); // Increased to 1000
        var numPoligonos = poligonosAño.size().getInfo();
        
        for (var i = 0; i < numPoligonos; i++) {
            var poligonoFeature = ee.Feature(poligonosList.get(i));
            var props = poligonoFeature.toDictionary().getInfo();
            
            // Read properties with default values
            var sourceType = props.source_type;
            var sourceId = props.source_id;
            var geom = poligonoFeature.geometry();
            
            // Normalize source_type (accept 'mosaic' or 'Mosaico')
            if (sourceType) {
                sourceType = sourceType.toLowerCase();
            }


            try {
                var imagenRelleno;
                
                // Landsat image or mosaic?
                if (sourceType === 'landsat_image') {
                    // Process a single image
                    imagenRelleno = procesarImagenLandsat(sourceId, geom);
                    
                } else if (sourceType === 'mosaic' || sourceType === 'mosaico') {
                    // Load the mosaic of another year
                    var yearMosaico = parseInt(sourceId.replace('mosaic_', '').replace('Mosaic_', ''));
                    imagenRelleno = cargarMosaico(yearMosaico, geom);
                    
                } else {
                    continue;
                }


                // Replace the area in the mosaic
                var bandasMosaico = mosaicoPreliminar.bandNames();
                var bandasRelleno = imagenRelleno.bandNames();
                
                var bandasComunes = bandasMosaico.filter(
                    ee.Filter.inList('item', bandasRelleno)
                );
                
                var mosaicoParcial = mosaicoFinal.select(bandasComunes);
                var rellenoParcial = imagenRelleno.select(bandasComunes);
                
                var maskPoligono = ee.Image.constant(1).clip(geom).mask();
                
                var mosaicoParcialActualizado = mosaicoParcial.where(
                    maskPoligono,
                    rellenoParcial
                );
                
                mosaicoFinal = mosaicoFinal.addBands(
                    mosaicoParcialActualizado,
                    bandasComunes.getInfo(),
                    true
                );


            } catch(e) {
                // A polygon whose source cannot be built is skipped.
            }
        }


    } else {
        // No refill polygons: the final mosaic equals the preliminary one.
    }
    
    // ====================================================================
    // 4. EXPORT THE FINAL MOSAIC
    // ====================================================================
    
    var debeExportar = CONFIG.exportar && 
                      (CONFIG.exportar_solo_año === null || CONFIG.exportar_solo_año === año);
    
    if (debeExportar) {
        
        var mosaicExport = mosaicoFinal.set({
            'year': año,
            'region': CONFIG.region,
            'version_final': CONFIG.version_final,
            'version_preliminar': CONFIG.version_preliminar,
            'tipo': 'final_con_relleno',
            'tiene_rellenos': tienePoligonos,
            'num_rellenos': tienePoligonos ? numPoligonos : 0
        });
        
        var exportName = 'Mosaic_' + CONFIG.region + '_' + año + '_final_v' + CONFIG.version_final;
        var assetPath = PATHS.mosaicos_finales + exportName;
        
        Export.image.toAsset({
            image: mosaicExport,
            description: exportName,
            // 🔁 REPLACE: Output asset (folder set in PATHS.mosaicos_finales;
            // keep it consistent with the next step).
            assetId: assetPath,
            scale: 30,
            pyramidingPolicy: {'.default': 'mean'},
            maxPixels: 1e13,
            // 🔁 REPLACE (via Section 2): region is the bounding box of your
            // study region.
            region: region.geometry().bounds()
        });
        
    }
    
});
