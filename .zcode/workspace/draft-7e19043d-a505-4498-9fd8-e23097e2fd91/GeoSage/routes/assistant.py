"""
Assistant blueprint (Stage 7.2): offline retrieval-based assistant.

Answers questions about stored analysis records.
"""
from flask import Blueprint, jsonify, render_template, request
from flask_login import login_required
import json

from database.db import db
from database.models import (AnalysisResult, DetectedRegion, ReviewRecord,
                             LandUseObservation)
from modules.assistant import answer_question
from routes.helpers import get_analysis_or_denied, scope_parcels
from database.models import LandParcel

assistant_bp = Blueprint("assistant", __name__, url_prefix="/assistant")

@assistant_bp.route("/")
@login_required
def index():
    parcels = scope_parcels(db.session.query(LandParcel)).order_by(
        LandParcel.parcel_name).all()
    analyses = (db.session.query(AnalysisResult)
                .filter(AnalysisResult.parcel_id.in_([p.id for p in parcels]))
                .order_by(AnalysisResult.analysis_date.desc()).all()
                if parcels else [])
    return render_template("assistant/index.html", analyses=analyses)

@assistant_bp.route("/ask", methods=["POST"])
@login_required
def ask():
    analysis_id = request.form.get("analysis_id", type=int)
    question = request.form.get("question", "")
    if not analysis_id:
        return jsonify(answer="Please select an analysis.")
    
    analysis = get_analysis_or_denied(analysis_id)
    
    metadata = {}
    try:
        metadata = json.loads(analysis.processing_metadata or "{}")
    except json.JSONDecodeError:
        pass
    change_stats = metadata.get("change", {})
    landuse_meta = metadata.get("landuse", {})

    # Assemble the record
    review = db.session.query(ReviewRecord).filter_by(analysis_id=analysis.id).order_by(ReviewRecord.id.desc()).first()
    landuse = db.session.query(LandUseObservation).filter_by(analysis_id=analysis.id).all()
    regions = db.session.query(DetectedRegion).filter_by(analysis_id=analysis.id).order_by(DetectedRegion.id).all()
    
    # Use metadata landuse if available, otherwise fall back to DB
    landuse_transitions = landuse_meta.get("transitions", [])
    if not landuse_transitions:
        landuse_transitions = [{"label": o.category, "old": o.old_proportion, "new": o.new_proportion, "delta": o.delta_proportion} for o in landuse]

    record = {
        "analysis_id": analysis.id,
        "change_percentage": analysis.change_percentage,
        "changed_pixels": change_stats.get("changed_pixels"),
        "valid_pixels": change_stats.get("valid_pixels"),
        "review_status": review.review_status if review else None,
        "regions": [{
            "index": i + 1,
            "pixel_area": r.pixel_area,
            "priority": r.priority,
            "explanation": r.explanation,
        } for i, r in enumerate(regions)],
        "boundary_summary": json.loads(analysis.boundary_summary or "null"),
        "landuse": {
            "transitions": landuse_transitions
        },
        "priority": {"label": analysis.review_priority}
    }
    
    answer = answer_question(record, question)
    return jsonify(answer=answer)
