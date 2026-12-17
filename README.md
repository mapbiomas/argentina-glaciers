# MapBiomas Argentina · Glaciers · Collection 1

Google Earth Engine scripts (JavaScript, Code Editor) used by MapBiomas Argentina to map glaciers every year from 1986 to 2025 with Landsat imagery. Glaciers Collection 1 is the glaciers theme of MapBiomas Argentina Collection 3.

**Methodology document (ATBD):** [Glaciers, Collection 1](https://argentina.mapbiomas.org/wp-content/uploads/sites/8/2026/09/ATBD_MapBiomas_Glaciers_Argentina_EN.docx.pdf).

**Method in one paragraph.** The *dry years* (little seasonal snow, good imagery) of each region are classified carefully on manually reviewed mosaics: a decision tree finds stable pixels, which train a Random Forest. The dry years then act as anchors: every other year is classified with a Random Forest, and a pixel can only be glacier if it is also glacier in the previous or the next dry year. Temporal and spatial filters clean the series, and the regions are merged into one national map.

**Classes:** 34 glacier · 25 non-glacier · 27 not observed · 0 no data (intermediate steps). [Legend](https://argentina.mapbiomas.org/codigos-de-la-leyenda/)

## How it was run

Each script works on **one region**, chosen in its Section 1 (`regionGlacier` or `REGION`). MapBiomas Argentina ran steps 01 to 05 once per region (1 Desert Andes, 2 Central Andes, 3 Northern Patagonia, 4 Southern Patagonia, 5 Tierra del Fuego, 12 Eastern Deserts), then 06 and 07 once for the whole country. Each step exports assets that the next one reads, so wait for the tasks to finish before moving on.

| Step | Script | How it was run |
|---|---|---|
| 01-1 | `01-mosaics/01-1-preliminary_mosaics.js` | Once per region, all years. Season January–March; region 12 used August–October (`fechaInicio` / `fechaFin`) and `version` = 3. Set `exportar_mosaicos = true`. |
| 01-2 | `01-mosaics/01-2-select_refill_images.js` | Interactive, no export. Look at each dry year, draw polygons over clouds or snow and pick a clean scene or another year's mosaic. |
| 01-3 | `01-mosaics/01-3-export_refill_polygons.js` | Once per dry year that needs refilling. Name each polygon with its source (`LC08_…_{year}` or `mosaic{source}_{target}`) and set `version` = target year. |
| 01-4 | `01-mosaics/01-4-final_mosaics.js` | Once per region, list the dry years in `años_secos`. |
| 02-1 | `02-classification/02-1-decision_tree.js` | Once per region, one row per dry year with the region's thresholds (table in the script). Used only to find stable training pixels. |
| 02-2 | `02-classification/02-2-random_forest_dry_years.js` | **Twice per region**: `periodoActual = 1` and `periodoActual = 2`. Draw the complementary samples first. |
| 03-1 | `03-dry-year-filters/03-1-dry_year_filters.js` | Once per region. Region 5 (only two dry years) used `03-2` instead. |
| 03-3 | `03-dry-year-filters/03-3-special_zone_correction.js` | Region 5 only, after `03-2`. Move the 03-2 assets to `RF-FILTRADO-ORIGINAL/` first. |
| 04-1 | `04-series-extension/04-1-series_extension.js` | Once per region, 1986–2025. Same samples as 02-2. |
| 05-1 → 05-3 | `05-extended-series-filters/` | Once per region, in order: F1 gap fill, F2 temporal, F3 spatial. |
| 05-4 | `05-extended-series-filters/05-4-reviewer_corrections.js` | Once per region, after review. Corrections are polygons whose name is the instruction (see the script). |
| 06-1 | `06-integration/06-1-national_integration.js` | Once, when every region is done. |
| 06-2 | `06-integration/06-2-overlap_correction.js` | Once, after 06-1. Corrects the overlap between regions 1 and 2, and 2025 in region 5. |
| 06-3 | `06-integration/06-3-region5_south_georgia.js` | Once, after 06-2. Adds South Georgia: **final map**. |
| 07-x | `07-statistics/` | Area tables (CSV to Drive) by country, region and province. |

The dry years, periods and sample sizes used for each region are already set in the scripts (`regionConfig`, `samplesConfig`); see [docs/details.md](docs/details.md).

## Getting started

1. Copy the files into a GEE repository and replace `users/YOUR-GEE-USERNAME/YOUR-REPO` in the `require()` calls.
2. Search for `🔁 REPLACE`: every asset path, export `assetId` and `region` you need to change is marked, with the expected format and a public alternative when there is one. Keep `projects/YOUR-PROJECT/assets/GLACIER/...` consistent so each step finds the previous output ([docs/assets.md](docs/assets.md)).
3. Prepare the inputs: study regions (vector with property `Region` and raster), a glacier inventory (IANIGLA, or `GLIMS/20230607`), country and province boundaries (`FAO/GAUL/2015`).
4. Draw your own samples and polygons: they are empty in this repository.

Every script has the same layout: a header (description, method, inputs, output, previous / next step), then **Section 1** configuration, **2** study area, **3** input data, the processing sections, and **Export** at the end. Only `01-2` keeps map layers, because it is a visual tool.

## More information

- [docs/assets.md](docs/assets.md): asset folders and what each step reads and writes.
- [docs/details.md](docs/details.md): decision tree, input data, regional configuration and scope.

## Credits

**Authors:** Luna Schteingart and Gonzalo Dieguez. MapBiomas Argentina, Glaciers cross-cutting theme. The modules in `modules/` derive from the MapBiomas Brazil and RAISG modules.

## License

Copyright (c) 2026 Luna Schteingart and Gonzalo Dieguez.

Licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/): you may share and adapt the scripts for any purpose, giving credit to the authors and indicating changes. See [LICENSE](LICENSE).

## How to cite

**Scripts.** Luna Schteingart and Gonzalo Dieguez (2026). *MapBiomas Argentina · Glaciers, Collection 1: Google Earth Engine scripts*. MapBiomas Argentina. CC BY 4.0.

**Data.** The maps produced with these scripts are published by MapBiomas under a different license, [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/). When you use them, cite them as:

> MapBiomas – Argentina Collection 3 of the Land Cover and Land Use Map Series (glaciers theme), accessed on [date] through the link: [link]

In Spanish:

> MapBiomas – Colección 3 de la Serie de Mapas de Cobertura y Uso del Suelo de Argentina (tema glaciares), consultada el [fecha] a través del enlace: [enlace]
