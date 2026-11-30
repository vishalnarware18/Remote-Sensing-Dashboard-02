#!/usr/bin/env python3
# NOTE: paths below point to the build environment (TIF, META, ROOT, /mnt/user-data/outputs). Edit them before running; needs hyperion_indices.py from the analysis delivery.
"""Builds every data file and image asset of the dashboard from the supplied report assets and the supplied raster.

Provenance classes used everywhere in the dashboard:
  report_text / report_table / report_figure : values read from the uploaded PDF report
  calculated : computed here from the supplied Hyperion GeoTIFF (and metadata CSV)
  metadata_csv : read from the supplied scene metadata CSV
  unavailable : not present in the report or the supplied data
"""
import csv, json, math, shutil, sys
from pathlib import Path

import numpy as np
import pandas as pd
import rasterio
from PIL import Image

sys.path.insert(0, "/mnt/user-data/outputs")
import hyperion_indices as hi  # noqa: E402  (helper functions from the delivered analysis script)

Image.MAX_IMAGE_PIXELS = None
ROOT = Path("/home/claude/work/dash")
DASH = ROOT / "dashboard"
SRC = ROOT / "src"
TIF = "/mnt/user-data/uploads/Champaign_Hyperion_mosaic_2016.tif"
META = "/home/claude/work/input/Champaign_Hyperion_metadata_2016.csv"
OUTV = Path("/mnt/user-data/outputs/vector/study_area_boundary.geojson")
for d in ("data", "assets/images", "assets/maps/overlays", "assets/maps/layouts"):
    (DASH / d).mkdir(parents=True, exist_ok=True)

# ------------------------------------------------------------------ raster -> indices
with rasterio.open(TIF) as src:
    names = list(src.descriptions)
    cube = src.read().astype("float64")
    T, B = src.transform, src.bounds
    H, W = src.height, src.width
    row_area = hi.pixel_area_by_row_m2(src)
idx = {n: i for i, n in enumerate(names)}
scale = lambda n: 40.0 if int(n[1:]) <= 57 else 80.0
R = lambda n: cube[idx[n]] / scale(n)
NDRE = (R("B045") - R("B035")) / (R("B045") + R("B035"))
MSI = R("B145") / R("B046")
assert np.isfinite(NDRE).all() and np.isfinite(MSI).all()
px_area = np.repeat(row_area[:, None], W, axis=1)

# ------------------------------------------------------------------ report legends (read from the report maps)
LEG = {
    "NDRE": {"lower": [0.011, 0.115, 0.166, 0.216, 0.277], "upper": [0.114, 0.165, 0.215, 0.276, 0.441],
             "colors": ["#137218", "#7bb815", "#f1fe2a", "#ffab17", "#fe3c19"]},
    "MSI": {"lower": [0.103, 0.125, 0.137, 0.153, 0.179], "upper": [0.124, 0.136, 0.152, 0.178, 0.239],
            "colors": ["#137218", "#7bb815", "#f1fe2a", "#ffab17", "#fe3c19"]},
    "NDWI": {"lower": [0.592, 0.755, 0.792, 0.82, 0.846], "upper": [0.754, 0.791, 0.819, 0.845, 0.998],
             "colors": ["#c6f0f3", "#8bc0ec", "#4493e5", "#4053c3", "#3815a2"]},
}

def classify(a, upper, shift=0.0):
    return np.sum([a > (u + shift) for u in upper[:4]], axis=0).astype(int)

arrays = {"NDRE": NDRE, "MSI": MSI}
classes, class_stats = {}, {}
for k, a in arrays.items():
    up = LEG[k]["upper"]
    c = classify(a, up); classes[k] = c
    lo, hi_ = classify(a, up, -0.0005), classify(a, up, +0.0005)
    rows = []
    for j in range(5):
        m = c == j
        n = int(m.sum())
        dev = max(abs(int((lo == j).sum()) - n), abs(int((hi_ == j).sum()) - n))
        rows.append({"class": j + 1, "label": f"{LEG[k]['lower'][j]:.3f} - {LEG[k]['upper'][j]:.3f}", "color": LEG[k]["colors"][j],
                     "pixels": n, "share_pct": round(100 * n / a.size, 2), "area_km2": round(float(px_area[m].sum() / 1e6), 3),
                     "pixels_uncertainty": dev, "mean": round(float(a[m].mean()), 4) if n else None})
    class_stats[k] = rows
    print(k, [r["pixels"] for r in rows], "max uncertainty", max(r["pixels_uncertainty"] for r in rows))

# ------------------------------------------------------------------ statistics (calculated) and cross-check with report Table 6
def stat_block(a):
    p2, p50, p98 = np.percentile(a, [2, 50, 98])
    return {"valid_pixel_count": int(a.size), "masked_pixel_count": 0, "min": float(a.min()), "max": float(a.max()), "mean": float(a.mean()),
            "median": float(np.median(a)), "std_dev_population": float(a.std()), "p02": float(p2), "p50": float(p50), "p98": float(p98),
            "valid_area_km2": float(px_area.sum() / 1e6), "valid_area_ha": float(px_area.sum() / 1e4), "mean_pixel_area_m2": float(px_area.mean())}
calc = {"NDRE": stat_block(NDRE), "MSI": stat_block(MSI)}
REPORT_T6 = {  # transcribed from the report's Table 6 (image) on page 8
    "NDRE": {"valid_pixel_count": 23490, "masked_pixel_count": 0, "min": 0.0115, "max": 0.4411, "mean": 0.1680, "median": 0.1659, "std_dev_population": 0.0621, "p02": 0.0664, "p50": 0.1659, "p98": 0.3089, "valid_area_km2": 16.16, "valid_area_ha": 1615.8, "mean_pixel_area_m2": 687.9},
    "MSI": {"valid_pixel_count": 23490, "masked_pixel_count": 0, "min": 0.1025, "max": 0.2393, "mean": 0.1319, "median": 0.1283, "std_dev_population": 0.0158, "p02": 0.1126, "p50": 0.1283, "p98": 0.1812, "valid_area_km2": 16.16, "valid_area_ha": 1615.8, "mean_pixel_area_m2": 687.9},
}
mismatch = []
for k in REPORT_T6:
    for s, v in REPORT_T6[k].items():
        c = calc[k][s]
        tol = 0.00006 if abs(v) < 10 else (0.06 if s == "valid_area_ha" else 0.06)
        if abs(c - v) > tol: mismatch.append((k, s, v, c))
print("Table 6 vs recomputed raster statistics mismatches:", mismatch)
assert not mismatch

# ------------------------------------------------------------------ histograms, 2-D histogram, correlations
hist = {}
for k, a in arrays.items():
    cnt, edges = np.histogram(a.ravel(), bins=60)
    hist[k] = {"edges": [round(float(e), 5) for e in edges], "counts": [int(c) for c in cnt]}
r_ndre_msi = float(np.corrcoef(NDRE.ravel(), MSI.ravel())[0, 1])
h2, xe, ye = np.histogram2d(NDRE.ravel(), MSI.ravel(), bins=[40, 40])
vis = (R("B011") + R("B021") + R("B031")) / 3
corr = {"ndre_vs_msi": round(r_ndre_msi, 3), "ndre_vs_visible": round(float(np.corrcoef(NDRE.ravel(), vis.ravel())[0, 1]), 3),
        "msi_vs_visible": round(float(np.corrcoef(MSI.ravel(), vis.ravel())[0, 1]), 3)}
print("correlations", corr)
assert corr["ndre_vs_visible"] == -0.668 and corr["msi_vs_visible"] == -0.304  # reproduces the report's Table 5 values

# ------------------------------------------------------------------ spectra (calculated)
vn_wl = lambda n: 426.82 + (n - 8) * 10.1753
sw_wl = lambda n: 912.45 + (n - 77) * 10.0891
bands = []
for n in names:
    i = idx[n]; v = cube[i] / scale(n); num = int(n[1:])
    exact = n in hi.BAND_INFO
    wl = hi.BAND_INFO[n][0] if exact else (vn_wl(num) if num <= 57 else sw_wl(num))
    bands.append({"band": n, "num": num, "region": "VNIR" if num <= 57 else "SWIR", "wavelength_nm": round(float(wl), 2), "wavelength_exact": exact,
                  "scale_divisor": int(scale(n)), "median": round(float(np.median(v)), 3), "p10": round(float(np.percentile(v, 10)), 3), "p90": round(float(np.percentile(v, 90)), 3)})
class_spec = {}
for k in ("NDRE", "MSI"):
    class_spec[k] = []
    for j in range(5):
        m = classes[k] == j
        med = [round(float(np.median(cube[idx[n]][m] / scale(n))), 3) if m.any() else None for n in names]
        class_spec[k].append({"class": j + 1, "label": class_stats[k][j]["label"], "color": LEG[k]["colors"][j], "pixels": int(m.sum()), "median_radiance": med})

# ------------------------------------------------------------------ pixel grid for the click inspector
grid = {"bounds": {"west": B.left, "south": B.bottom, "east": B.right, "north": B.top}, "res_deg": abs(T.a), "ncols": W, "nrows": H,
        "note": "row 0 = northern edge; values rounded to 4 decimals; calculated from the supplied GeoTIFF",
        "NDRE": np.round(NDRE, 4).tolist(), "MSI": np.round(MSI, 4).tolist(),
        "legend": {k: {"upper": LEG[k]["upper"][:4], "labels": [f"{LEG[k]['lower'][j]:.3f} - {LEG[k]['upper'][j]:.3f}" for j in range(5)], "colors": LEG[k]["colors"]} for k in ("NDRE", "MSI")}}
json.dump(grid, open(DASH / "data/raster_grid.json", "w"), separators=(",", ":"))
json.dump({"bands": bands, "class_spectra": class_spec,
           "note": "Median / P10 / P90 radiance (W m-2 sr-1 um-1) per band over all 23,490 pixels, calculated from the supplied GeoTIFF. Wavelengths are exact catalogue values only where wavelength_exact is true; otherwise a linear fit to catalogue values (within 0.04 nm at the checked bands)."},
          open(DASH / "data/spectral_data.json", "w"), separators=(",", ":"))

# ------------------------------------------------------------------ overlays (PNG, transparent background, nearest-neighbour)
def hex2rgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def save_png(rgb, name, k=6):
    im = Image.fromarray(rgb.astype("uint8"), "RGB").convert("RGBA")
    im = im.resize((W * k, H * k), Image.NEAREST); im.save(DASH / "assets/maps/overlays" / name, optimize=True)
for key in ("NDRE", "MSI"):
    pal = np.array([hex2rgb(c) for c in LEG[key]["colors"]])
    save_png(pal[classes[key]], f"{key.lower()}_classified.png")
import matplotlib
for key, cmap in (("NDRE", "YlGn"), ("MSI", "YlOrBr")):
    a = arrays[key]; lo, hi2 = calc[key]["p02"], calc[key]["p98"]
    rgba = matplotlib.colormaps[cmap](np.clip((a - lo) / (hi2 - lo), 0, 1)); save_png(rgba[..., :3] * 255, f"{key.lower()}_continuous.png")
stack = np.dstack([R("B031"), R("B021"), R("B011")]); lo, hi2 = np.percentile(stack, [1, 99])
save_png(np.clip((stack - lo) / (hi2 - lo), 0, 1) ** (1 / 1.6) * 255, "true_colour.png")

# ------------------------------------------------------------------ GeoJSON
study = json.load(open(OUTV))["features"][0]["geometry"]
co = json.load(open("/home/claude/work/geo/geojson-counties-fips.json"))
champ = next(f for f in co["features"] if f["properties"]["STATE"] == "17" and f["properties"]["COUNTY"] == "019")
st = json.load(open("/home/claude/work/geo/us-states.json"))
illinois = next(f for f in st["features"] if f["properties"]["name"] == "Illinois")
cx, cy = (B.left + B.right) / 2, (B.bottom + B.top) / 2
fc = {"type": "FeatureCollection", "features": [
    {"type": "Feature", "geometry": study, "properties": {"layer": "study_area", "name": "Study area (raster footprint)", "area_km2": 16.16,
        "dimensions": "4.00 x 4.04 km", "pixels": "174 x 135", "valid_pixels": 23490, "crs": "EPSG:4326 - WGS 84",
        "provenance": "area, dimensions, pixel counts: report text; polygon: raster footprint (calculated)"}},
    {"type": "Feature", "geometry": {"type": "Point", "coordinates": [round(cx, 6), round(cy, 6)]}, "properties": {"layer": "centre", "name": "Study-area centre",
        "reported_centre": "approx. 40.075 N, 88.271 W", "provenance": "report text (Section 2); coordinates here calculated from the raster bounds"}},
    {"type": "Feature", "geometry": champ["geometry"], "properties": {"layer": "county", "name": "Champaign County, Illinois", "fips": "17019",
        "provenance": "US Census Bureau cartographic boundary (public GeoJSON copy); used in the report's Figure 1"}},
    {"type": "Feature", "geometry": illinois["geometry"], "properties": {"layer": "state", "name": "Illinois, USA",
        "provenance": "US state boundary (public GeoJSON copy); used in the report's Figure 1"}}]}
json.dump(fc, open(DASH / "data/spatial_data.geojson", "w"), separators=(",", ":"))

# ------------------------------------------------------------------ scenes from the metadata CSV
meta = pd.read_csv(META)
scenes = [{"date": str(r.acquisition_utc)[:10], "scene_id": r.scene_id, "product_type": r.PRODUCT_TYPE, "sun_elevation_deg": round(float(r.SUN_ELEVATION), 2),
           "sun_azimuth_deg": round(float(r.SUN_AZIMUTH), 2), "look_angle_deg": round(float(r.SENSOR_LOOK_ANGLE), 2)} for r in meta.sort_values("acquisition_utc").itertuples()]

# ------------------------------------------------------------------ images
def jpg(img, out, q=86, maxw=3200):
    if img.width > maxw: img = img.resize((maxw, round(img.height * maxw / img.width)), Image.LANCZOS)
    img.convert("RGB").save(out, "JPEG", quality=q, optimize=True); print(out.name, img.size, round(out.stat().st_size / 1e6, 2), "MB")
jpg(Image.open("/mnt/user-data/uploads/Layout_jpg.jpeg"), DASH / "assets/maps/layouts/msi_layout.jpg")
im = Image.open("/mnt/user-data/uploads/Layout3_jpg.jpeg"); im.draft("RGB", (3200, 2263)); print("draft", im.size)
jpg(im.copy(), DASH / "assets/maps/layouts/ndwi_layout.jpg")
jpg(Image.open(SRC / "pdfimg-028.png"), DASH / "assets/maps/layouts/ndre_layout.jpg", q=92)
for name, fn in (("report_cover_banner.png", "pdfimg-004.png"), ("report_fig1_study_area.png", "pdfimg-014.png"), ("report_fig3_spectrum.png", "pdfimg-021.png"),
                 ("report_table6.png", "pdfimg-024.png"), ("report_fig4_histograms.png", "pdfimg-025.png")):
    shutil.copy(SRC / fn, DASH / "assets/images" / name)

# ------------------------------------------------------------------ hand the computed pieces to the JSON builder
out = {"classes": class_stats, "calc_stats": calc, "report_t6": REPORT_T6, "hist": hist, "corr": corr,
       "hist2d": {"x_edges": [round(float(v), 5) for v in xe], "y_edges": [round(float(v), 5) for v in ye], "counts": h2.astype(int).tolist()},
       "scenes": scenes, "bounds": [B.bottom, B.left, B.top, B.right], "centre": [cy, cx], "legends": LEG,
       "px": {"width": W, "height": H, "bands": len(names), "valid": int(NDRE.size)}}
json.dump(out, open(ROOT / "computed.json", "w"), indent=1)
print("computed.json written; bounds", out["bounds"])
