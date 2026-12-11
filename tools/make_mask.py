"""
Rebuilds data/mask.geojson, the extent to which the page cuts the rasters:
the countries listed in TARGET, plus a strip of BUFFER_M metres at sea, minus
the land of the other countries.

Requirements (outside QGIS):
    pip install geopandas pyproj
    download ne_10m_admin_0_countries.geojson (Natural Earth, public domain):
    https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson

Usage:
    python tools/make_mask.py ne_10m_admin_0_countries.geojson data/mask.geojson
    python tools/make_mask.py ne_10m_admin_0_countries.geojson data/land.geojson 0
      (third argument: strip at sea in metres; 0 = land only, the base of
       "Show remaining land")

Country codes: ADM0_A3 column of Natural Earth (FRA, DEU, ...).
"""
import json
import sys
import warnings

import geopandas as gpd
import pyproj
from shapely import set_precision
from shapely.geometry import box, mapping
from shapely.ops import transform, unary_union

warnings.filterwarnings("ignore")

# Countries of the Industry layer: EU27 without Malta, plus Norway.
# ALD = Åland (Finland); CYN, CNM, ESB, WSB = rest of the island of Cyprus.
TARGET = ["CYN", "CNM", "ESB", "WSB", "AUT", "BEL", "BGR", "CYP", "CZE", "DEU", "DNK", "EST", "ESP", "FIN", "ALD",
          "FRA", "GRC", "HRV", "HUN", "IRL", "ITA", "LTU", "LUX", "LVA", "NLD", "NOR", "POL", "PRT", "ROU", "SWE",
          "SVN", "SVK"]
BUFFER_M = 15000          # strip at sea, beyond the 10 km of the demand rings
EXTENT = (-32, 26, 46, 72)  # lon/lat; cuts the overseas territories and Svalbard


def main(src, dst, buffer_m=BUFFER_M):
    g = gpd.read_file(src)
    bb = box(*EXTENT)
    g = g[g.intersects(bb)].copy()
    g["geometry"] = g.geometry.intersection(bb)
    tgt, oth = g[g["ADM0_A3"].isin(TARGET)], g[~g["ADM0_A3"].isin(TARGET)]
    missing = set(TARGET) - set(tgt["ADM0_A3"])
    if missing:
        raise SystemExit(f"Codes not found: {sorted(missing)}")
    to3035 = pyproj.Transformer.from_crs(4326, 3035, always_xy=True).transform
    to4326 = pyproj.Transformer.from_crs(3035, 4326, always_xy=True).transform
    t = transform(to3035, unary_union(list(tgt.geometry)))
    o = transform(to3035, unary_union(list(oth.geometry)))
    keep = (t.buffer(buffer_m, resolution=4) if buffer_m else t).difference(o).simplify(150, preserve_topology=True).buffer(0)
    keep = set_precision(transform(to4326, keep), 0.0001)
    parts = list(keep.geoms) if keep.geom_type == "MultiPolygon" else [keep]
    parts = [p for p in parts if transform(to3035, p).area > 2e6]  # drops slivers < 2 km²
    fc = {"type": "FeatureCollection", "name": "data_extent",
          "metadata": {"source": "Natural Earth 1:10m admin 0 countries (public domain)",
                       "countries": TARGET, "sea_buffer_km": buffer_m / 1000},
          "features": [{"type": "Feature", "properties": {}, "geometry": mapping(p)} for p in parts]}
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(fc, f, separators=(",", ":"))
    print(f"{len(parts)} polygons written to {dst}")


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4):
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) == 4 else BUFFER_M)
