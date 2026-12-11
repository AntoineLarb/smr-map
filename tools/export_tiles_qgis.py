# -*- coding: utf-8 -*-
"""
Export des couches raster du projet "SMR for EU.qgz" vers l'atlas web.

Pour chaque couche listée dans LAYERS, le script :
  1. crée des aperçus (.ovr) si le GeoTIFF n'en a pas, pour que le rendu
     aux petits zooms reste rapide ;
  2. rend la couche seule, avec son style QGIS, en tuiles XYZ (MBTiles),
     zooms ZOOM_MIN à ZOOM_MAX ;
  3. convertit le MBTiles en un fichier unique tiles/<id>.pmtiles, lu par le site ;
  4. (si EXPORT_COG = True) écrit une copie compressée du GeoTIFF, au format
     COG, dans zenodo/<id>.tif, prête pour le dépôt Zenodo.
La visibilité, l'opacité et le mode de fusion des couches sont restaurés
à la fin, même en cas d'erreur. Le projet n'est pas enregistré.

Utilisation :
  1. Dézipper le dossier du site à côté de "SMR for EU.qgz", sous le nom
     "smr-atlas" (sinon, renseigner SITE_DIR ci-dessous).
  2. Ouvrir le projet dans QGIS (3.28 ou plus récent).
  3. Extensions > Console Python, puis l'icône « Afficher l'éditeur ».
  4. Ouvrir ce fichier dans l'éditeur et cliquer sur « Exécuter le script ».
     QGIS reste figé pendant l'export : c'est normal. Le bilan s'affiche
     dans la console à la fin.

Premier essai conseillé : ONLY = ["feasibility_realistic"].

Après un premier export complet, relancer le script n'exporte que les couches
manquantes (SKIP_EXISTING), par exemple les nouvelles couches de sensibilité.
"""

import os
import sys
import time

from qgis.core import (
    QgsApplication,
    QgsContrastEnhancement,
    QgsPalettedRasterRenderer,
    QgsSingleBandGrayRenderer,
    QgsCoordinateReferenceSystem,
    QgsCoordinateTransform,
    QgsProcessingFeedback,
    QgsProject,
)
from qgis.PyQt.QtGui import QColor, QPainter
import processing

# --------------------------------------------------------------------------
# Paramètres
# --------------------------------------------------------------------------
SITE_DIR = None          # None : dossier "smr-atlas" à côté du projet .qgz
ZOOM_MIN = 3             # vue d'ensemble de l'Europe
ZOOM_MAX = 10            # ~100 m par pixel vers 50° N, la résolution des rasters
ONLY = []                # ex. ["feasibility_realistic"] ; vide = toutes les couches
BUILD_OVERVIEWS = True   # aperçus .ovr à côté des GeoTIFF (rendu bien plus rapide)
EXPORT_COG = False       # True : copies COG pour Zenodo dans SITE_DIR/zenodo
KEEP_MBTILES = False     # True : garde les .mbtiles intermédiaires
SKIP_EXISTING = True     # ne refait pas une couche dont le .pmtiles existe déjà

# id du site -> (id de la couche QGIS, nom de la couche QGIS en secours)
LAYERS = {
    "feasibility_open":         ("feasibility_open_33fd813e_43c3_40dd_94b9_72e4526fe5d0", "feasibility_open"),
    "feasibility_open_nowater": ("feasibility_open_nowater_2d3b83af_6e15_459a_9c29_83881cd1496c", "feasibility_open_nowater"),
    "feasibility_realistic":    ("feasibility_realistic_f620cdc8_dd95_4582_9028_1ab776809ea1", "feasibility_realistic"),
    "feasibility_restrictive":  ("feasibility_restrictive_02950d53_49ab_4a73_a325_7336a0922a42", "feasibility_restrictive"),
    "heat_lt300_10km":          ("smr_conv_heat_low_10km_bb192a17_c27c_4d42_858c_ebcf26d103e5", "Process heat demand [MW]; Maximum 300°C; Service radius 10km"),
    "heat_300_500_10km":        ("smr_conv_heat_300_500_10km_787bff64_251c_40fe_a492_90e6891ba9eb", "Process heat demand [MW]; Between 300-500°C; Service radius 10km"),
    "heat_500_800_10km":        ("smr_conv_heat_500_800_10km_cc98d7f7_cfa2_47bb_87ac_d7bf6863b195", "Process heat demand [MW]; Between 500-800°C; Service radius 10km"),
    # Total power (thermal_cogen_*) and the 2 and 5 km radii of the heat layers are
    # made by tools/make_demand_tiles.py: the QGIS cogeneration layers hold a single heat band.
    "water_cooling_100m":       ("water_cooling_100m_d872e3b5_932a_4a65_9d8a_aeebfb58dfb5", "water_cooling_100m"),
    "exclusion_natura2000":     ("exclusion_natura2000_1f54f7e6_7412_4332_9569_2312fa29c5dc", "exclusion_natura2000"),
    "exclusion_seveso_500m":    ("exclusion_seveso_500m_506756df_d069_4def_8c4a_e3bb518acdda", "exclusion_seveso_500m"),
    "exclusion_airport_5km":    ("exclusion_airport_5km_779dadde_b8b4_4af4_a7f0_69aea6bac2fd", "exclusion_airport_5km"),
    "exclusion_seismic_8km":    ("exclusion_seismic_8km_a73aa33a_f95d_4f9f_bac8_80754835940e", "exclusion_seismic_8km"),
    "exclusion_flood_3m":       ("exclusion_flood_3m_0ec6a681_878e_4496_a4f3_3762203984cb", "exclusion_flood_3m"),
    "exclusion_landslide":      ("exclusion_landslide_bba7825e_3701_464f_8e5a_c61246b90957", "exclusion_landslide"),
    "exclusion_slope_245":      ("exclusion_slope_245_9d7fadc7_a433_46db_849d_425e7fa19f95", "exclusion_slope_245"),
    "exclusion_footprint_1km":  ("exclusion_footprint_1km_23510aef_d1e7_4df9_9a28_2071c374a4cf", "exclusion_footprint_1km"),
    # Sensitivity variants (added 23/10)
    "exclusion_seveso_100m":     ("exclusion_seveso_100m_9a460f91_9ffd_4474_9edb_0172b522a82e", "exclusion_seveso_100m"),
    "exclusion_seveso_1km":      ("exclusion_seveso_1km_ce3c671e_86f4_4e88_bbae_022a7e1a8136", "exclusion_seveso_1km"),
    "exclusion_seveso_5km":      ("exclusion_seveso_5km_41399d47_165f_43be_a51e_2014e1ac3ce5", "exclusion_seveso_5km"),
    "exclusion_footprint_100m":  ("exclusion_footprint_100m_b423f979_96a2_41db_96ab_b5402c809bc4", "exclusion_footprint_100m"),
    "exclusion_footprint_500m":  ("exclusion_footprint_500m_79b87851_9786_49e4_a9a4_a984c55b5e5f", "exclusion_footprint_500m"),
    "exclusion_footprint_2km":   ("exclusion_footprint_2km_1dfa571b_a8d1_4218_b540_a519911503e1", "exclusion_footprint_2km"),
    "exclusion_footprint_5km":   ("exclusion_footprint_5km_5ed69f90_0cb6_4f66_b7f0_f6d451f52b8b", "exclusion_footprint_5km"),
    "exclusion_slope_247":       ("exclusion_slope_247_da5ff8c4_5153_420e_a3c4_6b2b52a19a51", "exclusion_slope_247"),
    "exclusion_slope_239":       ("exclusion_slope_239_c66c63ef_a2c4_461f_87fd_69b853f95e7e", "exclusion_slope_239"),
    "exclusion_flood_1m":        ("exclusion_flood_1m_d3e30441_a170_4637_97d4_942d89ffb822", "exclusion_flood_1m"),
    "exclusion_flood_5m":        ("exclusion_flood_5m_73f4bdfd_39ed_447e_a935_663e8c86deac", "exclusion_flood_5m"),
    "exclusion_airport_3km":     ("exclusion_airport_3km_b65ec987_3029_4f03_994f_15ebc9f3a020", "exclusion_airport_3km"),
    "exclusion_airport_10km":    ("exclusion_airport_10km_87e0c9c1_9786_4c63_a1ef_eb8e4f783147", "exclusion_airport_10km"),
    # Distance to the nearest water source, used by Water cooling. New version
    # of 26/10 ("Carte de proximité": 65535 beyond 10 km instead of 0). If the
    # layer is not found by its id, the script tries these names in turn.
    "water_distance":            ("OUTPUT_ead441d8_94c0_438b_ac19_21759d8ba61d", ("Carte de proximité", "Distance_water_v2", "Distance_water")),
}

# Couches binaires des contraintes : pendant l'export, la couche est affichée avec
# une seule classe (valeur, couleur), quel que soit son style dans QGIS. Les
# nouvelles couches de sensibilité sont en niveaux de gris dans le projet ; ce
# réglage leur donne la couleur de leur contrainte. Couleurs = celles de config.js.
STYLE = {
    "water_cooling_100m":        (1, "#1041dc"),
    "exclusion_seveso_100m":     (0, "#dc54cd"),
    "exclusion_seveso_500m":     (0, "#dc54cd"),
    "exclusion_seveso_1km":      (0, "#dc54cd"),
    "exclusion_seveso_5km":      (0, "#dc54cd"),
    "exclusion_seismic_8km":     (0, "#e5e532"),
    "exclusion_footprint_100m":  (1, "#868686"),
    "exclusion_footprint_500m":  (1, "#868686"),
    "exclusion_footprint_1km":   (1, "#868686"),
    "exclusion_footprint_2km":   (1, "#868686"),
    "exclusion_footprint_5km":   (1, "#868686"),
    "exclusion_landslide":       (0, "#7f3737"),
    "exclusion_slope_247":       (0, "#245f34"),
    "exclusion_slope_245":       (0, "#245f34"),
    "exclusion_slope_239":       (0, "#245f34"),
    "exclusion_flood_1m":        (0, "#0b4872"),
    "exclusion_flood_3m":        (0, "#0b4872"),
    "exclusion_flood_5m":        (0, "#0b4872"),
    "exclusion_airport_3km":     (0, "#00abbb"),
    "exclusion_airport_5km":     (0, "#00abbb"),
    "exclusion_airport_10km":    (0, "#00abbb"),
    "exclusion_natura2000":      (0, "#c68815"),
}

# Couches sans style dans QGIS qui reprennent, le temps de l'export, le style
# d'une autre couche (même rampe de couleurs, donc mêmes MWth pour une même
# couleur, comme la légende et la lecture des valeurs dans config.js).
STYLE_FROM = {}

# Couches exportées en niveaux de gris calibrés (min, max) : la page relit la
# valeur à partir du gris (0 = min, 255 = max). Les pixels « sans donnée » du
# fichier (au-delà de la distance maximale) sont rendus transparents.
GRAY = {
    "water_distance": (0, 10000),
}

GITHUB_FILE_LIMIT_MB = 100


# --------------------------------------------------------------------------
def _site_dir():
    if SITE_DIR:
        return SITE_DIR
    try:  # script lancé depuis SITE_DIR/tools
        here = os.path.dirname(os.path.abspath(__file__))
        if os.path.isfile(os.path.join(here, "atlas_tiles.py")):
            return os.path.dirname(here)
    except NameError:
        pass
    return os.path.join(QgsProject.instance().homePath(), "smr-atlas")


def _blend_normal():
    mode = getattr(QPainter, "CompositionMode_SourceOver", None)
    if mode is None:  # Qt6 / QGIS 4
        mode = QPainter.CompositionMode.CompositionMode_SourceOver
    return mode


def _find_layer(project, layer_id, name):
    lyr = project.mapLayer(layer_id)
    names = (name,) if isinstance(name, str) else name  # one name, or several to try in turn
    for n in names:
        if lyr is not None:
            break
        matches = project.mapLayersByName(n)
        lyr = matches[0] if len(matches) == 1 else None
    return lyr


def _wgs84_bounds(project, layer):
    tr = QgsCoordinateTransform(layer.crs(), QgsCoordinateReferenceSystem("EPSG:4326"), project)
    r = tr.transformBoundingBox(layer.extent())
    return (r.xMinimum(), r.yMinimum(), r.xMaximum(), r.yMaximum())


def _is_categorical(layer):
    return layer.renderer().type() == "paletted" or _find_slug(layer) in STYLE


def _find_slug(layer):
    return next((k for k, (lid, name) in LAYERS.items() if lid == layer.id()), None)


def _ensure_overviews(layer):
    from osgeo import gdal
    path = layer.source().split("|")[0]
    ds = gdal.Open(path, gdal.GA_ReadOnly)
    if ds is None:
        raise RuntimeError(f"GDAL ne peut pas ouvrir {path}")
    if ds.GetRasterBand(1).GetOverviewCount() > 0:
        return False
    gdal.SetConfigOption("COMPRESS_OVERVIEW", "DEFLATE")
    gdal.SetConfigOption("GDAL_NUM_THREADS", "ALL_CPUS")
    resampling = "NEAREST" if _is_categorical(layer) else "AVERAGE"
    levels, size = [], max(ds.RasterXSize, ds.RasterYSize)
    f = 2
    while size / f >= 256:
        levels.append(f)
        f *= 2
    if levels:
        ds.BuildOverviews(resampling, levels)
    ds = None
    layer.reload()
    return bool(levels)


def _export_cog(layer, dest):
    from osgeo import gdal
    path = layer.source().split("|")[0]
    resampling = "NEAREST" if _is_categorical(layer) else "AVERAGE"
    opts = gdal.TranslateOptions(format="COG", creationOptions=[
        "COMPRESS=DEFLATE", "PREDICTOR=YES", "BIGTIFF=IF_SAFER",
        "NUM_THREADS=ALL_CPUS", f"RESAMPLING={resampling}"])
    tmp = dest + ".part.tif"
    if gdal.Translate(tmp, path, options=opts) is None:
        raise RuntimeError(f"échec de la conversion COG de {path}")
    os.replace(tmp, dest)
    return os.path.getsize(dest)


def _export_tiles(project, root, nodes, layer, slug, alg_id, work_dir, pm_path, atlas_tiles):
    """Rend une couche seule en MBTiles puis la convertit en PMTiles. Retourne la taille."""
    if BUILD_OVERVIEWS and _ensure_overviews(layer):
        print(f"[{slug}]   aperçus .ovr créés")
    saved_renderer = layer.renderer().clone()
    old_blend = layer.blendMode()
    saved_nodata = None
    mb_path = os.path.join(work_dir, slug + ".mbtiles")
    try:
        # La couche seule, opaque, en mode normal : le site gère l'opacité.
        for n in nodes:
            n.setItemVisibilityChecked(n.layerId() == layer.id())
        root.findLayer(layer.id()).setItemVisibilityCheckedParentRecursive(True)
        if slug in STYLE:
            value, colour = STYLE[slug]
            cls = [QgsPalettedRasterRenderer.Class(value, QColor(colour), "")]
            layer.setRenderer(QgsPalettedRasterRenderer(layer.dataProvider(), 1, cls))
        elif slug in GRAY:
            lo, hi = GRAY[slug]
            prov = layer.dataProvider()
            saved_nodata = prov.useSourceNoDataValue(1)
            prov.setUseSourceNoDataValue(1, True)
            gray = QgsSingleBandGrayRenderer(prov, 1)
            ce = QgsContrastEnhancement(prov.dataType(1))
            algo = getattr(QgsContrastEnhancement, "StretchToMinimumMaximum", None)
            if algo is None:  # énumération à portée (QGIS 4)
                algo = QgsContrastEnhancement.ContrastEnhancementAlgorithm.StretchToMinimumMaximum
            ce.setContrastEnhancementAlgorithm(algo)
            ce.setMinimumValue(lo)
            ce.setMaximumValue(hi)
            gray.setContrastEnhancement(ce)
            layer.setRenderer(gray)
        elif slug in STYLE_FROM:
            model = _find_layer(project, *LAYERS[STYLE_FROM[slug]])
            if model is None:
                raise RuntimeError(f"couche modèle {STYLE_FROM[slug]} introuvable pour copier son style")
            layer.setRenderer(model.renderer().clone())
        layer.renderer().setOpacity(1.0)
        layer.setBlendMode(_blend_normal())
        if os.path.exists(mb_path):
            os.remove(mb_path)
        e = layer.extent()
        extent = f"{e.xMinimum()},{e.xMaximum()},{e.yMinimum()},{e.yMaximum()} [{layer.crs().authid()}]"
        processing.run(alg_id, {
            "EXTENT": extent,
            "ZOOM_MIN": ZOOM_MIN,
            "ZOOM_MAX": ZOOM_MAX,
            "DPI": 96,
            "BACKGROUND_COLOR": QColor(0, 0, 0, 0),
            "TILE_FORMAT": 0,  # PNG, garde la transparence
            "QUALITY": 75,
            "METATILESIZE": 4,
            "OUTPUT_FILE": mb_path,
        }, feedback=QgsProcessingFeedback())
    finally:
        layer.setRenderer(saved_renderer)  # style QGIS d'origine
        layer.setBlendMode(old_blend)
        if saved_nodata is not None:
            layer.dataProvider().setUseSourceNoDataValue(1, saved_nodata)

    zmin, zmax, n_tiles = atlas_tiles.normalise_mbtiles(
        mb_path, slug, _wgs84_bounds(project, layer), ZOOM_MIN, ZOOM_MAX)
    size = atlas_tiles.mbtiles_to_pmtiles_file(mb_path, pm_path)
    if not KEEP_MBTILES:
        os.remove(mb_path)
    print(f"[{slug}]   {n_tiles} tuiles z{zmin}-{zmax}, {size / 1e6:.1f} Mo")
    return size


def run():
    project = QgsProject.instance()
    site = _site_dir()
    tools = os.path.join(site, "tools")
    if not os.path.isfile(os.path.join(tools, "atlas_tiles.py")):
        raise RuntimeError(
            f"Dossier du site introuvable : {site}\n"
            "Dézippe le site à côté du projet sous le nom 'smr-atlas', ou renseigne SITE_DIR.")
    if tools not in sys.path:
        sys.path.insert(0, tools)
    import importlib
    import atlas_tiles
    importlib.reload(atlas_tiles)

    tiles_dir = os.path.join(site, "tiles")
    work_dir = os.path.join(tiles_dir, "_mbtiles")
    os.makedirs(work_dir, exist_ok=True)
    if EXPORT_COG:
        os.makedirs(os.path.join(site, "zenodo"), exist_ok=True)

    registry = QgsApplication.processingRegistry()
    alg_id = next((a for a in ("native:tilesxyzmbtiles", "qgis:tilesxyzmbtiles") if registry.algorithmById(a)), None)
    if alg_id is None:
        raise RuntimeError("Algorithme 'Générer des tuiles XYZ (MBTiles)' introuvable dans Processing.")

    root = project.layerTreeRoot()
    nodes = root.findLayers()
    saved_vis = {n.layerId(): n.itemVisibilityChecked() for n in nodes}
    saved_groups = {g: g.itemVisibilityChecked() for g in root.findGroups()}
    todo = [k for k in LAYERS if not ONLY or k in ONLY]
    unknown = [k for k in ONLY if k not in LAYERS]
    if unknown:
        print("Ids inconnus dans ONLY, ignorés :", ", ".join(unknown))

    report = []
    t_all = time.time()
    try:
        for slug in todo:
            layer_id, name = LAYERS[slug]
            layer = _find_layer(project, layer_id, name)
            if layer is None:
                report.append((slug, "couche introuvable dans le projet", None))
                continue
            t0 = time.time()
            print(f"[{slug}] {layer.name()}")
            src = layer.source().replace("\\", "/").lower()
            if "/temp/" in src or "/processing_" in src:
                print(f"    Attention : {layer.name()} est un fichier temporaire de QGIS, effacé à la fermeture."
                      " Les tuiles seront bonnes, mais enregistre ensuite la couche en .tif permanent"
                      " (clic droit > Exporter > Enregistrer sous..., mode Données brutes).")
            try:
                pm_path = os.path.join(tiles_dir, slug + ".pmtiles")
                if SKIP_EXISTING and os.path.exists(pm_path):
                    size, status = os.path.getsize(pm_path), "déjà exporté"
                else:
                    size = _export_tiles(project, root, nodes, layer, slug, alg_id, work_dir, pm_path, atlas_tiles)
                    status = f"ok ({(time.time() - t0) / 60:.1f} min)"
                if EXPORT_COG:
                    cog = os.path.join(site, "zenodo", slug + ".tif")
                    if not (SKIP_EXISTING and os.path.exists(cog)):
                        print(f"[{slug}]   copie COG : {_export_cog(layer, cog) / 1e6:.0f} Mo")
                report.append((slug, status, size))
            except Exception as err:  # une couche en échec n'arrête pas les autres
                print(f"[{slug}]   ERREUR : {err}")
                report.append((slug, f"ERREUR : {err}", None))
    finally:
        for n in nodes:
            if n.layerId() in saved_vis:
                n.setItemVisibilityChecked(saved_vis[n.layerId()])
        for g, v in saved_groups.items():
            g.setItemVisibilityChecked(v)

    print("\n==== Bilan ====")
    for slug, status, size in report:
        s = f"{size / 1e6:7.1f} Mo" if size else "        -"
        warn = "  > trop gros pour GitHub Pages, héberger sur R2 ou serveur ULiège" if size and size / 1e6 > GITHUB_FILE_LIMIT_MB else ""
        print(f"{slug:28s} {s}  {status}{warn}")
    print(f"Durée totale : {(time.time() - t_all) / 60:.1f} min")
    print(f"Fichiers : {tiles_dir}")
    try:
        os.rmdir(work_dir)
    except OSError:
        pass


run()
