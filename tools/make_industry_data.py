"""
Régénère data/industry.geojson à partir du GeoPackage
des installations (Python standard, sans QGIS ni GDAL).

    python tools/make_industry_data.py "chemin/vers/EU_CO2_2023_updated.gpkg"

Les coordonnées sont lues dans les colonnes latitude/longitude, identiques à
la géométrie des points dans la version actuelle du fichier.
Les valeurs vides, non numériques ou infinies deviennent null (« Not available »).
"""
import json
import math
import os
import sqlite3
import sys

TABLE = "EU_CO2_2023_updated"
TEMP = {"<300;": "lt300", "300-500;": "300-500", "500-800;": "500-800", ">800;": "gt800"}
# Corrections to the GeoPackage temperature range, by NACE code, following
# Table 6 of the article (NACE 26 to 33: below 300 °C).
TEMP_FIX = {"29.10": "lt300", "28.91": "lt300"}
SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def num(v):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return x if math.isfinite(x) else None


def main(gpkg):
    con = sqlite3.connect(gpkg)
    con.row_factory = sqlite3.Row
    rows = con.execute(
        f'SELECT installation_id, installation_name, country, country_id, activity_category, '
        f'nace, nace_id, temperature_range, heat_MW, elec_MW, emissions_CO2, latitude, longitude FROM "{TABLE}"'
    ).fetchall()
    con.close()

    feats = []
    for r in rows:
        t = TEMP.get(str(r["temperature_range"]).strip())
        if t is None:
            raise SystemExit(f"Bande de température inconnue : {r['temperature_range']!r} ({r['installation_id']})")
        t = TEMP_FIX.get(str(r["nace_id"]).strip(), t)
        heat, elec, co2 = num(r["heat_MW"]), num(r["elec_MW"]), num(r["emissions_CO2"])
        feats.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(float(r["longitude"]), 5), round(float(r["latitude"]), 5)]},
            "properties": {
                "id": r["installation_id"], "name": str(r["installation_name"]).strip(),
                "country": r["country"], "cc": r["country_id"], "sector": r["activity_category"],
                "nace": r["nace"], "nace_id": r["nace_id"], "temp": t,
                "heat_MW": None if heat is None else round(heat, 2),
                "elec_MW": None if elec is None else round(elec, 2),
                "co2_t": None if co2 is None else int(round(co2)),
            },
        })
    missing = sum(1 for f in feats if f["properties"]["heat_MW"] is None or f["properties"]["elec_MW"] is None)
    fc = {"type": "FeatureCollection", "name": "industry",
          "metadata": {"source": os.path.basename(gpkg), "year": 2023, "features": len(feats),
                       "note": "heat_MW / elec_MW null where the source value was missing or non-finite"},
          "features": feats}
    out_dir = os.path.join(SITE, "data")
    with open(os.path.join(out_dir, "industry.geojson"), "w", encoding="utf-8") as f:
        json.dump(fc, f, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    print(f"{len(feats)} installations écrites ; {missing} sans valeur de chaleur ou d'électricité.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
