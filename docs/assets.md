# Workflow assets

Every path in the scripts starts at `projects/YOUR-PROJECT/assets/GLACIER/`. Replace `YOUR-PROJECT` with your Google Cloud project and create these folders before exporting (Assets → New → Folder). If you change a name, change it as well in the step that reads it.

```
GLACIER/
├── AUXILIARY_DATA/
│   ├── VECTOR/
│   │   ├── glacier_regions          ← study regions (property 'Region')         [input]
│   │   └── glacier_inventory        ← glacier inventory                          [input]
│   ├── RASTER/
│   │   └── glacier_regions          ← rasterized regions (value = id)            [input]
│   └── MOSAICS/
│       ├── RAW_MOSAICS/             ← 01-1  Mosaic-{r}-{year}-{version}
│       ├── POLYGONS_REFILL/         ← 01-3  Poligonos_relleno_region_{r}_v{year}
│       └── REFILLED_MOSAICS/        ← 01-4  Mosaic_{r}_{year}_final_v1
└── CLASIFICATION/
    ├── DT/                          ← 02-1  Glacier-{r}-{year}-{version}
    ├── RF/                          ← 02-2  GLACIER-R{r}-{year}
    ├── RF-FILTRADO/                 ← 03    GLACIER-FILT-R{r}-{year}-v3
    ├── RF-FILTRADO-ORIGINAL/        ← 03-3  backup of the 03-2 assets it corrects
    ├── RF-EXTENDIDO/                ← 04-1  GLACIER-EXT-R{r}-1986-2025-v2
    ├── FILTERS/                     ← 05    GLACIER-F1/F2/F3-R{r}-1986-2025-v2, GLACIER-FINAL-R{r}-1986-2025
    └── INTEGRATION/                 ← 06-1  GLACIER-ARG-1986-2025, 06-2 -v2, 06-3 -v3 (final map)

ANCILLARY_DATA/                      (in projects/YOUR-PROJECT/assets/)
├── country_boundary                 ← country boundary                           [input]
└── province_boundaries              ← provinces                                  [input]
```

`CLASIFICATION`, `RF-FILTRADO` and `RF-EXTENDIDO` keep the names of the original MapBiomas Argentina assets. You can rename them, but then change them in every script that uses them.

## What each step reads and writes

| Step | Reads | Writes |
|---|---|---|
| 01-1 | regions, Landsat | `RAW_MOSAICS/` |
| 01-2 | `RAW_MOSAICS/`, regions, inventory | — |
| 01-3 | drawn geometries | `POLYGONS_REFILL/` |
| 01-4 | `RAW_MOSAICS/`, `POLYGONS_REFILL/`, regions | `REFILLED_MOSAICS/` |
| 02-1 | `REFILLED_MOSAICS/` (or `RAW_MOSAICS/`), regions, Landsat | `DT/` |
| 02-2 | `DT/`, `REFILLED_MOSAICS/`, inventory, regions | `RF/` |
| 03-1 / 03-2 | `RF/`, regions (03-2 also MapBiomas land cover) | `RF-FILTRADO/` |
| 03-3 | `RF/`, `RF-FILTRADO-ORIGINAL/` (03-2 assets moved there), regions | `RF-FILTRADO/` (same name as 03-2) |
| 04-1 | `DT/`, `RF-FILTRADO/`, `REFILLED_MOSAICS/`, `RAW_MOSAICS/`, inventory, regions | `RF-EXTENDIDO/` |
| 05-1 | `RF-EXTENDIDO/` | `FILTERS/` (F1) |
| 05-2 | `FILTERS/` (F1) | `FILTERS/` (F2) |
| 05-3 | `FILTERS/` (F2) | `FILTERS/` (F3) |
| 05-4 | `FILTERS/` (F3) | `FILTERS/` (FINAL) |
| 06-1 | `FILTERS/` (FINAL of each region), country boundary | `INTEGRATION/` |
| 06-2 | `INTEGRATION/` (06-1), `FILTERS/` (FINAL of region 1), regions, country boundary | `INTEGRATION/` (-v2) |
| 06-3 | `INTEGRATION/` (-v2), `FILTERS/` (FINAL of region 5) | `INTEGRATION/` (-v3, final map) |
| 07-x | `INTEGRATION/`, `FILTERS/`, `RF-FILTRADO/`, boundaries | CSV in Drive |

## Expected input format

- **Regions (vector):** polygons with a numeric property `Region`. The scripts filter with `filterMetadata('Region', 'equals', id)`. In MapBiomas Argentina there are 6 glaciological regions (1, 2, 3, 4, 5 and 12) with a buffer around the inventory glaciers.
- **Regions (raster):** one band whose pixel value is the region id. It is used with `.eq(id)` as a mask.
- **Inventory:** glacier polygons. A stable glacier pixel must fall inside the inventory and a stable non-glacier pixel outside it.
- **Provinces:** `07-1` uses the `NAM` field and `07-2` the field set in `NOMBRE_CAMPO` for the province name; adjust them if you use another source.
