# Workflow details

Background that does not fit in the README: method notes, input data, regional configuration and scope. Asset folders and names are in [assets.md](assets.md).

## What is the decision tree used for?

The decision tree (`02-1`) **is not the final map**. It is a fast threshold classification (minimum NDSI, dry-season NIR and red, and NDSI frequency) used to generate the **training samples** for the Random Forest:

1. Take the pixels that the tree classifies the same way in every dry year of the period (**stable pixels**).
2. Filter them with the glacier inventory: glacier pixels must fall inside the inventory and non-glacier pixels outside it.
3. Draw a stratified sample from those pixels (`samples = [glacier, non-glacier]`) and add the manually drawn samples.

That set trains the Random Forest of the dry years (`02-2`) and of the series extension (`04-1`). So if you change region, calibrate the tree thresholds: poor stable samples lead to a worse Random Forest.

## Input data

| Data | Format | Used in | Public alternative |
|---|---|---|---|
| Study regions (vector) | FeatureCollection with integer property `Region` | every step | — (create your own) |
| Study regions (raster) | Single-band image with the region id | every step | rasterize the vector |
| Glacier inventory | FeatureCollection of polygons | 02-2, 04-1 (stable pixels) | National Glacier Inventory (IANIGLA), https://www.glaciaresargentinos.gob.ar · `GLIMS/20230607` in GEE |
| Country boundary | FeatureCollection | 06-1, 07 | `FAO/GAUL/2015/level0` |
| Provinces | FeatureCollection | 07 | `FAO/GAUL/2015/level1` |
| MapBiomas land cover (optional) | Image with bands `classification_YYYY` | 03-2 | `projects/mapbiomas-public/assets/argentina/lulc/collection2/mapbiomas_argentina_collection2_integration_v3` |
| Landsat 5, 7, 8 Collection 2 Level 2 | public in GEE | 01, 02, 04 | — |
| SRTM (`USGS/SRTMGL1_003`) and ALOS AW3D30 | public in GEE | 02-2, 04-1 and modules | — |

## MapBiomas Argentina regional configuration

The scripts include the configuration used for Argentina as an example. For a new region, add an entry with the same structure to `regionConfig` (dry years, periods, season, `gapInicial`, `mosaicSuffix`) and to `samplesConfig`.

| Id | Region | Dry years | Mosaic season |
|---|---|---|---|
| 1 | Desert Andes (AD) | 1986, 2001, 2004, 2008, 2014, 2020, 2024 | January–March |
| 2 | Central Andes (Cen) | 1986, 1999, 2005, 2010, 2015, 2019, 2024 | January–March |
| 3 | Northern Patagonia (PN) | 1986, 1999, 2005, 2009, 2014, 2021, 2024 | January–March |
| 4 | Southern Patagonia (PS) | 1998, 2007, 2012, 2016, 2021 | January–March |
| 5 | Tierra del Fuego and islands (TdF) | 2004, 2017 | January–March |
| 12 | Eastern Deserts (DO) | 1986, 1991, 1996, 2000, 2005, 2010, 2015, 2019, 2024 | August–October |

The scripts default to January–March. For region 12 change `fechaInicio` / `fechaFin` to August–October (`-08-01` / `-10-31`), as noted in each script, and `version` to 3 in `01-1` (`version_preliminar` in `01-4`), because `04-1` reads the preliminary mosaics of region 12 with the suffix `-3`.

The decision-tree thresholds optimized for each region are documented in `02-1-decision_tree.js`.

## Naming note

Comments, script names and folder names are in English. Some variable names (`aniosSecos`, `periodoActual`, …), asset folder and file names (`RF-FILTRADO`, `Poligonos_relleno_region_…`) and the naming conventions of drawn geometries (`reemplazar_…`, `remapear_glaciar`, …) keep their original Spanish names, because the code or the existing assets depend on them.

## Processing rules by region

- Regions 1, 2, 3, 4 and 12 filter the dry years with `03-1`. Region 5 has only two dry years (2004 and 2017), so it uses `03-2` and then `03-3`.
- Region 12 uses the same number of samples as region 1.
- `03-3` exports with the same name as `03-2`, so `04-1` reads the corrected image.
- In `04-1`, a single Random Forest is trained with the samples of all the dry years of the region. Region 12 is the exception: it is trained only with the first dry year (1986) and the general complementary samples.
- Inside the southern ice field (region 4) and South Georgia (region 5), `05-3` skips the spatial filter.

- `06-2` and `06-3` correct the national map: overlap between regions 1 and 2, 2025 in region 5 (takes the map of 2024) and the South Georgia Islands, which the country boundary leaves out.

## Scope

The hand-drawn samples, refill polygons and reviewer corrections of the team are not included: the imports and lists that hold them are empty.
