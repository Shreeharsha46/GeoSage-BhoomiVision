"""
Georeferencing & GIS Overview blueprint.

Allows analysts to tie uploaded photos/satellite images to real-world
WGS84 coordinates using control points (four-corner affine fit, bounding box,
or center point) and view an interactive GIS dashboard of all georeferenced
parcels and image footprints.
"""
import json
from pathlib import Path

from flask import (Blueprint, abort, current_app, flash, jsonify, redirect,
                   render_template, request, url_for)
from flask_login import current_user, login_required

from config import BASE_DIR
from database.db import db
from database.models import ImageGeoreference, LandImage, LandParcel
from modules.georeference import GeoreferenceError, compute_georeference
from routes.helpers import get_parcel_or_denied, scope_parcels

georef_bp = Blueprint("georef", __name__, url_prefix="/georef")


@georef_bp.route("/")
@login_required
def index():
    """GIS overview dashboard with all georeferenced parcels & image footprints."""
    parcels = scope_parcels(db.session.query(LandParcel)).order_by(
        LandParcel.parcel_name).all()
    parcel_ids = [p.id for p in parcels]
    georefs = (db.session.query(ImageGeoreference)
               .filter(ImageGeoreference.parcel_id.in_(parcel_ids) if parcel_ids else db.false())
               .order_by(ImageGeoreference.id.desc()).all())
    return render_template("georef/index.html", parcels=parcels, georefs=georefs)


@georef_bp.route("/api/overview")
@login_required
def api_overview():
    """GeoJSON FeatureCollection for the GIS overview map."""
    parcels = scope_parcels(db.session.query(LandParcel)).all()
    parcel_ids = [p.id for p in parcels]
    georefs = (db.session.query(ImageGeoreference)
               .filter(ImageGeoreference.parcel_id.in_(parcel_ids) if parcel_ids else db.false())
               .all())

    features = []
    for g in georefs:
        # Build bounding box polygon if bounds exist
        poly_coords = []
        if g.min_lon is not None and g.max_lon is not None:
            poly_coords = [
                [g.min_lon, g.min_lat],
                [g.max_lon, g.min_lat],
                [g.max_lon, g.max_lat],
                [g.min_lon, g.max_lat],
                [g.min_lon, g.min_lat],
            ]
        # Four geographic corners (TL, TR, BR, BL) so the front-end can draw
        # a matching image overlay, not just a bounding box.
        geo_corners = json.loads(g.geo_corners or "[]")
        corners = None
        if len(geo_corners) == 4:
            corners = [
                [c[1], c[0]] for c in geo_corners  # Leaflet uses [lat, lon]
            ]
        # Image URL (only for the single latest georef per image to keep the map light).
        image_url = url_for("media.serve_image", image_id=g.image_id)
        features.append({
            "type": "Feature",
            "geometry": {
                "type": "Polygon" if poly_coords else "Point",
                "coordinates": [poly_coords] if poly_coords else [g.center_lon, g.center_lat],
            },
            "properties": {
                "georef_id": g.id,
                "parcel_id": g.parcel_id,
                "parcel_name": g.parcel.parcel_name,
                "image_id": g.image_id,
                "image_url": image_url,
                "corners": corners,  # 4x [lat, lon] for L.imageOverlay, or None
                "method": g.method,
                "meters_per_pixel": g.meters_per_pixel,
                "footprint_area_m2": g.footprint_area_m2,
                "residual_rms": g.residual_rms,
            },
        })
    return jsonify({"type": "FeatureCollection", "features": features})


@georef_bp.route("/image/<int:image_id>", methods=["GET", "POST"])
@login_required
def georef_image(image_id):
    """Interactive georeferencing workspace for one uploaded image."""
    image = db.session.get(LandImage, image_id)
    if image is None:
        abort(404)
    parcel = get_parcel_or_denied(image.parcel_id)

    if request.method == "POST":
        method = request.form.get("method") or "four_corner"
        try:
            pixel_corners = json.loads(request.form.get("pixel_corners") or "[]")
            geo_corners = json.loads(request.form.get("geo_corners") or "[]")

            # Get image pixel dimensions
            from PIL import Image as PILImage
            img_path = BASE_DIR / image.image_path
            with PILImage.open(img_path) as im:
                w, h = im.size

            payload = compute_georeference(method, pixel_corners, geo_corners, w, h)

            # Remove existing georef for this image if any
            existing = db.session.query(ImageGeoreference).filter_by(image_id=image.id).first()
            if existing:
                db.session.delete(existing)

            georef = ImageGeoreference(
                image_id=image.id, parcel_id=parcel.id, **payload
            )
            db.session.add(georef)

            # If parcel lacks location, auto-set it to the georeference center
            if not parcel.is_georeferenced and payload.get("center_lat"):
                parcel.latitude = payload["center_lat"]
                parcel.longitude = payload["center_lon"]
                parcel.coordinate_reference_system = f"EPSG:{payload.get('projected_epsg') or 4326}"

            db.session.commit()
            flash("Image successfully georeferenced and tied to WGS84 space.", "success")
            return redirect(url_for("georef.georef_image", image_id=image.id))
        except (GeoreferenceError, json.JSONDecodeError, ValueError) as exc:
            db.session.rollback()
            flash(f"Georeferencing failed: {exc}", "danger")

    georef = db.session.query(ImageGeoreference).filter_by(image_id=image.id).first()
    return render_template("georef/parcel.html", parcel=parcel, image=image, georef=georef)
