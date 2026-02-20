"""
Catastro GYE - Data Processor
Splits the large PrediosUrbanos.geojson (487MB) into per-sector GeoJSON files
for progressive/lazy loading in the web application.
"""
import json
import os
import sys
import time

INPUT_FILE = "PrediosUrbanos.geojson"
OUTPUT_DIR = "data"

def round_coords(coords, precision=6):
    """Reduce coordinate precision to save space (6 decimals ≈ 0.11m)"""
    if isinstance(coords[0], (int, float)):
        return [round(c, precision) for c in coords]
    return [round_coords(c, precision) for c in coords]

def get_sector(codigo_cat):
    """Extract sector number from Codigo_Cat (e.g., '91-3449-3-0-0-0' -> '91')"""
    if not codigo_cat or not isinstance(codigo_cat, str):
        return "sin_sector"
    parts = codigo_cat.strip().split("-")
    if parts and parts[0]:
        return parts[0]
    return "sin_sector"

def process():
    print(f"=== Catastro GYE Data Processor ===")
    print(f"Input: {INPUT_FILE}")
    print(f"Output: {OUTPUT_DIR}/")

    os.makedirs(OUTPUT_DIR, exist_ok=True)

    start_time = time.time()

    print(f"\nLoading GeoJSON (this may take a while for 487MB)...")
    with open(INPUT_FILE, "r", encoding="utf-8") as f:
        data = json.load(f)

    features = data.get("features", [])
    total = len(features)
    print(f"Loaded {total:,} features")

    sectors = {}
    sector_bounds = {}
    sector_usos = {}

    print(f"Processing features...")
    for i, feature in enumerate(features):
        props = feature.get("properties", {})
        codigo = props.get("Codigo_Cat", "")
        sector = get_sector(codigo)

        if sector not in sectors:
            sectors[sector] = []
            sector_bounds[sector] = [180, 90, -180, -90]
            sector_usos[sector] = {}

        geom = feature.get("geometry")
        if geom and geom.get("coordinates"):
            geom["coordinates"] = round_coords(geom["coordinates"])

        def safe_str(val, strip_dot=False):
            if val is None: return ""
            s = str(val).strip()
            if strip_dot: s = s.rstrip(".")
            return s

        clean_props = {
            "OBJECTID": props.get("OBJECTID"),
            "Codigo_Cat": safe_str(props.get("Codigo_Cat")),
            "Uso": safe_str(props.get("Uso_de_Edi"), strip_dot=True),
            "Calle": safe_str(props.get("Calle")),
            "Area": props.get("Area_Escri") or 0,
            "Area_C": round(props.get("Shape__Area") or 0, 2),
            "LN": safe_str(props.get("Lindero_No")),
            "LS": safe_str(props.get("Lindero_Su")),
            "LE": safe_str(props.get("Lindero_Es")),
            "LO": safe_str(props.get("Lindero_Oe")),
            "LongN": props.get("Longitud_N") or 0,
            "LongS": props.get("Longitud_S") or 0,
            "LongE": props.get("Longitud_E") or 0,
            "LongO": props.get("Longitud_O") or 0,
        }

        sectors[sector].append({
            "type": "Feature",
            "properties": clean_props,
            "geometry": geom
        })

        uso = clean_props["Uso"]
        if uso:
            sector_usos[sector][uso] = sector_usos[sector].get(uso, 0) + 1

        if geom and geom.get("coordinates"):
            try:
                flat = flatten_coords(geom["coordinates"])
                for lon, lat in flat:
                    b = sector_bounds[sector]
                    b[0] = min(b[0], lon)
                    b[1] = min(b[1], lat)
                    b[2] = max(b[2], lon)
                    b[3] = max(b[3], lat)
            except:
                pass

        if (i + 1) % 50000 == 0:
            elapsed = time.time() - start_time
            print(f"  {i+1:,}/{total:,} ({(i+1)/total*100:.1f}%) - {elapsed:.0f}s")

    print(f"\nFound {len(sectors)} sectors")
    print(f"Writing sector files...")

    index = {
        "totalFeatures": total,
        "totalSectors": len(sectors),
        "sectors": {}
    }

    for sector_id, feats in sorted(sectors.items(), key=lambda x: x[0]):
        filename = f"sector_{sector_id}.geojson"
        filepath = os.path.join(OUTPUT_DIR, filename)

        geojson = {
            "type": "FeatureCollection",
            "features": feats
        }

        with open(filepath, "w", encoding="utf-8") as f:
            json.dump(geojson, f, ensure_ascii=False)

        file_size = os.path.getsize(filepath)
        bounds = sector_bounds.get(sector_id, [0,0,0,0])

        top_usos = sorted(
            sector_usos.get(sector_id, {}).items(),
            key=lambda x: x[1], reverse=True
        )[:5]

        index["sectors"][sector_id] = {
            "file": filename,
            "count": len(feats),
            "size": file_size,
            "bounds": bounds,
            "topUsos": [{"uso": u, "count": c} for u, c in top_usos]
        }

        size_mb = file_size / 1024 / 1024
        print(f"  Sector {sector_id}: {len(feats):,} features ({size_mb:.1f} MB)")

    index_path = os.path.join(OUTPUT_DIR, "sectors_index.json")
    with open(index_path, "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=2)

    elapsed = time.time() - start_time
    total_size = sum(s["size"] for s in index["sectors"].values())
    print(f"\n=== Done in {elapsed:.1f}s ===")
    print(f"Total output: {total_size / 1024 / 1024:.1f} MB across {len(sectors)} files")
    print(f"Index: {index_path}")

def flatten_coords(coords):
    """Flatten nested coordinate arrays to list of [lon, lat] pairs"""
    result = []
    if len(coords) == 0:
        return result
    if isinstance(coords[0], (int, float)):
        return [coords[:2]]
    for item in coords:
        result.extend(flatten_coords(item))
    return result

if __name__ == "__main__":
    process()
