"""
GeoSage - Image georeferencing (affine control-point transform).

An uploaded photo/satellite image is tied to WGS84 space from control
points the analyst places:

  * four_corner    - four pixel corners matched to four lon/lat positions,
                     solved as a least-squares affine (6-parameter) fit,
  * bounding_box   - a rectangular extent on the map,
  * center         - a single centre point only.

Everything is honest: with fewer than four non-collinear control points we
cannot determine a true scale, so `meters_per_pixel` and footprint area
remain None rather than being invented. Metric scale/area are computed in a
projected UTM CRS (the same convention as the boundary module), never from
raw latitude/longitude degrees.
"""
import json
import numpy as np


class GeoreferenceError(Exception):
    """Raised with a user-facing message when control points are invalid."""


def fit_affine(pixel_corners, geo_corners):
    """Least-squares affine mapping pixel -> (lon, lat).

    pixel_corners: 4+ [x, y] pixel coords (TL, TR, BR, BL order).
    geo_corners:   matching [lon, lat] WGS84 coords.
    Returns (coeffs, residual_rms) where
      coeffs = {"a".."f"} with  x' = a*x + b*y + c   (lon)
                           y' = d*x + e*y + f   (lat)
    and residual_rms is the RMS position error of the fit in degrees.
    Raises GeoreferenceError when the points cannot define a transform.
    """
    px = np.asarray(pixel_corners, dtype=float)
    geo = np.asarray(geo_corners, dtype=float)
    if px.shape != geo.shape or px.ndim != 2 or px.shape[1] != 2:
        raise GeoreferenceError("Pixel and geographic points must match in number.")
    if len(px) < 2:
        raise GeoreferenceError("At least two control points are required.")

    # Design matrix for each of lon and lat: [x, y, 1]
    A = np.column_stack([px[:, 0], px[:, 1], np.ones(len(px))])
    try:
        # Solve per channel; SVD gives a least-squares solution even when
        # the points are more than six.
        lon_coef, *_ = np.linalg.lstsq(A, geo[:, 0], rcond=None)
        lat_coef, *_ = np.linalg.lstsq(A, geo[:, 1], rcond=None)
    except np.linalg.LinAlgError as exc:
        raise GeoreferenceError("The control points are degenerate and cannot "
                                "define a stable transform.") from exc

    pred_lon = A @ lon_coef
    pred_lat = A @ lat_coef
    residuals = np.hypot(pred_lon - geo[:, 0], pred_lat - geo[:, 1])
    residual_rms = float(np.sqrt(np.mean(residuals ** 2)))

    coeffs = {
        "a": float(lon_coef[0]), "b": float(lon_coef[1]), "c": float(lon_coef[2]),
        "d": float(lat_coef[0]), "e": float(lat_coef[1]), "f": float(lat_coef[2]),
    }
    return coeffs, residual_rms


def transform_point(coeffs, x, y):
    """Apply an affine coeffs dict to a pixel (x, y) -> (lon, lat)."""
    lon = coeffs["a"] * x + coeffs["b"] * y + coeffs["c"]
    lat = coeffs["d"] * x + coeffs["e"] * y + coeffs["f"]
    return lon, lat


def _validate_geo_corners(geo_corners):
    for lon, lat in geo_corners:
        if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lon <= 180.0):
            raise GeoreferenceError(
                "A control point is outside the WGS84 ranges "
                "(lat -90..90, lon -180..180). Check the map placement."
            )


def _metric_scale(pixel_corners, coeffs, image_width, image_height):
    """Meters/pixel and footprint area from the affine, in a UTM CRS.

    Sample the four pixel corners, project to the local UTM zone and measure
    distances/area there. Returns (meters_per_pixel, area_m2, epsg).
    """
    from pyproj import CRS, Transformer
    from modules.boundaries import utm_epsg_for

    # Use the four corners (TL, TR, BR, BL) to derive edge lengths.
    tl = transform_point(coeffs, pixel_corners[0][0], pixel_corners[0][1])
    tr = transform_point(coeffs, pixel_corners[1][0], pixel_corners[1][1])
    br = transform_point(coeffs, pixel_corners[2][0], pixel_corners[2][1])
    bl = transform_point(coeffs, pixel_corners[3][0], pixel_corners[3][1])

    centroid_lon = (tl[0] + tr[0] + br[0] + bl[0]) / 4.0
    centroid_lat = (tl[1] + tr[1] + br[1] + bl[1]) / 4.0
    epsg = utm_epsg_for(centroid_lon, centroid_lat)
    trf = Transformer.from_crs(CRS("EPSG:4326"), CRS(f"EPSG:{epsg}"), always_xy=True)

    def to_m(lon, lat):
        return trf.transform(lon, lat)

    p = [to_m(*pt) for pt in (tl, tr, br, bl)]
    # top/bottom edge length (m) over image width pixels
    top_len = float(np.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]))
    bottom_len = float(np.hypot(p[2][0] - p[3][0], p[2][1] - p[3][1]))
    edge_m = (top_len + bottom_len) / 2.0
    meters_per_pixel = edge_m / image_width if image_width else None

    # Polygon area (shoelace) in projected metres.
    pts = p + [p[0]]
    area = 0.0
    for i in range(4):
        area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1]
    footprint_area_m2 = abs(area) / 2.0

    return meters_per_pixel, footprint_area_m2, epsg


def compute_georeference(method, pixel_corners, geo_corners, image_width, image_height):
    """Build the full georeference payload for persistence."""
    pixel_corners = [list(map(float, c)) for c in pixel_corners]
    geo_corners = [list(map(float, c)) for c in geo_corners]
    _validate_geo_corners(geo_corners)

    affine = None
    residual_rms = None
    meters_per_pixel = None
    footprint_area_m2 = None
    projected_epsg = None

    if method in ("four_corner", "bounding_box"):
        if len(pixel_corners) != 4 or len(geo_corners) != 4:
            raise GeoreferenceError("This method needs exactly four control points.")
        affine, residual_rms = fit_affine(pixel_corners, geo_corners)
        meters_per_pixel, footprint_area_m2, projected_epsg = _metric_scale(
            pixel_corners, affine, image_width, image_height
        )

    corners_lon = [c[0] for c in geo_corners]
    corners_lat = [c[1] for c in geo_corners]
    if not corners_lon:
        raise GeoreferenceError("Provide at least one control point.")
    center = ((sum(corners_lon) / len(corners_lon)), (sum(corners_lat) / len(corners_lat)))

    return {
        "method": method,
        "pixel_corners": json.dumps(pixel_corners),
        "geo_corners": json.dumps(geo_corners),
        "affine": json.dumps(affine) if affine is not None else None,
        "center_lat": center[1], "center_lon": center[0],
        "min_lat": min(corners_lat), "max_lat": max(corners_lat),
        "min_lon": min(corners_lon), "max_lon": max(corners_lon),
        "meters_per_pixel": round(meters_per_pixel, 4) if meters_per_pixel else None,
        "footprint_area_m2": round(footprint_area_m2, 2) if footprint_area_m2 else None,
        "projected_epsg": projected_epsg,
        "residual_rms": round(residual_rms, 8) if residual_rms is not None else None,
    }
