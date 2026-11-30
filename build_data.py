#!/usr/bin/env python3
# NOTE: ROOT points to the build environment; edit before running. Reads computed.json written by prepare_data.py.
"""Writes dashboard/data/report_data.json, statistics.csv and data_bundle.js.
Content strings are taken from the uploaded PDF report (Exploratory_Radiance_1.pdf); numbers computed from the supplied raster
come from computed.json (written by prepare_data.py)."""
import csv, json, io
from pathlib import Path

ROOT = Path("/home/claude/work/dash"); D = ROOT / "dashboard" / "data"
C = json.load(open(ROOT / "computed.json"))
T6 = C["report_t6"]
RPT, CAL, UNA, CSV_, ANA = "report", "calculated", "unavailable", "metadata_csv", "analyst"

meta = {
    "title": "Radiance-Based NDRE and MSI Analysis",
    "subtitle": "Hyperspectral indices mapping in ArcGIS Pro",
    "document_title": "Exploratory Radiance-Based NDRE and MSI Analysis of EO-1 Hyperion Data for Cropland near Champaign\u2013Urbana, Illinois",
    "author": "Vishal Narware", "programme": "MSc Geoinformatics", "institute": "Symbiosis Institute of Geoinformatics, Pune, India",
    "submitted_to": "Dr. Dharmaveer Singh", "report_file": "Exploratory_Radiance_1.pdf", "report_pages": 12,
    "note": "The student PRN printed on the report cover is intentionally not shown in this dashboard."}

provenance = {
    "report": "Reported in the uploaded PDF report (text, table, figure or map legend)",
    "calculated": "Calculated here from the supplied Hyperion GeoTIFF (and its basic header)",
    "metadata_csv": "Read from the supplied scene metadata CSV",
    "analyst": "Summary or suggestion added for this dashboard, not stated in the report",
    "unavailable": "Not available in the report or the supplied data"}

overview = {
    "description": [
        "Hyperspectral sensors record many narrow, contiguous bands, so band-ratio indices tied to specific vegetation reflectance and absorption features can be calculated. The Hyperion imaging spectrometer on NASA\u2019s Earth Observing-1 (EO-1) satellite was the first imaging spectrometer to routinely acquire science-grade data from Earth orbit, covering roughly 400\u20132500 nm at a nominal 30 m ground sample distance.",
        "Two simple indices are examined. The normalized difference red edge index (NDRE) contrasts near-infrared and red-edge response and is used as an indicator of canopy condition. The moisture stress index (MSI) is the ratio of mid-infrared (about 1.6 \u00b5m) to near-infrared (about 0.82 \u00b5m) signal and has been used as a relative indicator of canopy water status. A normalized difference water index (NDWI) layer is also mapped in the report."],
    "study_area": [
        {"k": "Location", "v": "Agricultural landscape near Champaign\u2013Urbana, Champaign County, east-central Illinois, USA", "p": RPT},
        {"k": "Centre", "v": "near 40.075\u00b0N, 88.271\u00b0W", "p": RPT},
        {"k": "Size", "v": "4.00 \u00d7 4.04 km block (16.16 km\u00b2)", "p": RPT},
        {"k": "Raster", "v": "174 \u00d7 135 pixels, 198 bands", "p": RPT},
        {"k": "County check", "v": "Position inside Champaign County verified against US Census county boundaries", "p": RPT},
        {"k": "Land use", "v": "Supplied as cropland; no land-cover or crop-type layer was used, so land use within the block is not independently confirmed", "p": RPT},
        {"k": "Visible in true colour", "v": "Field patterns, a few bright features and a smooth hazy brightness gradient", "p": RPT}],
    "objectives": [
        {"text": "Inspect the mosaic and metadata and report dimensions, CRS, pixel size, NoData, data type, band names and acquisition dates.", "p": RPT},
        {"text": "Confirm that bands B035, B045, B046 and B145 exist at the expected wavelengths and establish whether the values are raw scaled values, radiance or reflectance.", "p": RPT},
        {"text": "Compute NDRE and MSI with explicit masking and checks for implausible values.", "p": RPT},
        {"text": "Deliver ArcGIS Pro-compatible GeoTIFFs, maps and tables, and state what the indices can and cannot support.", "p": RPT}],
    "kpis": [
        {"label": "Study area", "value": "16.16 km\u00b2", "sub": "4.00 \u00d7 4.04 km", "p": RPT, "accent": "cyan"},
        {"label": "Raster size", "value": "174 \u00d7 135", "sub": "pixels \u00b7 198 bands", "p": RPT, "accent": "blue"},
        {"label": "Valid pixels", "value": "23,490", "sub": "0 masked", "p": RPT, "accent": "green"},
        {"label": "NDRE range", "value": "0.0115\u20130.4411", "sub": "median 0.1659 (Table 6)", "p": RPT, "accent": "green"},
        {"label": "MSI range", "value": "0.1025\u20130.2393", "sub": "median 0.1283 (Table 6)", "p": RPT, "accent": "purple"},
        {"label": "Radiometric level", "value": "Level-1", "sub": "at-sensor radiance", "p": RPT, "accent": "cyan"}],
    "findings": [
        {"id": "f1", "tag": "Data", "title": "Radiance, not reflectance", "p": RPT,
         "text": "The values were found to be Level-1 at-sensor radiance, not surface reflectance. Scale factors (\u00f740 for VNIR bands, \u00f780 for SWIR bands) were applied, and all 23,490 pixels passed the validity checks, so no pixels had to be masked."},
        {"id": "f2", "tag": "NDRE", "title": "NDRE spatial pattern", "p": RPT,
         "text": "NDRE ranged from 0.0115 to 0.4411. The highest values formed field-shaped blocks in the north and centre of the area, and the lowest values were in the south-east and along the eastern edge."},
        {"id": "f3", "tag": "MSI", "title": "MSI spatial pattern", "p": RPT,
         "text": "MSI ranged from 0.1025 to 0.2393 (median 0.128). Most of the area was close to 0.103\u20130.136, and the highest values appeared in a few small patches in the north-central part."},
        {"id": "f4", "tag": "NDRE", "title": "Brightness dependence", "p": RPT,
         "text": "The NDRE pattern follows the brightness gradient, so it cannot be attributed to vegetation response alone. Correlation with mean visible radiance is \u22120.668 for NDRE and \u22120.304 for MSI."},
        {"id": "f5", "tag": "MSI", "title": "MSI values are not comparable with published thresholds", "p": RPT,
         "text": "MSI near 0.13 is low compared with reflectance-based MSI because solar irradiance at 1.6 \u00b5m is much lower than at 0.8 \u00b5m; radiance-based MSI cannot be compared with published reflectance-based thresholds."},
        {"id": "f6", "tag": "NDWI", "title": "NDWI layer needs checking", "p": RPT,
         "text": "The NDWI legend runs from 0.592 to 0.998 in five classes. The map alone does not establish that the coloured area is water; the report advises checking the input bands, scaling and NoData handling before interpreting it as a water map."}],
}

methodology = {
    "sensor_cards": [
        {"k": "Sensor", "v": "Hyperion imaging spectrometer on NASA\u2019s Earth Observing-1 (EO-1)", "p": RPT},
        {"k": "Spectral coverage", "v": "roughly 400\u20132500 nm", "p": RPT},
        {"k": "Nominal spatial resolution", "v": "30 m ground sample distance", "p": RPT},
        {"k": "Product / source", "v": "Earth Engine Hyperion product: Level-1 at-sensor radiance stored as scaled integers", "p": RPT},
        {"k": "Scale factors", "v": "L = DN / 40 for VNIR bands B008\u2013B057; L = DN / 80 for SWIR bands B077\u2013B224 (W m\u207b\u00b2 sr\u207b\u00b9 \u00b5m\u207b\u00b9)", "p": RPT},
        {"k": "Spectral sampling", "v": "198 bands: B008\u2013B057 (VNIR, 50 bands) and B077\u2013B224 (SWIR, 148 bands); band width (FWHM) 10.46\u201311.40 nm for the four index bands", "p": RPT},
        {"k": "Band spacing", "v": "about 10 nm (10.18 nm VNIR, 10.09 nm SWIR; linear fit to catalogue wavelengths)", "p": CAL},
        {"k": "Pixel grid", "v": "0.000269494585\u00b0 per pixel (\u2248 29.9 m N\u2013S \u00d7 23.0 m E\u2013W at 40.08\u00b0N); mean pixel area 687.9 m\u00b2 (Table 6)", "p": CAL},
        {"k": "Coordinate reference system", "v": "EPSG:4326 \u2013 WGS 84 (geographic)", "p": RPT},
        {"k": "Digital numbers", "v": "integers 1 to 5103; no fill values", "p": RPT},
        {"k": "Acquisition", "v": "Mosaic. The metadata CSV lists 10 candidate scenes from 2016-05-02 to 2016-08-27 (UTC); the raster has no per-pixel date, so the contribution of each scene cannot be determined", "p": CSV_}],
    "workflow": [
        {"n": 1, "title": "Radiometric basis and scaling", "text": "Confirm Level-1 at-sensor radiance and apply \u00f740 (VNIR) and \u00f780 (SWIR) after checking against the data and metadata (Section 3.1).", "p": RPT},
        {"n": 2, "title": "Index definitions", "text": "NDRE = (B045 \u2212 B035) / (B045 + B035); MSI = B145 / B046 (Section 3.2).", "p": RPT},
        {"n": 3, "title": "Masking and quality assurance", "text": "Validity tests plus report-only checks for outliers and for correlation with mean visible radiance (Section 3.3).", "p": RPT},
        {"n": 4, "title": "Outputs and area calculation", "text": "Two-band and single-band GeoTIFFs, a QA raster, a GeoJSON boundary; pixel areas computed on the WGS84 ellipsoid; unweighted statistics (Section 3.4).", "p": RPT},
        {"n": 5, "title": "Mapping in ArcGIS Pro", "text": "NDRE, MSI and NDWI layouts with five-class legends over a street basemap (Figures 5\u20136 and Section 4.6).", "p": RPT}],
    "formulas": [
        {"index": "NDRE", "formula": "(B045 \u2212 B035) / (B045 + B035)", "detail": "803.30 nm and 701.55 nm; both bands VNIR so the 1/40 factor cancels (maximum difference 1.1 \u00d7 10\u207b\u00b9\u2076).", "p": RPT},
        {"index": "MSI", "formula": "B145 / B046", "detail": "1598.51 nm and 813.48 nm; MSI = (DN145 / 80) / (DN046 / 40) = 0.5 \u00d7 DN145 / DN046, so an unscaled ratio would be twice too high.", "p": RPT},
        {"index": "NDWI", "formula": "not stated in the report", "detail": "Bands, wavelengths and scaling of the mapped NDWI layer are not documented in the report, and no NDWI raster was supplied.", "p": UNA}],
    "band_table": [
        {"index": "NDRE", "band": "B045", "wavelength_nm": 803.30, "fwhm_nm": 11.10, "region": "VNIR", "scale": "1/40", "role": "Numerator (+) and denominator (+)"},
        {"index": "NDRE", "band": "B035", "wavelength_nm": 701.55, "fwhm_nm": 10.46, "region": "VNIR", "scale": "1/40", "role": "Numerator (\u2212) and denominator (+)"},
        {"index": "MSI", "band": "B145", "wavelength_nm": 1598.51, "fwhm_nm": 11.40, "region": "SWIR", "scale": "1/80", "role": "Numerator"},
        {"index": "MSI", "band": "B046", "wavelength_nm": 813.48, "fwhm_nm": 11.20, "region": "VNIR", "scale": "1/40", "role": "Denominator"}],
    "qa_methods": [
        "A pixel is valid for an index when its two input DNs are positive and differ from any declared NoData value, the scaled radiances are finite, the denominator is non-zero and the result is in range (NDRE within \u22121 to 1; MSI above 0). Each condition is counted separately and the union is masked.",
        "Two report-only checks were run without masking: pixels beyond five robust standard deviations (1.4826 \u00d7 median absolute deviation) from the median, and the correlation of each index with mean visible radiance (B011, B021, B031) as a check on haze and illumination.",
        "Because the CRS is geographic, pixel areas were computed on the WGS84 ellipsoid from pixel size and row latitude, not as pixel count \u00d7 900 m\u00b2. Statistics are unweighted pixel statistics (population standard deviation; linear-interpolation percentiles)."],
    "scenes": C["scenes"],
}

results = {
    "table5": [
        {"check": "Total pixels", "NDRE": "23,490", "MSI": "23,490"},
        {"check": "DN \u2264 0 or equal to NoData in the two input bands", "NDRE": "0", "MSI": "0"},
        {"check": "Non-finite scaled radiance or index value", "NDRE": "0", "MSI": "0"},
        {"check": "Zero denominator", "NDRE": "0", "MSI": "0"},
        {"check": "Result outside valid range (NDRE outside \u22121 to 1; MSI \u2264 0)", "NDRE": "0", "MSI": "0"},
        {"check": "Masked pixels (union)", "NDRE": "0", "MSI": "0"},
        {"check": "Valid pixels", "NDRE": "23,490", "MSI": "23,490"},
        {"check": "Report only: beyond median \u00b1 5 robust SD (not masked)", "NDRE": "0", "MSI": "432 (1 isolated)"},
        {"check": "Report only: Pearson r with mean visible radiance", "NDRE": "\u22120.668", "MSI": "\u22120.304"}],
    "corr_report": {"NDRE": -0.668, "MSI": -0.304},
    "table6": T6,
    "table6_labels": [["valid_pixel_count", "Valid pixel count", ""], ["masked_pixel_count", "Masked pixel count", ""], ["min", "Minimum", ""], ["max", "Maximum", ""],
                      ["mean", "Mean", ""], ["median", "Median", ""], ["std_dev_population", "Standard deviation (population)", ""], ["p02", "2nd percentile", ""],
                      ["p50", "50th percentile", ""], ["p98", "98th percentile", ""], ["valid_area_km2", "Valid area", "km\u00b2"], ["valid_area_ha", "Valid area", "ha"],
                      ["mean_pixel_area_m2", "Mean pixel area", "m\u00b2"]],
    "legends": C["legends"],
    "map_notes": {
        "NDRE": "Highest values form compact, field-shaped blocks in the northern and central part of the area, while lower values dominate the south-east and the eastern edge. This pattern follows the brightness gradient, so it cannot be attributed to vegetation response alone.",
        "MSI": "The highest values concentrate in a few compact patches in the north-central part and appear to coincide with the brightest features, while most of the area lies near 0.103\u20130.136. High MSI can reflect drier vegetation but also bare soil or built surfaces, and no land-cover mask was available to separate them.",
        "NDWI": "Legend ranges from 0.592 to 0.998 with five classes. The mapped area is mostly dark and medium blue, with lighter patches scattered towards the east and south-east. Formula, bands and scaling are not documented, so the layer is shown as the report image only."},
    "data_notes": [
        {"text": "Section 4.3 and the Conclusion give the NDRE median as 0.1680 / 0.168, but Table 6 lists median 0.1659 and mean 0.1680. This dashboard uses Table 6 (median 0.1659; mean 0.1680), which the supplied raster reproduces.", "p": RPT},
        {"text": "The classification method behind the five-class map legends is not stated in the report. Class pixel counts and areas shown here are calculated from the supplied raster using the legend ranges printed on the report maps; legend values are rounded to 3 decimals, so counts are approximate (\u00b1%d pixels NDRE, \u00b1%d pixels MSI at most)." % (max(r["pixels_uncertainty"] for r in C["classes"]["NDRE"]), max(r["pixels_uncertainty"] for r in C["classes"]["MSI"])), "p": CAL},
        {"text": "No NDWI raster, formula or band selection was supplied, so no NDWI statistics or charts can be produced. Only the legend ranges and the layout image from the report are shown.", "p": UNA}],
    "calculated": {"classes": C["classes"], "hist": C["hist"], "hist2d": C["hist2d"], "corr": C["corr"], "calc_stats": C["calc_stats"]},
}

spectral = {
    "notes": [
        {"text": "Spectral signatures below are median radiance of all 23,490 pixels per band (W m\u207b\u00b2 sr\u207b\u00b9 \u00b5m\u207b\u00b9). The data are at-sensor radiance, not reflectance, so no reflectance signatures exist for this report.", "p": CAL},
        {"text": "The O\u2082-A absorption dip is present, the 1.38 and 1.98 \u00b5m water-vapour windows stay near zero, blue exceeds red, and B046 lies on the shoulder of a broad minimum centred near B047 (823.65 nm), consistent with water-vapour absorption.", "p": RPT}],
    "key_bands": [{"band": "B035", "nm": 701.55, "index": "NDRE"}, {"band": "B045", "nm": 803.30, "index": "NDRE"}, {"band": "B046", "nm": 813.48, "index": "MSI"}, {"band": "B145", "nm": 1598.51, "index": "MSI"}],
    "features": [{"label": "O\u2082-A dip (B041)", "nm": 762.60}, {"label": "minimum near B047", "nm": 823.65}, {"label": "1.38 \u00b5m window (B123)", "nm": 1376.55}, {"label": "1.98 \u00b5m window (B183)", "nm": 1981.86}],
    "unavailable": [
        {"title": "Land-cover / crop classification results", "text": "The report contains no thematic classification, so no class map or class areas exist. The five classes shown elsewhere are value ranges of NDRE and MSI, not land-cover classes."},
        {"title": "Accuracy assessment and confusion matrix", "text": "No reference data or accuracy assessment is reported."},
        {"title": "Reflectance signatures for named classes", "text": "No labelled classes or surface-reflectance product are available."},
        {"title": "NDWI statistics", "text": "No NDWI raster, formula or bands were supplied."}]}

conclusion = {
    "main": [
        "This study used a Hyperion image mosaic of cropland near Champaign\u2013Urbana, Illinois. The mosaic is 174 \u00d7 135 pixels with 198 bands, and the study area covers about 4.00 \u00d7 4.04 km (16.16 km\u00b2).",
        "The aim was to calculate two indices, NDRE and MSI, and to be clear about what they can and cannot tell us. The four bands needed (B035, B045, B046 and B145) were confirmed to sit at the expected wavelengths. The values were found to be Level-1 at-sensor radiance, not surface reflectance.",
        "The scale factors (divide by 40 for VNIR bands and by 80 for SWIR bands) were applied, and all 23,490 pixels passed the validity checks, so no pixels had to be masked."],
    "implications": [
        {"text": "NDRE and MSI map spatial structure inside the block (field-shaped blocks, a few distinct MSI patches), so they are usable as exploratory layers.", "p": ANA},
        {"text": "Because the data are uncorrected radiance and NDRE follows the brightness gradient, the layers should not be read as validated chlorophyll or canopy-water measurements.", "p": RPT},
        {"text": "Radiance-based MSI values (around 0.13) must not be compared with published reflectance-based thresholds.", "p": RPT}],
    "limitations": [
        {"text": "No atmospheric correction, field observations, crop-type map or scene footprints were available.", "p": RPT},
        {"text": "The indices are exploratory radiance-based ratios, not surface-reflectance indices, and are not validated against canopy chlorophyll or water content.", "p": RPT},
        {"text": "NDRE follows the brightness gradient (r = \u22120.668), so its pattern cannot be attributed to vegetation response alone.", "p": RPT},
        {"text": "B046, the MSI denominator, lies on a water-vapour-affected shoulder (minimum near B047, 823.65 nm).", "p": RPT},
        {"text": "High MSI can reflect drier vegetation but also bare soil or built surfaces; no land-cover mask was available.", "p": RPT},
        {"text": "The NDWI formula, bands and scaling are not documented and no raster was supplied; the report itself advises checking them before interpreting the layer as water.", "p": RPT},
        {"text": "The mosaic combines up to ten candidate 2016 scenes (2 May\u201327 Aug); per-pixel dates are not recoverable, so spatial differences are not crop change through time.", "p": CSV_}],
    "recommendations": [
        {"text": "Obtain surface-reflectance Hyperion data, or apply and document an atmospheric correction, before interpreting the indices.", "p": ANA},
        {"text": "Obtain scene-wise exports or a per-pixel acquisition-date layer to separate date effects from spatial patterns.", "p": ANA},
        {"text": "Add a cropland / land-cover mask and a haze or cloud mask to separate vegetation from bare soil and built surfaces.", "p": ANA},
        {"text": "Document the NDWI formula, bands and scaling, and provide the NDWI raster so statistics can be reproduced.", "p": ANA},
        {"text": "Collect field data to validate NDRE and MSI before drawing agronomic conclusions.", "p": ANA}]}

figures = [
    {"id": "fig1", "title": "Study-area map (Illinois, Champaign County, true-colour view)", "file": "assets/images/report_fig1_study_area.png", "caption": "Figure 1. Study-area map (a) Illinois with Champaign County tinted and the study area marked; (b) Champaign County with the study-area outline (c) true-colour view of the Hyperion mosaic (radiance bands B031, B021, B011 common 1\u201399% stretch) with the study-area boundary in red", "p": RPT},
    {"id": "fig3", "title": "Median at-sensor radiance by band", "file": "assets/images/report_fig3_spectrum.png", "caption": "Figure 3. Median at-sensor radiance by band (shaded: 10th\u201390th percentile) with the four index bands marked. Wavelengths for the axis follow a linear fit to catalogue values (within 0.04 nm at the checked bands).", "p": RPT},
    {"id": "fig4", "title": "Histograms of NDRE and MSI", "file": "assets/images/report_fig4_histograms.png", "caption": "Figure 4. Histograms of (a) NDRE and (b) MSI over all valid pixels. Solid line: median; dotted lines: 2nd and 98th percentiles.", "p": RPT},
    {"id": "t6", "title": "Table 6 (original image)", "file": "assets/images/report_table6.png", "caption": "Table 6. Summary statistics of NDRE and MSI", "p": RPT}]
layouts = [
    {"id": "ndre", "title": "NDRE map (ArcGIS Pro layout)", "file": "assets/maps/layouts/ndre_layout.jpg", "caption": "Figure 5. NDRE map", "note": "Image extracted from the PDF report (1565 \u00d7 1107 px).", "p": RPT},
    {"id": "msi", "title": "MSI map (ArcGIS Pro layout)", "file": "assets/maps/layouts/msi_layout.jpg", "caption": "Figure 6. MSI map", "note": "Uploaded layout image, resampled to 3200 px width.", "p": RPT},
    {"id": "ndwi", "title": "NDWI map (ArcGIS Pro layout)", "file": "assets/maps/layouts/ndwi_layout.jpg", "caption": "Section 4.6 NDWI map", "note": "Static image only: no NDWI raster, formula or bands were supplied. Resampled to 3200 px width.", "p": RPT}]

import matplotlib
def ramp(name, n=7):
    cm = matplotlib.colormaps[name]; return ["#%02x%02x%02x" % tuple(int(round(255 * v)) for v in cm(i / (n - 1))[:3]) for i in range(n)]
ramps = {"NDRE": {"name": "YlGn", "stops": ramp("YlGn"), "min": T6["NDRE"]["p02"], "max": T6["NDRE"]["p98"]},
         "MSI": {"name": "YlOrBr", "stops": ramp("YlOrBr"), "min": T6["MSI"]["p02"], "max": T6["MSI"]["p98"]}}
report = {"meta": meta, "provenance": provenance, "overview": overview, "methodology": methodology, "results": results, "spectral": spectral,
          "conclusion": conclusion, "figures": figures, "layouts": layouts, "map": {"bounds": C["bounds"], "centre": C["centre"], "ramps": ramps}}
json.dump(report, open(D / "report_data.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)

# ----------------------------------------------------------------------------- statistics.csv
rows = []
for key, label, unit in [(k, l, u) for k, l, u in results["table6_labels"]]:
    for idx in ("NDRE", "MSI"):
        rows.append(["Table 6 (report)", idx, label, T6[idx][key], unit or ("pixels" if "count" in key else "unitless"), RPT])
for r in results["table5"]:
    for idx in ("NDRE", "MSI"):
        rows.append(["Table 5 (report)", idx, r["check"], r[idx], "pixels" if "r with" not in r["check"] else "Pearson r", RPT])
for idx in ("NDRE", "MSI"):
    for c in C["classes"][idx]:
        rows.append([f"Map legend class {c['class']} (report ranges)", idx, f"Class {c['class']} range", c["label"], "unitless", RPT])
        rows.append([f"Class statistics (calculated)", idx, f"Class {c['class']} ({c['label']}) pixels", c["pixels"], "pixels", CAL])
        rows.append([f"Class statistics (calculated)", idx, f"Class {c['class']} ({c['label']}) share", c["share_pct"], "%", CAL])
        rows.append([f"Class statistics (calculated)", idx, f"Class {c['class']} ({c['label']}) area", c["area_km2"], "km\u00b2", CAL])
        rows.append([f"Class statistics (calculated)", idx, f"Class {c['class']} pixel-count uncertainty (legend rounding)", c["pixels_uncertainty"], "pixels (\u00b1)", CAL])
for j in range(5):
    rows.append([f"Map legend class {j+1} (report ranges)", "NDWI", f"Class {j+1} range", f"{C['legends']['NDWI']['lower'][j]:.3f} - {C['legends']['NDWI']['upper'][j]:.3f}", "unitless", RPT])
rows.append(["Correlation (calculated)", "NDRE vs MSI", "Pearson r over all valid pixels", C["corr"]["ndre_vs_msi"], "Pearson r", CAL])
rows.append(["Correlation (calculated)", "NDRE", "Pearson r with mean visible radiance (B011, B021, B031)", C["corr"]["ndre_vs_visible"], "Pearson r", CAL])
rows.append(["Correlation (calculated)", "MSI", "Pearson r with mean visible radiance (B011, B021, B031)", C["corr"]["msi_vs_visible"], "Pearson r", CAL])
buf = io.StringIO(); w = csv.writer(buf, lineterminator="\n"); w.writerow(["section", "index", "statistic", "value", "unit", "provenance"]); w.writerows(rows)
(D / "statistics.csv").write_text(buf.getvalue(), encoding="utf-8")

# ----------------------------------------------------------------------------- bundle for file:// opening
bundle = {"report": report, "statistics_csv": buf.getvalue(), "geojson": json.load(open(D / "spatial_data.geojson")),
          "grid": json.load(open(D / "raster_grid.json")), "spectral": json.load(open(D / "spectral_data.json"))}
(D / "data_bundle.js").write_text("/* Generated copy of the data files, used only when the page is opened from file:// (browsers block fetch there). */\nwindow.DASHBOARD_DATA = " + json.dumps(bundle, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
print("rows in statistics.csv:", len(rows), "| bundle KB:", round((D / "data_bundle.js").stat().st_size / 1024))
