"""
Multispectral Landsat GeoTIFF processing module.
Handles validation, feature extraction, and batch prediction for land-cover classification.
"""
import os
import json
import tempfile
import numpy as np
import rasterio
from rasterio.windows import Window
from rasterio.transform import Affine
from rasterio.crs import CRS
import joblib
from typing import Tuple, Dict, List, Optional, Any
import warnings
import math

warnings.filterwarnings("ignore", category=rasterio.errors.NotGeoreferencedWarning)

EXPECTED_BANDS = 4
EXPECTED_FEATURES = 36
NEIGHBORHOOD_SIZE = 3
N_BANDS = 4

EXPECTED_BAND_ORDER = ["green", "red", "nir", "mir"]

MIN_PIXEL_VALUE = 0
MAX_PIXEL_VALUE = 65535

CLASS_LABELS = [1, 2, 3, 4, 5, 7]
CLASS_NAMES = [
    "red soil", "cotton crop", "grey soil", "damp grey soil",
    "soil with vegetation stubble", "very damp grey soil"
]

CLASS_COLORS = {
    1: (255, 0, 0), 2: (255, 255, 0), 3: (128, 128, 128),
    4: (0, 100, 200), 5: (0, 255, 0), 7: (0, 0, 139)
}


class LandsatValidator:
    @staticmethod
    def validate_geotiff(file_path):
        result = {"valid": False, "compatible": False, "errors": [], "warnings": [], "metadata": {}, "band_info": []}
        try:
            with rasterio.open(file_path) as src:
                result["metadata"] = {"width": src.width, "height": src.height, "count": src.count,
                    "dtype": str(src.dtypes[0]), "crs": str(src.crs) if src.crs else None,
                    "transform": list(src.transform) if src.transform else None,
                    "bounds": list(src.bounds) if src.bounds else None, "driver": src.driver}
                if src.count != 4:
                    result["errors"].append(f"Expected 4 bands, found {src.count}")
                else:
                    result["band_info"].append(f"Band count: {src.count} (OK)")
                if src.width < 3 or src.height < 3:
                    result["errors"].append(f"Image too small: {src.width}x{src.height}")
                else:
                    result["band_info"].append(f"Dimensions: {src.width}x{src.height} (OK)")
                if src.crs is None:
                    result["warnings"].append("No CRS defined")
                elif src.crs.is_projected:
                    result["band_info"].append(f"Projected CRS: {src.crs} (OK)")
                else:
                    result["warnings"].append(f"Geographic CRS: {src.crs} - may need projection")
                for i in range(src.count):
                    bi = i + 1
                    bd = src.read(bi)
                    stats = {"band": bi, "min": float(np.nanmin(bd)), "max": float(np.nanmax(bd)),
                             "mean": float(np.nanmean(bd)), "std": float(np.nanstd(bd)),
                             "dtype": str(bd.dtype), "has_nodata": src.nodata is not None, "nodata": src.nodata}
                    result["band_info"].append(f"Band {bi}: [{stats['min']:.2f},{stats['max']:.2f}], mean={stats['mean']:.2f}")
                    if stats["max"] > 65535 * 1.5:
                        result["warnings"].append(f"Band {bi} max {stats['max']:.0f} exceeds range")
                if src.transform is None or src.transform.is_identity:
                    result["warnings"].append("No valid geotransform")
                result["valid"] = len(result["errors"]) == 0
                result["compatible"] = len(result["errors"]) == 0
                if not result["valid"]:
                    result["band_info"].append("Validation failed")
                else:
                    result["band_info"].append("All checks passed")
        except Exception as e:
            result["errors"].append(f"Failed to read: {e}")
            result["valid"] = False
            result["compatible"] = False
        return result


class LandsatFeatureExtractor:
    @staticmethod
    def extract_features(band_data, row, col):
        features = []
        for dr in range(-1, 2):
            for dc in range(-1, 2):
                r = row + dr
                c = col + dc
                for b in range(4):
                    r_clamped = max(0, min(r, band_data.shape[1] - 1))
                    c_clamped = max(0, min(c, band_data.shape[2] - 1))
                    features.append(band_data[b, r_clamped, c_clamped])
        return np.array(features, dtype=np.float32)

    @staticmethod
    def extract_batch_features(band_data, rows, cols):
        n_pixels = len(rows)
        features = np.zeros((n_pixels, 36), dtype=np.float32)
        for idx, (row, col) in enumerate(zip(rows, cols)):
            features[idx] = LandsatFeatureExtractor.extract_features(band_data, row, col)
        return features


class LandsatClassifier:
    def __init__(self, model_path="model/landcover_rf.joblib", meta_path="model/landcover_meta.json", batch_size=10000):
        self.model = joblib.load(model_path)
        with open(meta_path, "r") as f:
            self.meta = json.load(f)
        self.batch_size = batch_size
        self.classes_ = np.array([1, 2, 3, 4, 5, 7])
        self.class_names = [
            "red soil", "cotton crop", "grey soil",
            "damp grey soil", "soil with vegetation stubble", "very damp grey soil"
        ]

    def validate_and_predict(self, raster_path):
        validation = LandsatValidator.validate_geotiff(raster_path)
        if not validation["valid"]:
            raise ValueError(f"Raster validation failed: {validation["errors"]}")

        with rasterio.open(raster_path) as src:
            band_data = src.read()
            height, width = src.height, src.width
            transform = src.transform
            crs = src.crs
            nodata = src.nodata

            predictions = self._predict_batched(band_data)

            classified = np.zeros((height, width), dtype=np.uint8)

            idx = 0
            for row in range(src.height):
                for col in range(src.width):
                    if nodata is not None and np.any(band_data[:, row, col] == src.nodata):
                        classified[row, col] = 0
                        continue

                    pred_class = predictions[idx]
                    class_idx = int(np.where(np.array([1,2,3,4,5,7]) == pred_class)[0][0])
                    classified[row, col] = pred_class
                    idx += 1

            return {
                "classified_array": classified,
                "transform": transform,
                "crs": crs,
                "width": width,
                "height": height,
                "class_distribution": self._get_class_distribution(classified),
                "metadata": {
                    "width": width, "height": height, "crs": str(crs) if crs else None,
                    "transform": list(transform) if transform else None,
                    "class_labels": [1, 2, 3, 4, 5, 7],
                    "class_names": ["red soil", "cotton crop", "grey soil",
                                   "damp grey soil", "soil with vegetation stubble", "very damp grey soil"],
                }
            }

    def _predict_batched(self, band_data):
        height, width = band_data.shape[1], band_data.shape[2]
        n_pixels = height * width
        all_predictions = np.zeros(n_pixels, dtype=np.uint8)
        idx = 0

        for row_start in range(0, band_data.shape[1], 100):
            row_end = min(row_start + 100, band_data.shape[1])
            chunk_height = row_end - row_start
            chunk_width = band_data.shape[2]

            chunk_features = np.zeros((chunk_height * band_data.shape[2], 36), dtype=np.float32)
            feature_idx = 0

            for row in range(row_start, row_end):
                for col in range(band_data.shape[2]):
                    features = []
                    for dr in range(-1, 2):
                        for dc in range(-1, 2):
                            r = row + dr
                            c = col + dc
                            r = max(0, min(r, band_data.shape[1] - 1))
                            c = max(0, min(c, band_data.shape[2] - 1))
                            for b in range(4):
                                features.append(band_data[b, r, c])
                    chunk_features[feature_idx] = features
                    feature_idx += 1

            chunk_preds = self.model.predict(chunk_features)
            all_predictions[idx:idx + len(chunk_preds)] = chunk_preds
            idx += len(chunk_preds)

        return all_predictions

    def _get_class_distribution(self, classified):
        unique, counts = np.unique(classified[classified > 0], return_counts=True)
        return {int(k): int(v) for k, v in zip(unique, counts)}

    def save_classified_geotiff(self, classified, output_path, transform, crs, nodata=0):
        height, width = classified.shape

        rgb = np.zeros((3, classified.shape[0], classified.shape[1]), dtype=np.uint8)
        for label, color in CLASS_COLORS.items():
            mask = classified == label
            for c in range(3):
                rgb[c][mask] = color[c]

        vis_path = output_path.replace(".tif", "_vis.tif").replace(".tiff", "_vis.tiff")
        with rasterio.open(vis_path, "w", driver="GTiff", height=classified.shape[0],
                          width=classified.shape[1], count=3, dtype=np.uint8, crs=crs, transform=transform) as dst:
            dst.write(rgb)

        cls_path = output_path
        with rasterio.open(cls_path, "w", driver="GTiff", height=classified.shape[0],
                          width=classified.shape[1], count=1, dtype=np.uint8,
                          crs=crs, transform=transform, nodata=0) as dst:
            dst.write(classified.astype(np.uint8), 1)
            colormap = {}
            for label, color in CLASS_COLORS.items():
                colormap[label] = color
            dst.write_colormap(1, colormap)

        return {"classified_path": cls_path, "visualization_path": vis_path}


class TransitionAnalyzer:
    @staticmethod
    def analyze_transitions(classified1, classified2, labels=None):
        if labels is None:
            labels = CLASS_LABELS

        flat1 = classified1.flatten()
        flat2 = classified2.flatten()

        valid_mask = (flat1 > 0) & (flat2 > 0)
        flat1_valid = flat1[valid_mask]
        flat2_valid = flat2[valid_mask]

        transition_matrix = np.zeros((len(CLASS_LABELS), len(CLASS_LABELS)), dtype=np.int64)

        for from_label, to_label in zip(flat1_valid, flat2_valid):
            from_idx = CLASS_LABELS.index(from_label)
            to_idx = CLASS_LABELS.index(to_label)
            transition_matrix[from_idx, to_idx] += 1

        total_pixels = np.sum(transition_matrix)
        stable_pixels = np.trace(transition_matrix)
        changed_pixels = total_pixels - stable_pixels

        class_transitions = {}
        for i, label in enumerate(CLASS_LABELS):
            from_total = np.sum(transition_matrix[i, :])
            to_total = np.sum(transition_matrix[:, i])
            stable = transition_matrix[i, i]
            gained = to_total - stable
            lost = from_total - stable

            class_transitions[CLASS_NAMES[i]] = {
                "label": CLASS_LABELS[i],
                "initial_count": int(from_total),
                "final_count": int(to_total),
                "stable": int(stable),
                "gained": int(gained),
                "lost": int(lost),
                "net_change": int(gained - lost),
            }

        return {
            "transition_matrix": transition_matrix.tolist(),
            "labels": CLASS_LABELS,
            "class_names": CLASS_NAMES,
            "total_pixels": int(total_pixels),
            "stable_pixels": int(stable_pixels),
            "changed_pixels": int(changed_pixels),
            "change_percentage": round(changed_pixels / total_pixels * 100, 2) if total_pixels > 0 else 0,
            "class_transitions": class_transitions,
            "stable_percentage": round(stable_pixels / total_pixels * 100, 2) if total_pixels > 0 else 0,
        }


def validate_geotiff_for_landsat(file_path):
    return LandsatValidator.validate_geotiff(file_path)

def classify_landsat_geotiff(raster_path, model_path="model/landcover_rf.joblib", meta_path="model/landcover_meta.json"):
    classifier = LandsatClassifier(model_path, meta_path)
    return classifier.validate_and_predict(raster_path)

def analyze_transitions(raster1_path, raster2_path):
    result1 = classify_landsat_geotiff(raster1_path)
    result2 = classify_landsat_geotiff(raster2_path)
    return TransitionAnalyzer.analyze_transitions(
        result1["classified_array"], 
        result2["classified_array"]
    )


def validate_transition_compatibility(file_path1, file_path2):
    """Validate that two rasters are compatible for pixel-wise transition analysis.
    
    Requires identical CRS, dimensions, resolution, affine transform, and pixel grid alignment.
    Uses strict floating-point tolerance (1e-9 degrees for geographic, 1e-3 meters for projected).
    Rejects incompatible rasters unless explicit reprojection and resampling are implemented.
    """
    GEOGRAPHIC_TOLERANCE = 1e-9
    PROJECTED_TOLERANCE = 1e-3
    OVERLAP_THRESHOLD = 100.0
    
    result = {"compatible": False, "errors": [], "warnings": [], "alignment": {}}
    try:
        with rasterio.open(file_path1) as src1, rasterio.open(file_path2) as src2:
            # 1. CRS must be identical
            if src1.crs != src2.crs:
                result["errors"].append("CRS mismatch: {} vs {}".format(src1.crs, src2.crs))
            else:
                result["alignment"]["crs_match"] = True
            if src1.width != src2.width or src1.height != src2.height:
                result["errors"].append("Dimension mismatch: {}x{} vs {}x{}".format(src1.width, src1.height, src2.width, src2.height))
            else:
                result["alignment"]["dimensions_match"] = True
            if src1.count != src2.count:
                result["errors"].append("Band count mismatch: {} vs {}".format(src1.count, src2.count))
            else:
                result["alignment"]["band_count_match"] = True
            t1, t2 = src1.transform, src2.transform
            if t1 is None or t2 is None:
                result["errors"].append("Missing affine transform in one or both rasters")
            else:
                transform_match = True
                is_geo = src1.crs and src1.crs.is_geographic
                scale_tol = 1e-3 if not is_geo else 1e-9
                trans_tol = 1e-3 if not is_geo else 1e-9
                if not math.isclose(t1.a, t2.a, rel_tol=1e-9, abs_tol=scale_tol):
                    transform_match = False
                    result["errors"].append("Transform scale 'a' mismatch: {:.10f} vs {:.10f}".format(t1.a, t2.a))
                if not math.isclose(t1.e, t2.e, rel_tol=1e-9, abs_tol=scale_tol):
                    transform_match = False
                    result["errors"].append("Transform scale 'e' mismatch: {:.10f} vs {:.10f}".format(t1.e, t2.e))
                if not math.isclose(t1.b, t2.b, rel_tol=1e-9, abs_tol=scale_tol):
                    transform_match = False
                    result["errors"].append("Transform shear 'b' mismatch: {:.10f} vs {:.10f}".format(t1.b, t2.b))
                if not math.isclose(t1.d, t2.d, rel_tol=1e-9, abs_tol=scale_tol):
                    transform_match = False
                    result["errors"].append("Transform shear 'd' mismatch: {:.10f} vs {:.10f}".format(t1.d, t2.d))
                if not math.isclose(t1.c, t2.c, rel_tol=1e-9, abs_tol=trans_tol):
                    transform_match = False
                    result["errors"].append("Transform origin 'c' mismatch: {:.10f} vs {:.10f}".format(t1.c, t2.c))
                if not math.isclose(t1.f, t2.f, rel_tol=1e-9, abs_tol=trans_tol):
                    transform_match = False
                    result["errors"].append("Transform origin 'f' mismatch: {:.10f} vs {:.10f}".format(t1.f, t2.f))
                if transform_match:
                    result["alignment"]["transform_match"] = True
            res_match = True
            if src1.transform and src2.transform:
                is_geo = src1.crs and src1.crs.is_geographic
                scale_tol = 1e-3 if not is_geo else 1e-9
                if not math.isclose(abs(src1.transform.a), abs(src2.transform.a), rel_tol=1e-9, abs_tol=scale_tol):
                    res_match = False
                    result["errors"].append("Resolution X mismatch: {:.10f} vs {:.10f}".format(src1.transform.a, src2.transform.a))
                if not math.isclose(abs(src1.transform.e), abs(src2.transform.e), rel_tol=1e-9, abs_tol=scale_tol):
                    res_match = False
                    result["errors"].append("Resolution Y mismatch: {:.10f} vs {:.10f}".format(src1.transform.e, src2.transform.e))
                if res_match:
                    result["alignment"]["resolution_match"] = True
            if src1.crs and src2.crs and src1.crs == src2.crs:
                result["alignment"]["crs_match"] = True
            elif src1.crs is None or src2.crs is None:
                result["errors"].append("Missing CRS in one or both rasters")
            if src1.bounds and src2.bounds:
                left = max(src1.bounds.left, src2.bounds.left)
                right = min(src1.bounds.right, src2.bounds.right)
                bottom = max(src1.bounds.bottom, src2.bounds.bottom)
                top = min(src1.bounds.top, src2.bounds.top)
                if left < right and bottom < top:
                    overlap_area = (right - left) * (top - bottom)
                    area1 = (src1.bounds.right - src1.bounds.left) * (src1.bounds.top - src1.bounds.bottom)
                    area2 = (src2.bounds.right - src2.bounds.left) * (src2.bounds.top - src2.bounds.bottom)
                    overlap_pct1 = (overlap_area / area1) * 100 if area1 > 0 else 0
                    overlap_pct2 = (overlap_area / area2) * 100 if area2 > 0 else 0
                    result["alignment"]["overlap_percentage_src1"] = round(overlap_pct1, 2)
                    result["alignment"]["overlap_percentage_src2"] = round(overlap_pct2, 2)
                    if overlap_pct1 < 100.0:
                        result["errors"].append("Insufficient spatial overlap: src1 overlap {:.2f}% < 100% required".format(overlap_pct1))
                    if overlap_pct2 < 100.0:
                        result["errors"].append("Insufficient spatial overlap: src2 overlap {:.2f}% < 100% required".format(overlap_pct2))
                    if overlap_pct1 >= 100.0 and overlap_pct2 >= 100.0:
                        result["alignment"]["overlap_match"] = True
                else:
                    result["errors"].append("Rasters do not overlap spatially")
                    result["alignment"]["overlap_percentage"] = 0
            if src1.nodata != src2.nodata:
                result["warnings"].append("NoData values differ: src1={} vs src2={}. May cause edge artifacts.".format(src1.nodata, src2.nodata))
            desc1 = list(src1.descriptions) if src1.descriptions else [None]*src1.count
            desc2 = list(src2.descriptions) if src2.descriptions else [None]*src2.count
            if desc1 != desc2:
                result["warnings"].append("Band descriptions differ: src1={} vs src2={}. Band order may be inconsistent.".format(desc1, desc2))
            result["compatible"] = len(result["errors"]) == 0
            if result["compatible"]:
                result["alignment"]["status"] = "compatible"
                result["warnings"].append("Rasters are pixel-grid identical. Transition analysis will be pixel-accurate.")
            else:
                result["alignment"]["status"] = "incompatible"
                result["warnings"].append("Rasters are NOT pixel-grid identical. Reprojection/resampling required before transition analysis.")
    except Exception as e:
        result["errors"].append("Validation failed: {}".format(str(e)))
    return result
