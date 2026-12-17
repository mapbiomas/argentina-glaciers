// ============================================================
// MapBiomas Argentina · Glaciers | Script 01-3 — Export refill polygons
// ============================================================
//
// DESCRIPTION:
//   Collects the refill polygons you drew for one region and one target year
//   and exports them as a FeatureCollection. Each polygon says which source
//   (a single Landsat scene or the mosaic of another year) will replace the
//   preliminary mosaic inside it. 01-4 reads this table.
//
// METHODOLOGY:
//   1. Draw the polygons in the Code Editor and NAME them with one of these
//      patterns (the name is parsed to get the source and the target year):
//        - Landsat scene:  LC08_231093_20230205_2021   (scene id _ target year)
//                          LC08_231093_20230205_2021_2 (optional _n suffix)
//        - Other mosaic:   mosaic2014_2012             (source year _ target year)
//                          mosaic2014_2012_3
//   2. List the names in NOMBRES_POLIGONOS (GEE does not expose variable
//      names at runtime, so they are repeated as strings).
//   3. Rectangles are converted to polygons; names that do not match a
//      pattern are skipped.
//
// INPUT:
//   - Geometry imports drawn by you (none are included in this repository).
//
// OUTPUT:
//   - POLYGONS_REFILL/Poligonos_relleno_region_{region}_v{version}
//     (version = target year, the convention expected by 01-4)
//
// PREVIOUS STEP: 01-2-select_refill_images.js
// NEXT STEP:     01-4-final_mosaics.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// region must match the region id used in 01-1 and 01-4; version must be
// the TARGET YEAR of the polygons (01-4 reads Poligonos_relleno_region_{r}_v{year}).

var CONFIG_EXPORT = {
    activar: true,  // Set to true to export
    region: 4,      // Region number
    version: 2012,     // Export version = target year (01-4 reads _v{year})
    descripcion: 'Poligonos_relleno_region_4_2012',  // Descriptive name
    verificar_antes: false  // true = only list the polygons, false = export
};

// ============================================================
// SECTION 2 — STUDY AREA: REFILL POLYGONS
// ============================================================
// This script has no region asset: the "study area" is the set of refill
// polygons you draw in the Code Editor. List their names below.

// IMPORTANT: add here ALL your polygon names
var NOMBRES_POLIGONOS = [
  // Examples (uncomment and replace with the names of your geometries):
  // 'mosaic2014_2012',
  // 'LT05_231093_20110220_2012',

    // Add more names here...
    // You can copy and paste them from the geometry list in the left panel
];

// ============================================================
// SECTION 3 — VALIDATE AND PARSE POLYGON NAMES
// ============================================================
// (No external input data: the only inputs are the geometry imports.)

// Regex patterns to validate names
var patronImagenLandsat = /^L[CTE]\d{2}_\d{6}_\d{8}_\d{4}(_\d+)?$/;
var patronMosaico = /^mosaic(\d{4})_(\d{4})(_\d+)?$/;

var poligonosValidos = [];

NOMBRES_POLIGONOS.forEach(function(varName) {
    
    var esImagenLandsat = patronImagenLandsat.test(varName);
    var esMosaico = patronMosaico.test(varName);
    
    // It must match at least one pattern
    if (!esImagenLandsat && !esMosaico) {
        return;
    }
    
    try {
        var geom = eval(varName);
        
        // Check that it is not undefined or null
        if (!geom) {
            return;
        }
        
        // Check that it is a GEE object with a type method
        if (typeof geom.type !== 'function') {
            return;
        }
        
        var geomType = geom.type().getInfo();
        
        // Accept both Polygon and Rectangle
        if (geomType === 'Polygon' || geomType === 'Rectangle') {
            // Convert Rectangle to Polygon for consistency
            var geomFinal = geomType === 'Rectangle' ? 
                           ee.Geometry.Polygon(geom.coordinates()) : 
                           geom;
            
            // Find the source type and extract its information
            var sourceTipo, sourceId, targetYear, polyNumber;
            
            if (esImagenLandsat) {
                // Pattern: LC08_231093_20230325_2021_0
                var matchImg = varName.match(/^(L[CTE]\d{2}_\d{6}_\d{8})_(\d{4})(_(\d+))?$/);
                sourceTipo = 'landsat_image';
                sourceId = matchImg[1];
                targetYear = parseInt(matchImg[2]);
                polyNumber = matchImg[4] ? parseInt(matchImg[4]) : null;
                
                // Extract the image date
                var dateMatch = sourceId.match(/\d{8}$/);
                var dateStr = dateMatch[0];
                var imageDate = dateStr.substring(0,4) + '-' + 
                               dateStr.substring(4,6) + '-' + 
                               dateStr.substring(6,8);
                
            } else if (esMosaico) {
                // Pattern: mosaic2015_2021_0
                var matchMos = varName.match(/^mosaic(\d{4})_(\d{4})(_(\d+))?$/);
                sourceTipo = 'mosaic';
                sourceId = 'mosaic_' + matchMos[1]; // year of the source mosaic
                targetYear = parseInt(matchMos[2]);  // year of the mosaic to refill
                polyNumber = matchMos[4] ? parseInt(matchMos[4]) : null;
                var imageDate = null;
            }
            
            poligonosValidos.push({
                nombre: varName,
                geometria: geomFinal,
                tipo_original: geomType,
                source_type: sourceTipo,
                source_id: sourceId,
                target_year: targetYear,
                polygon_number: polyNumber,
                image_date: imageDate
            });
        } else {
            // Other geometry types (points, lines) are skipped.
        }
    } catch(e) {
        // Names listed but not drawn (undefined variables) are skipped.
    }
});


if (poligonosValidos.length === 0) {
    // Nothing to export: no valid polygon was found.
} else {
    
    // ============================================================
    // SECTION 4 — EXPORT
    // ============================================================
    // Each polygon becomes a Feature whose properties tell 01-4 which
    // source fills it. The export sits inside the 'else' branch above, so
    // it only runs when at least one valid polygon was found.
    
    if (CONFIG_EXPORT.activar && !CONFIG_EXPORT.verificar_antes) {


        // Turn each polygon into a Feature with properties
        var features = poligonosValidos.map(function(pol) {
            
            return ee.Feature(pol.geometria, {
                'name': pol.nombre,
                'source_type': pol.source_type,      // 'landsat_image' o 'mosaic'
                'source_id': pol.source_id,          // Image ID or 'mosaic_YYYY'
                'target_year': pol.target_year,      // Year of the mosaic to refill
                'polygon_number': pol.polygon_number,
                'image_date': pol.image_date,        // Only for landsat_image
                'region': CONFIG_EXPORT.region,
                'version': CONFIG_EXPORT.version
            });
        });
        
        var featureCollection = ee.FeatureCollection(features);
        
        // Export information
        // 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
        // script so the outputs of one step match the inputs of the next
        // (see docs/assets.md).
        var assetPath = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/MOSAICS/POLYGONS_REFILL/' +
                       'Poligonos_relleno_region_' + CONFIG_EXPORT.region + '_v' + CONFIG_EXPORT.version;


        // Export
        Export.table.toAsset({
            collection: featureCollection,
            description: CONFIG_EXPORT.descripcion,
            // 🔁 REPLACE: Output asset (folder set in assetPath above; keep it
            // consistent with the path read by 01-4). A table export needs no region.
            assetId: assetPath
        });
        
    }
    
}
