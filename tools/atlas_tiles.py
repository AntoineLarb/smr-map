"""
Fonctions sans dépendance à QGIS utilisées par export_tiles_qgis.py :
nettoyage des métadonnées MBTiles et conversion en PMTiles.
Testables en dehors de QGIS (Python 3.8+ standard).
"""
import os
import sqlite3
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
if _HERE not in sys.path:
    sys.path.insert(0, _HERE)  # pour le paquet pmtiles fourni dans tools/pmtiles

from pmtiles.convert import mbtiles_to_pmtiles  # noqa: E402  (BSD-3, Protomaps)


def normalise_mbtiles(path, name, bounds, min_zoom=None, max_zoom=None, tile_format="png"):
    """Écrit des métadonnées complètes et cohérentes dans un MBTiles.

    bounds : (lon_min, lat_min, lon_max, lat_max) en WGS 84.
    Les zooms réellement présents dans la table des tuiles font foi.
    Retourne (zoom_min, zoom_max, nombre_de_tuiles).
    """
    con = sqlite3.connect(path)
    try:
        zmin, zmax, n = con.execute(
            "SELECT MIN(zoom_level), MAX(zoom_level), COUNT(*) FROM tiles"
        ).fetchone()
        if not n:
            raise ValueError(f"{path} ne contient aucune tuile")
        zmin = zmin if min_zoom is None else max(zmin, min_zoom)
        zmax = zmax if max_zoom is None else min(zmax, max_zoom)
        lon0, lat0, lon1, lat1 = bounds
        lat0, lat1 = max(lat0, -85.0511), min(lat1, 85.0511)
        lon0, lon1 = max(lon0, -180.0), min(lon1, 180.0)
        center_zoom = min(zmax, max(zmin, 4))
        meta = {
            "name": name,
            "format": tile_format.lower().replace("jpg", "jpeg"),
            "type": "overlay",
            "minzoom": str(zmin),
            "maxzoom": str(zmax),
            "bounds": f"{lon0:.6f},{lat0:.6f},{lon1:.6f},{lat1:.6f}",
            "center": f"{(lon0 + lon1) / 2:.6f},{(lat0 + lat1) / 2:.6f},{center_zoom}",
        }
        con.execute("CREATE TABLE IF NOT EXISTS metadata (name TEXT, value TEXT)")
        for k, v in meta.items():
            con.execute("DELETE FROM metadata WHERE name = ?", (k,))
            con.execute("INSERT INTO metadata (name, value) VALUES (?, ?)", (k, v))
        con.commit()
        return zmin, zmax, n
    finally:
        con.close()


def mbtiles_to_pmtiles_file(mbtiles_path, pmtiles_path):
    """Convertit un MBTiles en PMTiles (écriture atomique). Retourne la taille en octets."""
    tmp = pmtiles_path + ".part"
    if os.path.exists(tmp):
        os.remove(tmp)
    mbtiles_to_pmtiles(mbtiles_path, tmp, None)
    _fix_zoom_range(mbtiles_path, tmp)
    os.replace(tmp, pmtiles_path)
    return os.path.getsize(pmtiles_path)


def _fix_zoom_range(mbtiles_path, pmtiles_path):
    """Réécrit les zooms min/max de l'en-tête PMTiles (octets 100 et 101).

    pmtiles 3.8.1 déduit le zoom max de la dernière entrée du répertoire ;
    quand des tuiles identiques (vides) sont regroupées en une série qui
    commence au zoom précédent, il sous-estime le zoom max et la carte
    s'arrêterait un niveau trop tôt. Les zooms réels du MBTiles font foi.
    """
    con = sqlite3.connect(mbtiles_path)
    try:
        meta = dict(con.execute("SELECT name, value FROM metadata").fetchall())
    finally:
        con.close()
    zmin, zmax = int(meta["minzoom"]), int(meta["maxzoom"])
    with open(pmtiles_path, "r+b") as f:
        head = f.read(8)
        if head != b"PMTiles\x03":
            raise ValueError(f"{pmtiles_path} n'est pas un PMTiles v3")
        f.seek(100)
        f.write(bytes([zmin, zmax]))
