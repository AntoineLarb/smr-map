"""
Tuiles des couches "Industrial demand", calculées sans QGIS à partir des GeoTIFF
de convolution (results_base et results_no_elec, à côté du dossier du site).

    python tools/make_demand_tiles.py                     # les fichiers manquants
    python tools/make_demand_tiles.py thermal_cogen_5km   # refait ces fichiers

Demande Python avec numpy, Pillow et GDAL (Anaconda convient).

Les GeoTIFF de cogénération contiennent l'électricité (convertie en puissance
thermique) et UNE SEULE bande de chaleur. "Process heat up to 500 °C" y ajoute donc
la chaleur des bandes inférieures, comme HEAT_CUMULATIVE dans smr_00_config.py.
La rampe de couleurs est celle de la légende dans config.js.
"""
import io
import json
import math
import os
import sqlite3
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor, as_completed

import numpy as np
from osgeo import gdal, osr
from PIL import Image

import atlas_tiles

gdal.UseExceptions()

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAPPING = os.path.dirname(SITE)
COGEN = os.path.join(MAPPING, "results_base", "smr_conv_outputs")    # électricité + une bande
HEAT = os.path.join(MAPPING, "results_no_elec", "smr_conv_outputs")  # une bande seule
ZOOM_MIN, ZOOM_MAX = 3, 10
MERC = 20037508.342789244
SIZE = 256

# nom des tuiles ({r} = rayon en km) -> GeoTIFF à additionner
RECIPES = {
    "thermal_cogen_300_{r}km": [(COGEN, "heat_low")],
    "thermal_cogen_{r}km":     [(COGEN, "heat_300_500"), (HEAT, "heat_low")],  # 500 °C
    "thermal_cogen_800_{r}km": [(COGEN, "heat_500_800"), (HEAT, "heat_low"), (HEAT, "heat_300_500")],
    "heat_lt300_{r}km":        [(HEAT, "heat_low")],
    "heat_300_500_{r}km":      [(HEAT, "heat_300_500")],
    "heat_500_800_{r}km":      [(HEAT, "heat_500_800")],
}
SOURCES = {name.format(r=r): [os.path.join(d, f"smr_conv_{band}_{r}km.tif") for d, band in parts]
           for name, parts in RECIPES.items() for r in (2, 5, 10)}


def legend_stops(tile_id):
    """Rampe de la légende de config.js : [[valeur, "#rrggbb", alpha], ...]."""
    with open(os.path.join(SITE, "config.js"), encoding="utf-8") as f:
        for line in f:
            if line.startswith('    {"id": '):
                layer = json.loads(line.strip().rstrip(","))
                if tile_id in [v["id"] for v in layer.get("variants", [])]:
                    return layer["legend"]["stops"]
    raise KeyError(f"{tile_id} n'est dans aucune couche de config.js")


def load(paths):
    """Somme des rasters, recadrée sur les données. Retourne (tableau, x0, y0, pixel)."""
    total = None
    for p in paths:
        ds = gdal.Open(p)
        a = ds.ReadAsArray().astype(np.float32)
        a[a == ds.GetRasterBand(1).GetNoDataValue()] = 0
        gt = ds.GetGeoTransform()
        total = a if total is None else total + a
    rows, cols = np.where(total.any(axis=1))[0], np.where(total.any(axis=0))[0]
    r0, c0 = rows[0], cols[0]
    return total[r0:rows[-1] + 1, c0:cols[-1] + 1], gt[0] + c0 * gt[1], gt[3] + r0 * gt[5], gt[1]


def overviews(a):
    """Moyennes par blocs de 2, pour que les petits zooms ne perdent pas les petites zones."""
    levels = [a]
    while max(levels[-1].shape) > 256:
        b = levels[-1]
        b = np.pad(b, ((0, b.shape[0] % 2), (0, b.shape[1] % 2)))
        levels.append((b[::2, ::2] + b[1::2, ::2] + b[::2, 1::2] + b[1::2, 1::2]) / 4)
    return levels


def colourise(v, stops):
    """Interpolation linéaire de la rampe, comme QGIS (au-delà du maximum : dernière couleur)."""
    vals = np.array([s[0] for s in stops])
    rgba = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] + [round(s[2] * 255)] for s in stops], float)
    k = np.clip(np.searchsorted(vals, v, side="right") - 1, 0, len(vals) - 2)
    t = np.clip((v - vals[k]) / (vals[k + 1] - vals[k]), 0, 1)[..., None]
    out = (rgba[k] + np.trunc((rgba[k + 1] - rgba[k]) * t)).astype(np.uint8)
    out[out[..., 3] == 0] = 0
    return out


def transform(src, dst):
    a, b = osr.SpatialReference(), osr.SpatialReference()
    a.ImportFromEPSG(src)
    b.ImportFromEPSG(dst)
    for s in (a, b):
        s.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return osr.CoordinateTransformation(a, b)


def pixel_coords(tr, z, x, y):
    """Coordonnées EPSG:3035 du centre de chaque pixel de la tuile."""
    span = 2 * MERC / 2 ** z
    c = (np.arange(SIZE) + 0.5) / SIZE
    n = SIZE if z < 6 else 33  # grille exacte, ou grossière puis interpolée (écart de quelques mètres)
    g = c if n == SIZE else np.linspace(0, 1, n)
    X, Y = np.meshgrid(-MERC + (x + g) * span, MERC - (y + g) * span)
    P = np.array(tr.TransformPoints(np.column_stack([X.ravel(), Y.ravel()]).tolist()))[:, :2].reshape(n, n, 2)
    if n == SIZE:
        return P[..., 0], P[..., 1]
    f = c * (n - 1)
    i = np.minimum(f.astype(int), n - 2)
    t = f - i
    P = P[i] * (1 - t)[:, None, None] + P[i + 1] * t[:, None, None]
    P = P[:, i] * (1 - t)[None, :, None] + P[:, i + 1] * t[None, :, None]
    return P[..., 0], P[..., 1]


def render(levels, x0, y0, px, stops, tr, z, x, y):
    """Tuile RGBA, ou None si elle est vide."""
    E, N = pixel_coords(tr, z, x, y)
    lat = math.atan(math.sinh(math.pi * (1 - (2 * y + 1) / 2 ** z)))
    ground = 2 * MERC / 2 ** z / SIZE * math.cos(lat)
    k = min(max(0, int(math.log2(ground / px))) if ground > px else 0, len(levels) - 1)
    a, p = levels[k], px * 2 ** k
    c, r = np.floor((E - x0) / p), np.floor((y0 - N) / p)
    ok = (c >= 0) & (r >= 0) & (c < a.shape[1]) & (r < a.shape[0])  # faux aussi pour inf et nan
    if not ok.any():
        return None
    v = np.zeros((SIZE, SIZE), np.float32)
    v[ok] = a[r[ok].astype(int), c[ok].astype(int)]
    img = colourise(v, stops)
    return img if img[..., 3].any() else None


def build(tile_id):
    stops = legend_stops(tile_id)
    a, x0, y0, px = load(SOURCES[tile_id])
    levels = overviews(a)
    bounds = transform(3035, 4326).TransformBounds(x0, y0 - a.shape[0] * px, x0 + a.shape[1] * px, y0, 21)
    tr = transform(3857, 3035)
    work = tempfile.mkdtemp(prefix="smrmap_")
    mb = os.path.join(work, tile_id + ".mbtiles")
    con = sqlite3.connect(mb)
    con.execute("CREATE TABLE tiles (zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_data BLOB)")
    con.execute("CREATE UNIQUE INDEX tile_index ON tiles (zoom_level, tile_column, tile_row)")
    lon0, lat0, lon1, lat1 = bounds
    for z in range(ZOOM_MIN, ZOOM_MAX + 1):
        n = 2 ** z
        col = lambda lon: min(n - 1, max(0, int((lon + 180) / 360 * n)))
        row = lambda lat: min(n - 1, max(0, int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)))
        for x in range(col(lon0), col(lon1) + 1):
            for y in range(row(lat1), row(lat0) + 1):
                img = render(levels, x0, y0, px, stops, tr, z, x, y)
                if img is not None:
                    buf = io.BytesIO()
                    Image.fromarray(img, "RGBA").save(buf, "PNG", compress_level=9)
                    con.execute("INSERT INTO tiles VALUES (?, ?, ?, ?)", (z, x, n - 1 - y, buf.getvalue()))
    con.commit()
    con.close()
    _, _, count = atlas_tiles.normalise_mbtiles(mb, tile_id, bounds, ZOOM_MIN, ZOOM_MAX)
    size = atlas_tiles.mbtiles_to_pmtiles_file(mb, os.path.join(SITE, "tiles", tile_id + ".pmtiles"))
    os.remove(mb)
    os.rmdir(work)
    return tile_id, count, size


if __name__ == "__main__":
    ids = sys.argv[1:] or [t for t in SOURCES if not os.path.exists(os.path.join(SITE, "tiles", t + ".pmtiles"))]
    unknown = [t for t in ids if t not in SOURCES]
    if unknown:
        sys.exit("Inconnu : " + ", ".join(unknown) + "\nPossible : " + ", ".join(SOURCES))
    with ProcessPoolExecutor(max_workers=min(8, os.cpu_count() or 1)) as pool:
        for job in as_completed([pool.submit(build, t) for t in ids]):
            tile_id, count, size = job.result()
            print(f"{tile_id:26s} {count:6d} tuiles {size / 1e6:7.1f} Mo", flush=True)
