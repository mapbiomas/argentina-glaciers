// ============================================================================
// MapBiomas Argentina · Glaciers | Module · GetImages_am_adapt
// ============================================================================
//
// DESCRIPTION:
//   Main mosaic builder. For one year/sensor it loads Landsat C2 SR images
//   over the region, applies scale factors, spectral indices (NDSI, NDWImf,
//   CSI, ANDSI...), SMA fractions and builds the annual median / dry / wet /
//   minimum mosaic (no cloud/shadow mask, as in the Argentina v2 method).
//   Provides: getImages(param, blackList, region) -> [mosaic, collection]
//     param = {t0, t1, satellite ('l5','l7','l8','lx'), cloud_cover,
//              pais, regionMosaic, shadowSum}
//
// USAGE: required by the scripts of this repository with
//   require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/GetImages_am_adapt.js')
//
// AUTHORS: MapBiomas (Brazil / RAISG modules), adapted by MapBiomas Argentina.
// ============================================================================

/** 
                                BLACK LIST MODULE
 Update   2019___   Joao et: 
 Update  20200904  EYTC: adjusted and created the module that builds the image collection
                         parameters adjusted to match the Python mosaic script
 */  


// 🔁 REPLACE: Path to the modules/ folder of this repository in your GEE
// Code Editor: 'users/YOUR-GEE-USERNAME/YOUR-REPO:modules/<Module>.js'.
var bns = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/BandNames.js');
var csm = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/CloudAndShadowMasking.js');
var col = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/Collection.js');
var dtp = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/DataType.js');
var ind = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/SpectralIndexes.js');
var mis = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/Miscellaneous.js');
var mos = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/Mosaic.js');
// 🔁 REPLACE: Path to the modules/ folder of this repository in your GEE
// Code Editor: 'users/YOUR-GEE-USERNAME/YOUR-REPO:modules/<Module>.js'.
var sma = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/SmaAndNdfi.js');


/**
 * 
 */
var scaleFactors = function(image) {
  var optical = [
    'blue',  'green', 'red', 'nir', 'swir1', 'swir2'
  ];
  
  var opticalBands = image
    .select(optical).multiply(0.0000275).add(-0.2).multiply(10000);
  
  var thermalBand = image
    .select('temp*').multiply(0.00341802).add(149.0);
  
  return image
    .addBands(opticalBands, null, true)
    .addBands(thermalBand, null, true);
};


exports.getImages = function (param, blackList, grid) {
    var options = {

        dates: {
            t0: param.t0,
            t1: param.t1
        },

        collection: null,

        regionMosaic: param.regionMosaic,
        gridName: param.grid_name,
        cloudCover: param.cloud_cover,
        shadowSum: param.shadowSum,

        blackList: blackList,

        imageList: [],

        collectionid: param.satellite,

        collectionIds: {
            'l4': [
                'LANDSAT/LT04/C02/T1_L2'
            ],
            'l5': [
                'LANDSAT/LT05/C02/T1_L2'
            ],
            'l7': [
                'LANDSAT/LE07/C02/T1_L2'
            ],
            'l8': [
                'LANDSAT/LC08/C02/T1_L2'
            ],
            'lx': [
                'LANDSAT/LT05/C02/T1_L2',
                'LANDSAT/LE07/C02/T1_L2',
                'LANDSAT/LT04/C02/T1_L2'
            ],
        },

        endmembers: {
            'l4': sma.endmembers['landsat-4'],
            'l5': sma.endmembers['landsat-5'],
            'l7': sma.endmembers['landsat-7'],
            'l8': sma.endmembers['landsat-8'],
            'lx': sma.endmembers['landsat-5'],
        },

        bqaValue: {
            'l4': ['QA_PIXEL', Math.pow(2, 5)],
            'l5': ['QA_PIXEL', Math.pow(2, 5)],
            'l7': ['QA_PIXEL', Math.pow(2, 5)],
            'l8': ['QA_PIXEL', Math.pow(2, 5)],
            'lx': ['QA_PIXEL', Math.pow(2, 5)],
        },
        bandIds: {
            'LANDSAT/LT04/C02/T1_L2': 'l4_sr2',
            'LANDSAT/LT05/C02/T1_L2': 'l5_sr2',
            'LANDSAT/LE07/C02/T1_L2': 'l7_sr2',
            'LANDSAT/LC08/C02/T1_L2': 'l8_sr2',
        },
        visParams: {
            bands: 'swir1,nir,red',
            gain: '0.08,0.06,0.2',
            gamma: 0.75
        }
    }
    /*
    var applyCloudAndSahdowMask = function (collection) {

        var collectionWithMasks = csm.getMasks({
            'collection': collection,
            'cloudBQA': false,    // cloud mask using pixel QA
            'cloudScore': true,  // cloud mas using simple cloud score
            'shadowBQA': true,   // cloud shadow mask using pixel QA
            'shadowTdom': true,  // cloud shadow using tdom
            'zScoreThresh': -1,
            'shadowSumThresh': options.shadowSum,
            'dilatePixels': 2,
            'cloudHeights': ee.List.sequence(2000, 10000, 500),
            'cloudBand': 'cloudScoreMask' //'cloudScoreMask' or 'cloudBQAMask'
        });

        // get collection without clouds
        var collectionWithoutClouds = collectionWithMasks.map(
            function (image) {
                return image.mask(
                    image.select([
                        // 'cloudBQAMask',
                        'cloudScoreMask',
                        'shadowBQAMask',
                        'shadowTdomMask'
                    ]).reduce(ee.Reducer.anyNonZero()).eq(0)
                );
            }
        );

        return collectionWithoutClouds;
    }

    var applySingleCloudMask = function (image) {

        return image.mask(
            image.select(options.bqaValue[options.collectionid][0])
                .bitwiseAnd(options.bqaValue[options.collectionid][1]).not());
    }*/

    var processCollection =  function (collectionid) {

        var spectralBands = ['blue', 'red', 'green', 'nir', 'swir1', 'swir2'];

        var objLandsat = {
            'collectionid': collectionid,
            'geometry':     grid.geometry(),
            'dateStart':    options.dates.t0,
            'dateEnd':      options.dates.t1,
            'cloudCover':   options.cloudCover,
        };

        var bands = bns.get(options.bandIds[collectionid]);

        var collection = col.getCollection(objLandsat)
            .select(bands.bandNames, bands.newNames)
            .filter(ee.Filter.inList('system:index', options.blackList).not());

         collection = collection.map(scaleFactors);
         /*collection = applyCloudAndSahdowMask(collection)
                     .select(spectralBands);*/

        // apply SMA
        collection = collection.map(
            function (image) {
                return sma.getFractions(image,
                    options.endmembers[options.collectionid]);
            }
        );

        // calculate SMA indexes        
        collection = collection
            .map(sma.getNDFI)

        // calculate Spectral indexes        
        collection = collection
            .map(ind.getNDSI)
            .map(ind.getNDWImf)
            .map(ind.getCSI)
            .map(ind.getANDSI)


        return collection
    }
    
    var makeCollection = function () {

        var collection = processCollection(
                     options.collectionIds[options.collectionid][0]);

        // Unmask data with the secondary mosaic (+L5 or +L7)
        if (options.collectionIds[options.collectionid].length == 3) {
            var collection2 = processCollection(
                options.collectionIds[options.collectionid][1]);
            var collection3 = processCollection(
                options.collectionIds[options.collectionid][2]);
            collection = collection.merge(collection2)
                                   .merge(collection3);
        }

      return collection
    }

    var coll = makeCollection()

    var coll_median = coll.filterDate(options.dates.t0, options.dates.t1)
    
    var mosaic = mos.getMosaic({
            'collection': coll,
            'dateStart': options.dates.t0,
            'dateEnd':   options.dates.t1,
            'bandReference': 'ndsi',
            'percentileDry': 25,
            'percentileWet': 75,
        });

        mosaic = mis.getSlope(mosaic);
        mosaic = mis.getEntropyG(mosaic);
        mosaic = dtp.setBandTypes(mosaic,'mapbiomas-glacier');
    
    return [mosaic,coll_median]
}
