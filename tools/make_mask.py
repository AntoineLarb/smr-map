"""
Régénère data/mask.geojson, l'emprise à laquelle la page découpe les rasters :
les pays listés dans TARGET, plus une bande de BUFFER_M mètres en mer, moins
les terres des autres pays.

Prérequis (hors QGIS) :
    pip install geopandas pyproj
    télécharger ne_10m_admin_0_countries.geojson (Natural Earth, domaine public) :
    https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson

Utilisation :
    python tools/make_mask.py ne_10m_admin_0_countries.geojson data/mask.geojson
    python tools/make_mask.py ne_10m_admin_0_countries.geojson data/land.geojson 0
      (troisième argument : bande en mer en mètres ; 0 = terres seules, base de
       « Show remaining land »)

Codes pays : colonne ADM0_A3 de Natural Earth (FRA, DEU, ...).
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

# Pays de la couche Industry : UE27 sans Malte, plus la Norvège.
# ALD = Åland (Finlande) ; CYN, CNM, ESB, WSB = reste de l'île de Chypre.
TARGET = ["CYN", "CNM", "ESB", "WSB", "AUT", "BEL", "BGR", "CYP", "CZE", "DEU", "DNK", "EST", "ESP", "FIN", "ALD",
          "FRA", "GRC", "HRV", "HUN", "IRL", "ITA", "LTU", "LUX", "LVA", "NLD", "NOR", "POL", "PRT", "ROU", "SWE",
          "SVN", "SVK"]
BUFFER_M = 15000          # bande en mer, au-delà des 10 km des anneaux de demande
EXTENT = (-32, 26, 46, 72)  # lon/lat ; coupe les territoires lointains et le Svalbard


def main(src, dst, buffer_m=BUFFER_M):
    g = gpd.read_file(src)
    bb = box(*EXTENT)
    g = g[g.intersects(bb)].copy()
    g["geometry"] = g.geometry.intersection(bb)
    tgt, oth = g[g["ADM0_A3"].isin(TARGET)], g[~g["ADM0_A3"].isin(TARGET)]
    missing = set(TARGET) - set(tgt["ADM0_A3"])
    if missing:
        raise SystemExit(f"Codes introuvables : {sorted(missing)}")
    to3035 = pyproj.Transformer.from_crs(4326, 3035, always_xy=True).transform
    to4326 = pyproj.Transformer.from_crs(3035, 4326, always_xy=True).transform
    t = transform(to3035, unary_union(list(tgt.geometry)))
    o = transform(to3035, unary_union(list(oth.geometry)))
    keep = (t.buffer(buffer_m, resolution=4) if buffer_m else t).difference(o).simplify(150, preserve_topology=True).buffer(0)
    keep = set_precision(transform(to4326, keep), 0.0001)
    parts = list(keep.geoms) if keep.geom_type == "MultiPolygon" else [keep]
    parts = [p for p in parts if transform(to3035, p).area > 2e6]  # retire les éclats < 2 km²
    fc = {"type": "FeatureCollection", "name": "data_extent",
          "metadata": {"source": "Natural Earth 1:10m admin 0 countries (public domain)",
                       "countries": TARGET, "sea_buffer_km": buffer_m / 1000},
          "features": [{"type": "Feature", "properties": {}, "geometry": mapping(p)} for p in parts]}
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(fc, f, separators=(",", ":"))
    print(f"{len(parts)} polygones écrits dans {dst}")


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4):
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) == 4 else BUFFER_M)
