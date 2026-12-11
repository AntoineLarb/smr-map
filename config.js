/*
 * Page configuration.
 * Layer names, order and colours follow the QGIS project "SMR for EU.qgz".
 * In the layer panel, a layer higher in the list is drawn on top.
 */
window.ATLAS_CONFIG = {
  title: "SMRMap",
  footer: "", // text shown at the bottom of the layer panel; leave "" to hide
  // Logos at the bottom of the layer panel (height in pixels on screen,
  // optional caption shown in small type above the logo)
  logos: [
    { src: "assets/logos/uliege.png", alt: "Université de Liège", href: "https://www.uliege.be/", height: 40 },
    { src: "assets/logos/sckcen.png", alt: "SCK CEN", href: "https://www.sckcen.be/", height: 20, caption: "With the financial support of" },
  ],

  // Short text shown at the top of the layer panel; "" to hide.
  about: "Explore industrial heat and electricity demand across Europe, including its location and magnitude, and identify demand that could be served by SMRs. Siting constraints can be explored through different implementation scenarios or selected individually. By combining these constraints, users can identify areas potentially accessible to SMRs and assess the corresponding local industrial demand.",

  // Link to the article, shown at the top right of the page. While `url` is
  // empty the link is hidden. Example: url: "https://doi.org/10.1038/..."
  // Until the article is out, the button points to the ORBi profile: put the DOI link here on publication.
  // `cite` is the article as it appears in the reference list ({paper} in `sources` below).
  paper: { url: "https://orbi.uliege.be/profile?uid=p289370", label: "Read the article", cite: "Larbanois, A. et al. Article in preparation." },

  // Where the .pmtiles files live: "tiles/" next to the page, or the full URL
  // of a bucket that supports HTTP range requests and CORS.
  tilesBaseUrl: "https://smr-map.s3.rbx.io.cloud.ovh.net/tiles/",

  // Base map (MapLibre style URL). OpenFreeMap is free and needs no key.
  basemap: "https://tiles.openfreemap.org/styles/positron",
  // Simplified country outlines (Natural Earth), used if the base map cannot load.
  basemapFallback: "data/countries.geojson",

  // "Show remaining land": the map shows the land left once every ticked
  // constraint is removed. Each constraint says how: combine "remove" (its
  // coloured pixels are excluded) or "keep" (its coloured pixels are the
  // acceptable ones). `land` is the starting surface (tools/make_mask.py, 0 m).
  combine: {
    label: "Show remaining land",
    hint: "",
    legend: "Land left after the ticked constraints",
    color: "#00a087",
    opacity: 0.75,
    land: "data/land.geojson",
    // "Show remaining demand", at the top of this group: the demand layers are
    // shown only on the land left after the ticked constraints. Remove
    // demandGroup to drop the box.
    demandGroup: "heat",
    demandDefault: "thermal_cogen",   // ticked with the box if no demand layer is
    demandLabel: "Show remaining demand",
    demandHint: "Demand only on the remaining land (that of the ticked scenario, or left by the ticked constraints): what an SMR sited there could serve within its service radius.",
    // Scenarios are presets of the constraints ("preset" on each scenario,
    // Table 1 of the article: constraint id -> variant id, or true to tick).
    // While a scenario is ticked, its own layer shows the land and the
    // constraints only show its settings. Ticking Constraints (manual mode)
    // or changing a constraint unticks the scenario.
    scenarioGroup: "feasibility",
    scenarioUsed: "Used for the remaining demand",
    presetNote: "Set to the {scenario} scenario. Tick Constraints to show them and change them by hand."
  },

  // Raster layers are cut to this extent in the browser: the 27 countries of
  // the industry layer (EU27 without Malta, plus Norway; all of Cyprus) and a
  // 15 km strip at sea (Natural Earth 1:10m borders). Made with
  // tools/make_mask.py. Set to "" to show the full rasters.
  mask: "data/mask.geojson",

  view: { center: [10.5, 51.5], zoom: 3.6 },

  // Layers ticked when the page opens (ids below, plus "industry" and "basemap").
  defaultLayers: ["basemap"],

  // Panel groups, top to bottom. collapsed: true folds a group on load;
  // selectAll: false removes the box that ticks every layer of the group;
  // note: small text shown under the group's layers; combine: true adds the
  // "remaining land" switch at the top of the group (see `combine` below).
  groups: [
    { id: "feasibility", title: "Implementation scenarios", selectAll: false },
    { id: "constraints", title: "Constraints", combine: true, selectAll: false,
      // box next to the title: manual mode (constraints drawn with their colours)
      manual: true, manualTitle: "Set the constraints by hand",
      note: "* Grey areas show where an SMR could be sited with respect to this constraint, i.e. where land use within the chosen radius is compatible. Accepted land use: industrial areas, ports, agricultural areas and forests. Not accepted: continuous and discontinuous urban areas, natural areas, areas with medium or high landslide risk, airports, landfill sites, urban green spaces, and sport and leisure areas." },
    { id: "heat",        title: "Industrial demand", selectAll: false }
  ],

  // Raster layers, in panel order within each group. `id` is the tile file
  // name (tiles/<id>.pmtiles): do not change it. `title` is the name shown in
  // the panel; `opacity` is the default (0 to 1); legends copy the QGIS styles.
  // Water cooling reads the distance-to-water tiles (water_distance, grey
  // levels for 0 to 10 km) and keeps the land whose distance to water is at
  // most the chosen distance ("transform"). Optional: "reachFrom": "<layer id>"
  // in the transform adds that layer's radius, and "requires": "<layer id>"
  // ticks that layer along with this one.
  // `variants`: sensitivity versions of one constraint, one tile file each;
  // the panel shows one at a time, with `variantLabel` above the choices
  // ({v} in a title, if used, is replaced by the chosen variant).
  // `choices` (instead of variantLabel): several rows of buttons, one per
  // variant field, e.g. maximum temperature and service radius.
  // `describe`: sentence shown with the value on click and in the PNG legend
  // ({v} = chosen service radius, {temp} = chosen maximum temperature).
  // `query: true` shows the value under the cursor on click, read back from
  // the tile colours with the legend ramp (so the ramp must match QGIS).
  rasters: [
    {"id": "feasibility_restrictive", "group": "feasibility", "title": "Restrictive", "opacity": 0.6, "legend": {"type": "classes", "items": [{"color": "#dc1010"}]}, "preset": {"exclusion_footprint": "exclusion_footprint_5km", "water_cooling": "water_cooling_6000m", "exclusion_flood": "exclusion_flood_1m", "exclusion_natura2000": true, "exclusion_landslide": true, "exclusion_slope": "exclusion_slope_247", "exclusion_airport": "exclusion_airport_10km", "exclusion_seveso": "exclusion_seveso_5km", "exclusion_seismic": "exclusion_seismic_8km"}},
    {"id": "feasibility_realistic", "group": "feasibility", "title": "Realistic", "opacity": 0.6, "legend": {"type": "classes", "items": [{"color": "#33a02c"}]}, "preset": {"exclusion_footprint": "exclusion_footprint_1km", "water_cooling": "water_cooling_3000m", "exclusion_flood": "exclusion_flood_3m", "exclusion_natura2000": true, "exclusion_landslide": true, "exclusion_slope": "exclusion_slope_245", "exclusion_airport": "exclusion_airport_5km", "exclusion_seveso": "exclusion_seveso_1km", "exclusion_seismic": "exclusion_seismic_8km"}},
    {"id": "feasibility_open_nowater", "group": "feasibility", "title": "Optimistic, no water", "opacity": 0.6, "legend": {"type": "classes", "items": [{"color": "#1f78b4"}]}, "preset": {"exclusion_footprint": "exclusion_footprint_1km", "exclusion_flood": "exclusion_flood_5m", "exclusion_landslide": true, "exclusion_slope": "exclusion_slope_239", "exclusion_airport": "exclusion_airport_3km", "exclusion_seveso": "exclusion_seveso_500m", "exclusion_seismic": "exclusion_seismic_8km"}},
    {"id": "feasibility_open", "group": "feasibility", "title": "Optimistic", "opacity": 0.6, "legend": {"type": "classes", "items": [{"color": "#5c47e5"}]}, "preset": {"exclusion_footprint": "exclusion_footprint_500m", "water_cooling": "water_cooling_3500m", "exclusion_flood": "exclusion_flood_5m", "exclusion_landslide": true, "exclusion_slope": "exclusion_slope_239", "exclusion_airport": "exclusion_airport_3km", "exclusion_seveso": "exclusion_seveso_500m", "exclusion_seismic": "exclusion_seismic_8km"}},
    {"id": "exclusion_footprint", "group": "constraints", "title": "Exclusion area*", "opacity": 0.6, "legend": {"type": "classes", "items": [{"color": "#868686"}]}, "variantLabel": "Radius", "default": "exclusion_footprint_1km", "variants": [{"id": "exclusion_footprint_100m", "label": "100 m", "value": 100}, {"id": "exclusion_footprint_500m", "label": "500 m", "value": 500}, {"id": "exclusion_footprint_1km", "label": "1 km", "value": 1000}, {"id": "exclusion_footprint_2km", "label": "2 km", "value": 2000}, {"id": "exclusion_footprint_5km", "label": "5 km", "value": 5000}], "combine": "keep"},
    {"id": "water_cooling", "group": "constraints", "title": "Water cooling", "opacity": 1.0, "legend": {"type": "classes", "items": [{"color": "#1041dc"}]}, "combine": "within", "transform": {"type": "within", "max": 10000, "color": "#1041dc"}, "variantLabel": "Maximum distance to a water source", "default": "water_cooling_3000m", "variants": [{"id": "water_cooling_500m", "label": "500 m", "tile": "water_distance", "value": 500}, {"id": "water_cooling_1000m", "label": "1 km", "tile": "water_distance", "value": 1000}, {"id": "water_cooling_3000m", "label": "3 km", "tile": "water_distance", "value": 3000}, {"id": "water_cooling_3500m", "label": "3.5 km", "tile": "water_distance", "value": 3500}, {"id": "water_cooling_6000m", "label": "6 km", "tile": "water_distance", "value": 6000}]},
    {"id": "exclusion_flood", "group": "constraints", "title": "Flood", "opacity": 1.0, "legend": {"type": "classes", "items": [{"color": "#0b4872"}]}, "variantLabel": "Maximum flood height", "default": "exclusion_flood_3m", "variants": [{"id": "exclusion_flood_1m", "label": "1 m"}, {"id": "exclusion_flood_3m", "label": "3 m"}, {"id": "exclusion_flood_5m", "label": "5 m"}], "combine": "remove"},
    {"id": "exclusion_natura2000", "group": "constraints", "title": "Natura 2000", "opacity": 0.8, "legend": {"type": "classes", "items": [{"color": "#c68815"}]}, "combine": "remove"},
    {"id": "exclusion_landslide", "group": "constraints", "title": "Landslide", "opacity": 0.8, "legend": {"type": "classes", "items": [{"color": "#7f3737"}]}, "combine": "remove"},
    {"id": "exclusion_slope", "group": "constraints", "title": "Slope", "opacity": 0.8, "legend": {"type": "classes", "items": [{"color": "#245f34"}]}, "variantLabel": "Maximum slope", "default": "exclusion_slope_245", "variants": [{"id": "exclusion_slope_247", "label": "15%"}, {"id": "exclusion_slope_245", "label": "20%"}, {"id": "exclusion_slope_239", "label": "30%"}], "combine": "remove"},
    {"id": "exclusion_airport", "group": "constraints", "title": "Airport", "opacity": 0.8, "legend": {"type": "classes", "items": [{"color": "#00abbb"}]}, "variantLabel": "Minimum distance from airports", "default": "exclusion_airport_5km", "variants": [{"id": "exclusion_airport_3km", "label": "3 km"}, {"id": "exclusion_airport_5km", "label": "5 km"}, {"id": "exclusion_airport_10km", "label": "10 km"}], "combine": "remove"},
    {"id": "exclusion_seveso", "group": "constraints", "title": "SEVESO", "opacity": 1.0, "legend": {"type": "classes", "items": [{"color": "#dc54cd"}]}, "variantLabel": "Minimum distance from SEVESO sites", "default": "exclusion_seveso_500m", "variants": [{"id": "exclusion_seveso_100m", "label": "100 m"}, {"id": "exclusion_seveso_500m", "label": "500 m"}, {"id": "exclusion_seveso_1km", "label": "1 km"}, {"id": "exclusion_seveso_5km", "label": "5 km"}], "combine": "remove"},
    {"id": "exclusion_seismic", "group": "constraints", "title": "Seismic fault", "opacity": 0.5, "legend": {"type": "classes", "items": [{"color": "#e5e532"}]}, "variantLabel": "Minimum distance from seismic faults", "default": "exclusion_seismic_8km", "variants": [{"id": "exclusion_seismic_8km", "label": "8 km"}], "combine": "remove"},
    {"id": "thermal_cogen", "group": "heat", "query": true, "title": "Total power for cogeneration", "opacity": 0.56, "legend": {"type": "ramp", "unit": "MWth", "stops": [[0.0, "#ffffd4", 0.0], [190.11, "#fedc94", 1.0], [380.21, "#febf66", 1.0], [570.32, "#fda843", 1.0], [760.42, "#fb9427", 1.0], [950.53, "#e87619", 1.0], [1140.64, "#d15a0d", 1.0], [1316.12, "#b34508", 1.0], [1462.36, "#993404", 1.0]]}, "choices": [{"key": "temp", "label": "Maximum process heat temperature"}, {"key": "label", "label": "Service radius"}], "default": "thermal_cogen_10km", "variants": [{"id": "thermal_cogen_300_2km", "label": "2 km", "temp": "300 °C"}, {"id": "thermal_cogen_300_5km", "label": "5 km", "temp": "300 °C"}, {"id": "thermal_cogen_300_10km", "label": "10 km", "temp": "300 °C"}, {"id": "thermal_cogen_2km", "label": "2 km", "temp": "500 °C"}, {"id": "thermal_cogen_5km", "label": "5 km", "temp": "500 °C"}, {"id": "thermal_cogen_10km", "label": "10 km", "temp": "500 °C"}, {"id": "thermal_cogen_800_2km", "label": "2 km", "temp": "800 °C"}, {"id": "thermal_cogen_800_5km", "label": "5 km", "temp": "800 °C"}, {"id": "thermal_cogen_800_10km", "label": "10 km", "temp": "800 °C"}], "describe": "Total power considered for cogeneration. The maximum temperature considered for industrial heat demand is {temp}. A service radius of {v} is used to capture the surrounding industries."},
    {"id": "heat_500_800_10km", "group": "heat", "query": true, "title": "Only process heat demand, 500⁠–⁠800 °C", "opacity": 1.0, "legend": {"type": "ramp", "unit": "MWth", "stops": [[0.0, "#fcfbfd", 0.0], [30.2, "#d0d0e6", 1.0], [60.41, "#b7b7d8", 1.0], [90.61, "#a6a3cd", 1.0], [120.82, "#9490c3", 1.0], [151.02, "#807dba", 1.0], [181.22, "#66499f", 1.0], [209.1, "#54278f", 1.0], [232.34, "#3f007d", 1.0]]}, "variantLabel": "Service radius", "default": "heat_500_800_10km", "variants": [{"id": "heat_500_800_2km", "label": "2 km"}, {"id": "heat_500_800_5km", "label": "5 km"}, {"id": "heat_500_800_10km", "label": "10 km"}], "describe": "Process heat demand between 500 and 800 °C. A service radius of {v} is used to capture the surrounding industries."},
    {"id": "heat_300_500_10km", "group": "heat", "query": true, "title": "Only process heat demand, 300⁠–⁠500 °C", "opacity": 1.0, "legend": {"type": "ramp", "unit": "MWth", "stops": [[0.0, "#f7fcf5", 0.0], [49.95, "#ccebc5", 1.0], [99.91, "#b6e2af", 1.0], [149.86, "#a1d99b", 1.0], [199.82, "#74c476", 1.0], [249.77, "#41ab5d", 1.0], [299.73, "#238b45", 1.0], [345.84, "#006d2c", 1.0], [384.27, "#00441b", 1.0]]}, "variantLabel": "Service radius", "default": "heat_300_500_10km", "variants": [{"id": "heat_300_500_2km", "label": "2 km"}, {"id": "heat_300_500_5km", "label": "5 km"}, {"id": "heat_300_500_10km", "label": "10 km"}], "describe": "Process heat demand between 300 and 500 °C. A service radius of {v} is used to capture the surrounding industries."},
    {"id": "heat_lt300_10km", "group": "heat", "query": true, "title": "Only process heat demand, below 300 °C", "opacity": 0.6, "legend": {"type": "ramp", "unit": "MWth", "stops": [[0.0, "#fff5f0", 0.0], [57.14, "#f7684b", 1.0], [114.28, "#e54436", 1.0], [171.43, "#d32020", 1.0], [228.57, "#67000d", 1.0]]}, "variantLabel": "Service radius", "default": "heat_lt300_10km", "variants": [{"id": "heat_lt300_2km", "label": "2 km"}, {"id": "heat_lt300_5km", "label": "5 km"}, {"id": "heat_lt300_10km", "label": "10 km"}], "describe": "Process heat demand below 300 °C. A service radius of {v} is used to capture the surrounding industries."}
  ],

  industry: {
    title: "Industry",
    url: "data/industry.geojson?v=2026-11-03", // change ?v= after updating the file
    year: 2023,
    color: "#000000",       // QGIS style: black circle, white outline
    outline: "#ffffff"
  },

  basemapTitle: "Base map",

  // "Data and references" window, opened from the button at the top right of
  // the page. `link` on a note adds a button to an outside page. In the texts, {key} cites `references.key` ({a,b} cites
  // several); numbers follow the order of first citation. {paper} is the
  // article above (paper.cite, paper.url). In references, *text* is set in
  // italics and **text** in bold. A reference that is never cited is listed
  // at the end.
  sources: {
    title: "Data and references",
    notes: [
      { title: "Download the data",
        text: "The results and input data behind this map are free to download from Zenodo {zenodo}. The dataset contains:",
        link: { url: "https://doi.org/10.5281/zenodo.24366022", label: "Open the dataset on Zenodo" },
        items: [
          { title: "Siting scenarios", text: "Maps of the areas where an SMR could be sited, for each of the four implementation scenarios (GeoTIFF)." },
          { title: "Industrial demand", text: "Maps of the demand located within 2, 5 or 10 km of each point, for heat and electricity together (cogeneration) or heat only. Each map covers one temperature range: below 300 °C, 300–500 °C, 500–800 °C or above 800 °C (GeoTIFF)." },
          { title: "SMR deployment", text: "Sites selected by the optimisation, with their coordinates, number of modules and installed capacity, for cogeneration or heat only. There is one set of results per service radius, scenario, maximum temperature and SMR size, from 30 to 800 MWth (GeoPackage and CSV)." }
        ] },
      { title: "References for the implementation constraints",
        items: [
          { title: "Exclusion area", text: "Land use around each site is classified with CORINE Land Cover {clc}. The accepted categories are listed in the note under Constraints." },
          { title: "Water cooling", text: "Water sources are taken from CORINE Land Cover {clc} and HydroSHEDS {hydro}. Only rivers with a flow rate of the order of 10 m³ s⁻¹ or more are retained {hoying}." },
          { title: "Flood", text: "River flood depths come from the JRC flood hazard maps for Europe {flood}." },
          { title: "Natura 2000", text: "Protected sites come from the Natura 2000 dataset of the European Environment Agency {natura}." },
          { title: "Landslide", text: "Landslide susceptibility is based on the European Landslide Susceptibility Map (ELSUS) {elsus}." },
          { title: "Slope", text: "Slopes are derived from the EU-DEM digital elevation model {slope}." },
          { title: "Airport", text: "Airport locations are taken from OurAirports {airport}." },
          { title: "SEVESO", text: "No public dataset locates the establishments covered by the Seveso III Directive {seveso} at European scale, so their locations are approximated in the article {paper}." },
          { title: "Seismic fault", text: "Active faults come from the European Fault-Source Model (EFSM20) {efsm}, the geological basis of the European Seismic Hazard Model (ESHM20) {eshm}." }
        ] },
      { title: "References for the industrial demand",
        text: "Industrial electricity and heat demand data originally come from the JRC high-resolution Energy Atlas {atlas} and are combined with data from the EU Emissions Trading System {eutl,pyeutl}. The methodology is described in the article {paper}." }
    ],
    references: {
      clc:     { text: "European Environment Agency. CORINE Land Cover 2018 (raster 100 m), Europe, 6-yearly, version 2020_20u1 (2020).", url: "https://doi.org/10.2909/960998c1-1870-4e82-8051-6485205ebbac" },
      elsus:   { text: "Wilde, M., Günther, A., Reichenbach, P., Malet, J.-P. & Hervás, J. Pan-European landslide susceptibility mapping: ELSUS Version 2. *J. Maps* **14**, 97–104 (2018).", url: "https://doi.org/10.1080/17445647.2018.1432511" },
      hydro:   { text: "Lehner, B. & Grill, G. Global river hydrography and network routing: baseline data and new approaches to study the world's large river systems. *Hydrol. Process.* **27**, 2171–2186 (2013).", url: "https://doi.org/10.1002/hyp.9740" },
      flood:   { text: "Baugh, C. et al. River flood hazard maps for Europe and the Mediterranean Basin region. European Commission, Joint Research Centre (2026).", url: "https://data.europa.eu/89h/1d128b6c-a4ee-4858-9e34-6210707f3c81" },
      natura:  { text: "European Environment Agency. Natura 2000, version end 2024 (2025).", url: "https://doi.org/10.2909/91357f39-7866-41ce-b447-43905c364ec8" },
      slope:   { text: "European Environment Agency. EU-DEM v1.0 slope. Eurostat GISCO (2012).", url: "https://ec.europa.eu/eurostat/web/gisco/geodata/digital-elevation-model/eu-dem" },
      airport: { text: "OurAirports. World Airports (2026).", url: "https://hub.arcgis.com/datasets/esri-de-content::world-airports/about" },
      seveso:  { text: "European Parliament and Council of the European Union. Directive 2012/18/EU of 4 July 2012 on the control of major-accident hazards involving dangerous substances. *Off. J. Eur. Union* **L 197** (2012).", url: "https://eur-lex.europa.eu/eli/dir/2012/18/oj" },
      efsm:    { text: "Basili, R. et al. Insights on the European Fault-Source Model (EFSM20) as input to the 2020 update of the European Seismic Hazard Model (ESHM20). EGU General Assembly 2020, EGU2020-7008 (2020).", url: "https://doi.org/10.5194/egusphere-egu2020-7008" },
      eshm:    { text: "Danciu, L. et al. The 2020 update of the European Seismic Hazard Model (ESHM20): model overview, version v01. EFEHR European Facilities of Earthquake Hazard and Risk (2021).", url: "https://doi.org/10.12686/a15" },
      eutl:    { text: "Abrell, J. Database for the European Union Transaction Log (2021).", url: "https://www.euets.info/" },
      pyeutl:  { text: "Abrell, J. pyeutl. GitHub (2026).", url: "https://github.com/jabrell/pyeutl" },
      atlas:   { text: "Hidalgo Gonzalez, I. & Uihlein, A. High-resolution energy atlas. JRC136080 (Publications Office of the European Union, 2023).", url: "https://doi.org/10.2760/83784" },
      hoying:  { text: "Hoying, C., Koza-Reinders, J. & Marks, C. SMR Site Feasibility Study for LENOWISCO (2023)." },
      zenodo:  { text: "Larbanois, A. (2026). A European map of SMR deployment potential for industry: Results and input data [Dataset]. Zenodo.", url: "https://doi.org/10.5281/zenodo.24366022" }
    }
  }
};
