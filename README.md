# SMRMap

Interactive map of the deployment potential of small modular reactors (SMRs)
for European industry: <https://smrmap.eu/>.

The page is static: no map server is needed. It reproduces the layers of the
QGIS project `SMR for EU.qgz`, with a layer panel like the one in QGIS:

- **Implementation scenarios**: Restrictive, Realistic, Optimistic no water,
  Optimistic (`feasibility_*` files, `open` = optimistic). One scenario at a
  time: ticking a scenario sets every constraint to its assumptions (Table 1 of
  the article, `preset` field of each scenario in `config.js`). While the
  scenario stays ticked, its own layer shows the result and the constraints
  only show its settings, without colour or drawing. The box next to
  **Constraints** switches to manual mode: the constraints are drawn in their
  colours (or combined with Show remaining land) and the scenario is unticked.
  Changing a constraint during a scenario also switches to manual mode, with
  Show remaining land, starting from the scenario's values. Unticking the
  scenario also unticks its constraints;
- **Constraints**: one row per constraint. When a constraint exists in several
  sensitivities (SEVESO 100 m to 5 km, exclusion area 100 m to 5 km, slope
  15/20/30 %, flood 1/3/5 m, airport 3/5/10 km), buttons choose the variant
  shown, one at a time. Each constraint has its own colour, shared by its
  variants;
- **Water cooling**: reads the distance-to-water map (`Distance_water`,
  exported as `water_distance`) and shows the land whose nearest water source
  is within the chosen distance (500 m / 1 / 3 / 3.5 / 6 km), independently of
  the exclusion area. Beyond 10 km the distance map must be 65535 (or "no
  data"), never 0: 0 means "water here";
- **Show remaining land** (top of Constraints): instead of showing the
  constraints one by one, the map starts from all the land of the 27 countries
  (`data/land.geojson`) and removes each ticked constraint, with the chosen
  variant. Each constraint states its role in `config.js`: `"combine":
  "remove"` (coloured pixels = excluded) or `"keep"` (coloured pixels =
  acceptable: Exclusion area, Water cooling). The computation runs in the
  browser from the tiles (~100 m at the highest zoom, coarser in the overview):
  it is an exploration tool, not an area calculation;
- **Show remaining demand** (top of Industrial demand): the ticked demand
  layers are only shown on the remaining land (the demand an SMR sited there
  could serve). If a scenario is ticked, its layer is used for the cut (and is
  no longer drawn); otherwise the ticked constraints are used. A click outside
  the remaining land says so;
- **Industrial demand**: Total power for cogeneration, with a choice of
  maximum temperature (300, 500 or 800 °C) and service radius (2, 5 or 10 km),
  and Only process heat (three temperature ranges), with a choice of radius, in
  MWth. Total power adds the electricity, converted to thermal power, and all
  the heat up to the chosen temperature. All choices of a layer share the same
  colour ramp: the same colour means the same MWth. A click on the map shows
  the value at that point;
- **Industry**: the 4,122 installations (click a point for its details);
- **Base map**: OpenStreetMap base map (OpenFreeMap, free, no key).

Names, order and colours follow the QGIS project. A layer higher in the list
is drawn on top. A ticked layer shows its legend and an opacity slider. The
page link keeps the ticked layers and the view.

**Data extent**: the rasters are cut in the browser to the 27 countries of the
Industry layer (EU27 without Malta, plus Norway; the whole island of Cyprus),
with a 15 km strip at sea so that the 10 km rings along the coasts are not cut.
Outside this extent (United Kingdom, Switzerland, Balkans, Turkey…), nothing is
shown and a click returns no value. Borders come from Natural Earth at 1:10M (a
few hundred metres of precision). The mask is `data/mask.geojson`, made by
`tools/make_mask.py`; `mask: ""` in `config.js` turns the cut off. The
exported tiles are not modified.

**Data and references (button at the top right)**: a window first presents
the Zenodo dataset, then describes the data of each layer, with numbered
citations and a reference list as in an article. Everything is in `sources` in
`config.js`: in the texts, `{clc}` cites the reference `clc` and `{a,b}` cites
several; numbering follows the order of first citation. `{paper}` is the
article: its text is `paper.cite` and its link `paper.url`. On publication,
changing these two fields is enough.

**PNG export**: the button under the zoom downloads the view as an image, with
the title, the legend of the layers shown, the credits and the date. Long
texts wrap: the legend is never cut.

**Link to the article**: in `config.js`, set
`paper: { url: "https://doi.org/…", label: "Read the article" }`. While `url`
is empty, the button is hidden.

**Value on click (Industrial demand)**: the tiles are images. The value is read
back from the colour of the clicked pixel in the finest tile (z10), by
inverting the QGIS colour ramp copied into `config.js`, then rounded to the
nearest 5 MWth (`ROUND_TO` in `assets/app.js`). The reading itself is accurate
to about 1 to 2 MWth for the heat layers and 5 to 10 MWth for Total power.
Above the legend maximum, the page shows that maximum, rounded. If you change
a ramp, re-export the layer and copy the new legend into `config.js`,
otherwise the values read will be wrong.

```
smr-map/
├── index.html            the page
├── config.js             title, layers, order, colours, layers ticked on load
├── assets/               page code + MapLibre GL JS and PMTiles (local copies)
├── data/
│   ├── industry.geojson  installations (from EU_CO2_2023_updated.gpkg)
│   ├── countries.geojson country outlines, fallback if the base map does not load
│   ├── land.geojson      land of the 27 countries, base of "Show remaining land"
│   └── mask.geojson      data extent: the rasters are cut to these outlines
├── tiles/                <id>.pmtiles, one file per raster (not in the repository: see section 3)
└── tools/
    ├── export_tiles_qgis.py   export of the rasters from QGIS
    ├── atlas_tiles.py         MBTiles -> PMTiles conversion (called by the script)
    ├── pmtiles/               PMTiles converter (Protomaps, BSD-3), bundled
    ├── make_demand_tiles.py   Industrial demand tiles, without QGIS
    ├── make_industry_data.py  rebuilds data/industry.geojson from the GeoPackage
    ├── make_mask.py           rebuilds data/mask.geojson (list of countries kept)
    └── serve.py               local preview server
```

## 1. Making the raster tiles

### From QGIS

1. Put this folder **next to `SMR for EU.qgz`**, named `smr-atlas`
   (otherwise, set `SITE_DIR` at the top of the script).
2. Open the project in QGIS, then *Plugins > Python Console* and the *Show
   Editor* icon.
3. Open `tools/export_tiles_qgis.py`. **First try on a single layer**:
   `ONLY = ["feasibility_realistic"]`. Click *Run Script*.
4. QGIS freezes during the computation: this is normal. The summary is then
   printed in the console. Check the result locally (section 2), then set
   `ONLY = []` again to export all the layers.

For each layer, the script:

1. builds `.ovr` overviews next to the GeoTIFF if it has none, without which
   rendering the whole of Europe at small zooms is very slow;
2. draws the layer **alone**, with its QGIS style, and cuts it into tiles z3
   to z10 (about 100 m per pixel at 50° N);
3. writes the file `tiles/<id>.pmtiles`.

At the end, visibility, opacity and blending modes are restored. The project
is not saved. A layer that fails does not stop the next ones, and with
`SKIP_EXISTING = True` the script can be run again without redoing what is
already exported.

The distance-to-water map is rendered in grey levels calibrated from 0 to
10,000 m (`GRAY` dictionary of the script), with the file's "no data" value
enabled: the page reads the distance back from the grey level (~40 m
precision).

Constraint layers are rendered with a single coloured class (`STYLE`
dictionary of the script: value shown and colour), whatever their style in
QGIS. The sensitivity layers, in greyscale in the project, thus get the colour
of their constraint. If you change a colour, change it in both places: `STYLE`
and `config.js`.

Tiles are rendered opaque: opacity is set on the page (default value in
`config.js`). If you change a style in QGIS, delete the layer's `.pmtiles`,
run the export again **and** update its legend in `config.js`.

### Industrial demand (without QGIS)

The Total power tiles, and the 2 and 5 km radii of Only process heat, are
computed without QGIS from `results_base` and `results_no_elec`, with the
colours of `config.js` (Python with numpy, Pillow and GDAL, e.g. Anaconda):

```
python tools/make_demand_tiles.py                     # the missing files
python tools/make_demand_tiles.py thermal_cogen_5km   # redo this file
```

## 2. Local preview

```
python tools/serve.py
```
then open <http://localhost:8000>. Do not use `python -m http.server`: it does
not support the HTTP Range requests that the `.pmtiles` files need. A layer
whose `.pmtiles` is missing is greyed out ("Not published yet").

`config.js` reads the tiles from the OVH bucket (section 3); the bucket also
accepts requests from `http://localhost:8000`. To preview tiles that are only
on your computer, temporarily set `tilesBaseUrl: "tiles/"`.

## 3. Hosting: GitHub Pages + OVH bucket

The page is served by GitHub Pages from this repository (`main` branch, root
folder), under the custom domain <https://smrmap.eu/> (file `CNAME`; the old
address <https://antoinelarb.github.io/smr-map/> redirects to it). To update it, commit and
push: the page is online within a minute.

The tiles are not in the repository (1.8 GB, some files over 100 MB). They
are in the OVH S3 bucket `smr-map` (RBX region), readable by everyone, under
`tiles/`. `config.js` points to it:
`tilesBaseUrl: "https://smr-map.s3.rbx.io.cloud.ovh.net/tiles/"`.

Upload a tile with the AWS CLI, using an `ovh` profile whose
configuration (`~/.aws/config`) contains
`endpoint_url = https://s3.rbx.io.cloud.ovh.net`:
```
aws --profile ovh s3 cp tiles/thermal_cogen_10km.pmtiles s3://smr-map/tiles/ --acl public-read --content-type application/octet-stream --cache-control "public, max-age=604800, immutable"
```
- `--acl public-read` is required: OVH does not support bucket policies, so
  each file must be made public.
- `--cache-control` lets browsers keep the tiles for one week without asking
  the server again. **Never overwrite a tile with new content under the same
  name**: visitors would keep the old version for up to a week. Upload the new
  version under a new file name (e.g. `thermal_cogen_10km_v2.pmtiles`), change
  its `id` in `config.js`, push, then delete the old file.
- To change the headers of a file already in the bucket, copy it onto itself
  in one request (`aws s3 cp` fails on large files with OVH because of the
  multipart ETag check):
  ```
  aws --profile ovh s3api copy-object --bucket smr-map --key tiles/NAME.pmtiles --copy-source smr-map/tiles/NAME.pmtiles --metadata-directive REPLACE --acl public-read --content-type application/octet-stream --cache-control "public, max-age=604800, immutable"
  ```

CORS rule of the bucket
(`aws --profile ovh s3api put-bucket-cors --bucket smr-map --cors-configuration file://cors.json`):
```json
{"CORSRules": [{
  "AllowedOrigins": ["https://smrmap.eu", "https://antoinelarb.github.io", "http://localhost:8000"],
  "AllowedMethods": ["GET", "HEAD"],
  "AllowedHeaders": ["range", "if-match"],
  "ExposeHeaders": ["etag", "content-length", "content-range"],
  "MaxAgeSeconds": 3000
}]}
```

## 4. Settings in `config.js`

- `title`, `footer`: page title and text at the bottom of the panel;
- `paper`: link to the article (hidden while `url` is empty);
- `defaultLayers`: layers ticked on load;
- `groups`: group titles, `collapsed: true` to fold a group;
- `rasters`: order in the panel, displayed name (`title`), opacity, legend.

## Installation data

`data/industry.geojson` comes from `EU_CO2_2023_updated.gpkg`. `heat_MW` and
`elec_MW` are annual average powers (annual energy / 8,760 h). Twelve
Norwegian installations have infinite or empty heat and electricity values in
the GeoPackage. They are published with these fields empty ("Not available" on
the map). To rebuild the file after an update of the GeoPackage (standard
Python, without QGIS):

```
python tools/make_industry_data.py "path/to/EU_CO2_2023_updated.gpkg"
```

## Option: GeoTIFF copies for a Zenodo deposit

With `EXPORT_COG = True`, the QGIS script also writes `zenodo/<id>.tif`,
compressed Cloud Optimized GeoTIFF copies.

## Third-party components

- MapLibre GL JS 5.24.0 (BSD-3);
- PMTiles JS 4.4.1 and Python 3.8.1 (BSD-3);
- OpenFreeMap base map (data © OpenStreetMap contributors);
- Natural Earth outlines (public domain);
- Archivo font (Google Fonts, OFL).
