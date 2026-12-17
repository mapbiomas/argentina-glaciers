// ============================================================================
// MapBiomas Argentina · Glaciers | Module · Miscellaneous
// ============================================================================
//
// DESCRIPTION:
//   Terrain helpers.
//   Provides: getSlope(image) (slope from JAXA ALOS AW3D30), getEntropyG(image).
//
// USAGE: required by the scripts of this repository with
//   require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/Miscellaneous.js')
//
// AUTHORS: MapBiomas (Brazil / RAISG modules), adapted by MapBiomas Argentina.
// ============================================================================

/**  
 * 
 */
exports.getSlope = function (image) {

    var terrain = ee.Image("JAXA/ALOS/AW3D30_V1_1").select("AVE");

    var slope = ee.Terrain.slope(terrain)
        .multiply(100)
        .int16()
        .rename('slope');

    return image.addBands(slope);
};

/**
 * 
 */
exports.getEntropyG = function (image) {

    var square = ee.Kernel.square({ radius: 5 });

    var entropyG = image.select('green_median')
        .int32()
        .entropy(square)
        .multiply(100)
        .rename("green_median_texture");

    return image.addBands(entropyG);
};
