// ============================================================
// MapBiomas Argentina · Glaciers | Script 01-2 — Select images to refill dry-year mosaics (interactive)
// ============================================================
//
// DESCRIPTION:
//   Interactive helper (keeps its map layers on purpose). It shows the
//   minimum-NDSI mosaic of the dry years so you can spot clouds, gaps or
//   seasonal snow, and lets you browse individual Landsat scenes inside a
//   polygon to find a clean image to fill that area.
//
// METHODOLOGY:
//   1. Load the preliminary mosaics (01-1) of the years in AÑOS_SECOS.
//   2. Draw polygons over problem areas (Geometry tools) and configure each
//      one in CONFIGS_IMAGENES (year, sensor, dates, cloud cover, index of
//      the scene to preview).
//   3. Write down which scene or which other-year mosaic should fill each
//      polygon. That decision is encoded in the polygon NAME used in 01-3.
//
// INPUT:
//   - RAW_MOSAICS/Mosaic-{region}-{year}-{version} (01-1)
//   - Study regions and glacier inventory (reference layers).
//
// OUTPUT:
//   - None (visual inspection only).
//
// NOTE ON VISUALIZATION: this is the only script in the repository that
//   keeps Map.addLayer() and print() calls, because its whole purpose is
//   visual inspection. Prints that only decorated the Console were removed;
//   the ones that list scenes (index, date, cloud cover, ID) and report
//   missing geometries are kept because you need them to choose an image.
//
// PREVIEW: the polygons in CONFIGS_IMAGENES are geometries you draw in the
//   Code Editor; the script skips any name that does not exist yet.
//
// PREVIOUS STEP: 01-1-preliminary_mosaics.js
// NEXT STEP:     01-3-export_refill_polygons.js
//
// AUTHORS: Luna Schteingart and Gonzalo Dieguez (MapBiomas Argentina)
//
// ============================================================

// ============================================================
// SECTION 1 — CONFIGURATION PARAMETERS
// ============================================================
// Dry years to display. These are examples: use the dry years of your
// region (see regionConfig in 02-2 / 04-1).

var AÑOS_SECOS = [
    1986, 1989, 1990, 1991, 2000, 2005, 2010, 2015, 2020, 2024
    // Add/remove years as needed
];

var params = {
    'regionGlacier': 1,        // Region id
    'pais': 'Argentina',
    'version': 2,
    'mostrar_inventario': true,
    'mostrar_regiones': true
};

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
// SECTION 3 — INPUT DATA
// ============================================================

// 🔁 REPLACE: Glacier inventory polygons (FeatureCollection).
// Argentina: National Glacier Inventory (Inventario Nacional de Glaciares, IANIGLA),
// https://www.glaciaresargentinos.gob.ar
// Public global alternative in GEE: ee.FeatureCollection('GLIMS/20230607').
var inventario = ee.FeatureCollection('projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/VECTOR/glacier_inventory');

// ============================================================
// SECTION 4 — DRY-YEAR MOSAICS (minimum NDSI)
// ============================================================

AÑOS_SECOS.forEach(function(year) {
    try {
        // Load the mosaic from assets
        // 🔁 REPLACE: Asset folder of this workflow. Use the same folder in every
        // script so the outputs of one step match the inputs of the next
        // (see docs/assets.md).
        var mosaicPath = 'projects/YOUR-PROJECT/assets/GLACIER/AUXILIARY_DATA/MOSAICS/RAW_MOSAICS/' + 
                        'Mosaic-' + params.regionGlacier + '-' + year + '-' + params.version;
        
        var mosaic = ee.Image(mosaicPath);
        
        // Display only the minimum NDSI
        Map.addLayer(
            mosaic.select('ndsi_min').updateMask(regionRaster),
            {
                min: 0, 
                max: 200, 
                palette: ['darkblue', 'blue', 'cyan', 'white']
            },
            'NDSI_min-' + year,
            false  // Starts hidden for faster loading
        );
        
    } catch(e) {
        print('✗ Error loading year ' + year + ': mosaic not found');
    }
});

// ============================================================
// SECTION 5 — REFERENCE LAYERS
// ============================================================

if (params.mostrar_inventario) {
    Map.addLayer(
        inventario.style({ fillColor: '#7b000050', color: '7b0000', width: 1}),
        {}, 
        'Glacier inventory', 
        true
    );
}

if (params.mostrar_regiones) {
    Map.addLayer(
        region.style({ fillColor: '#ff000000', color: 'f59e42', width: 2}),
        {}, 
        'Region ' + params.regionGlacier, 
        true
    );
}

Map.centerObject(region, 9);

// ============================================================
// SECTION 6 — SCENE SELECTOR FOR PROBLEM POLYGONS
// ============================================================
// CONFIGS_IMAGENES is configured here (next to the code that uses it)
// because each entry refers to a polygon you draw in the Code Editor.

// INSTRUCTIONS:
// 1. Draw polygons with the GEE geometry tools
// 2. Name them as you like (e.g. poligono1, poligono2, zona_norte, etc.)
// 3. Configure each polygon in CONFIGS_IMAGENES below
// 4. Run the script

var CONFIGS_IMAGENES = {
    activar: true,  // Set to true to enable the WHOLE system
    
    // Configure each polygon here:
    poligonos: [
        {
            nombre: 'poligono1',     // Name of your geometry in GEE
            año: 2020,
            sensor: 'l8',
            fecha_inicio: '2020-01-01',
            fecha_fin: '2020-03-31',
            cloud_cover_max: 30,
            seleccionar_imagen: 20,       // Image to use (0 = first)
            visualizar_lista: true,      // Show the list of images
            activo: true,                // true = process this polygon
            color: 'yellow'              // Polygon colour on the map
        },
        {
            nombre: 'poligono2',
            año: 2021,
            sensor: 'l8',
            fecha_inicio: '2021-01-01',
            fecha_fin: '2021-03-31',
            cloud_cover_max: 25,
            seleccionar_imagen: 1,       // Second image
            visualizar_lista: false,
            activo: false,
            color: 'cyan'
        },
        {
            nombre: 'poligono3',
            año: 2019,
            sensor: 'l8',
            fecha_inicio: '2019-01-01',
            fecha_fin: '2019-03-31',
            cloud_cover_max: 40,
            seleccionar_imagen: 0,
            visualizar_lista: false,     // Do not show the list
            activo: false,               // Disabled - will not be processed
            color: 'orange'
        }
        // Add more polygons here following the same pattern
    ]
};

if (CONFIGS_IMAGENES.activar) {
    
    // Modules of this repository (modules/) used here:
    //   BandNames.js       bns.get(bandId) -> {bandNames, newNames} to rename
    //                      Landsat Collection 2 bands to common names.
    //   Collection.js      col.getCollection({collectionid, geometry,
    //                      dateStart, dateEnd, cloudCover}) -> filtered
    //                      ee.ImageCollection.
    //   SpectralIndexes.js ind.getNDSI / getNDWImf / getCSI / getANDSI(image)
    //                      -> image with the index band added.
    //   SmaAndNdfi.js      sma.endmembers, sma.getFractions(image, endmembers),
    //                      sma.getNDFI(image) -> spectral unmixing fractions.
    // 🔁 REPLACE: Path to the modules/ folder of this repository in your GEE
    // Code Editor: 'users/YOUR-GEE-USERNAME/YOUR-REPO:modules/<Module>.js'.
    var bns = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/BandNames.js');
    var col = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/Collection.js');
    var ind = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/SpectralIndexes.js');
    var sma = require('users/YOUR-GEE-USERNAME/YOUR-REPO:modules/SmaAndNdfi.js');
    
    // Sensor-to-collection mapping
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
    
    // Process each polygon
    CONFIGS_IMAGENES.poligonos.forEach(function(config, index) {
        
        // Only process it if active
        if (!config.activo) {
            return;
        }
        
        // Check that the polygon exists
        var poligonoGeom;
        try {
            poligonoGeom = eval(config.nombre);
            if (typeof poligonoGeom === 'undefined') {
                throw new Error('Geometry not defined');
            }
        } catch(e) {
            print('⚠️  ERROR: Geometry "' + config.nombre + '" not found');
            print('   Draw a polygon and name it exactly: ' + config.nombre);
            return;
        }
        
        // Get the image collection
        var collectionId = collectionIds[config.sensor];
        var bandId = bandIds[collectionId];
        var bands = bns.get(bandId);
        
        var objLandsat = {
            'collectionid': collectionId,
            'geometry': poligonoGeom,
            'dateStart': config.fecha_inicio,
            'dateEnd': config.fecha_fin,
            'cloudCover': config.cloud_cover_max,
        };
        
        var collection = col.getCollection(objLandsat)
            .select(bands.bandNames, bands.newNames)
            .map(scaleFactors);
        
        var count = collection.size().getInfo();
        
        if (count === 0) {
            print('⚠️  No images found for this polygon');
            print('   Check the dates and cloud cover');
            return;
        }
        
        // Show the list of available images
        if (config.visualizar_lista) {
            print('Available images: ' + count);
            print('');
            
            var imageList = collection.toList(100);
            for (var i = 0; i < Math.min(20, count); i++) {
                var img = ee.Image(imageList.get(i));
                var imgId = img.get('system:index').getInfo();
                var imgDate = img.get('date').getInfo();
                var imgCloud = img.get('cloud_cover').getInfo();
                
                var marker = (i === config.seleccionar_imagen) ? '→ ' : '  ';
                print(marker + i + ': ' + imgDate + ' | Cloud: ' + imgCloud.toFixed(1) + '% | ID: ' + imgId);
            }
            print('');
        }
        
        // Check that the index does not exceed the number of images
        if (config.seleccionar_imagen >= count) {
            print('⚠️  ERROR: Index ' + config.seleccionar_imagen + ' out of range');
            print('   There are only ' + count + ' images. Use index 0 to ' + (count-1));
            return;
        }
        
        // Select the specific image
        var selectedImage = ee.Image(collection.toList(100).get(config.seleccionar_imagen));
        
        // Process the image (spectral indices)
        selectedImage = ind.getNDSI(selectedImage);
        selectedImage = ind.getNDWImf(selectedImage);
        selectedImage = ind.getCSI(selectedImage);
        selectedImage = ind.getANDSI(selectedImage);
        
        // Apply SMA
        selectedImage = sma.getFractions(selectedImage, endmembers[config.sensor]);
        selectedImage = sma.getNDFI(selectedImage);
        
        // Clip to the polygon
        var imagenRecortada = selectedImage.clip(poligonoGeom);
        
        // Display the polygon
        Map.addLayer(
            poligonoGeom,
            {color: config.color},
            config.nombre + ' (area)',
            true
        );
        
        // Display the RGB image
        Map.addLayer(
            imagenRecortada,
            {
                bands: 'swir1,nir,red',
                min: 300,
                max: 5000
            },
            config.nombre + '-' + config.año + ' (RGB)',
            true
        );
        
        // Display NDSI
        Map.addLayer(
            imagenRecortada.select('ndsi'),
            {
                min: 0,
                max: 200,
                palette: ['darkblue', 'blue', 'cyan', 'white']
            },
            config.nombre + '-' + config.año + ' (NDSI)',
            true
        );
        
        // Information about the selected image
        var imgInfo = selectedImage.get('system:index').getInfo();
        var imgDate = selectedImage.get('date').getInfo();
        var imgCloud = selectedImage.get('cloud_cover').getInfo();
        
        print('✓ SELECTED IMAGE:');
        print('  Index: ' + config.seleccionar_imagen + ' of ' + count);
        print('  Date: ' + imgDate);
        print('  Cloud cover: ' + imgCloud.toFixed(1) + '%');
        print('  ID: ' + imgInfo);
        
    });
}
