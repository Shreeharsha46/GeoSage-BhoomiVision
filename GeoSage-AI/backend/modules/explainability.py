"""
GeoSage AI - Explainable AI / AI Assistant Module (Module 12)

Provides deterministic, retrieval-based answers about stored analysis results.
Uses only real database values - no LLM, no invented numbers.
"""
from typing import Dict, Any, List, Optional
from datetime import datetime
import json
from sqlalchemy.orm import Session

from database.models import (
    AnalysisResult, DetectedRegion, ReviewRecord, 
    LandParcel, LandImage, LandUseObservation, User
)


class ExplainabilityEngine:
    """
    Deterministic, retrieval-based AI assistant for GeoSage.
    
    Answers questions about stored analysis results using ONLY real database values.
    Never invents measurements, confidence, coordinates, or legal findings.
    If information is unavailable, responds clearly that it was not calculated.
    """
    
    def __init__(self, db: Session):
        self.db = db
    
    def answer(self, question: str, analysis_id: Optional[int] = None) -> Dict[str, Any]:
        """
        Answer a question about analysis results.
        
        Args:
            question: Natural language question
            analysis_id: Optional specific analysis ID (uses most recent if None)
        
        Returns:
            Dict with 'answer', 'confidence' (always 1.0 for deterministic), 'sources'
        """
        # Determine which analysis to query
        if analysis_id is None:
            # Use most recent analysis for the current user
            # In a real app, this would be user-scoped
            analysis = self.db.query(AnalysisResult).order_by(AnalysisResult.analysis_date.desc()).first()
        else:
            analysis = self.db.query(AnalysisResult).filter(AnalysisResult.id == analysis_id).first()
        
        if not analysis:
            return {
                "answer": "No analysis found. Please run an analysis first.",
                "confidence": 0.0,
                "sources": []
            }
        
        # Route to appropriate handler based on question
        question_lower = question.lower()
        
        if any(kw in question_lower for kw in ['change', 'percentage', 'how much', 'detected']):
            return self._answer_change_detected(analysis)
        
        elif any(kw in question_lower for kw in ['why', 'flagged', 'reason', 'explanation']):
            return self._answer_why_flagged(analysis, question)
        
        elif any(kw in question_lower for kw in ['boundary', 'mismatch', 'iou', 'encroachment']):
            return self._answer_boundary_mismatch(analysis)
        
        elif any(kw in question_lower for kw in ['land.use', 'landuse', 'land use', 'transition', 'vegetation', 'crop', 'built']):
            return self._answer_land_use(analysis)
        
        elif any(kw in question_lower for kw in ['summarize', 'summary', 'overview', 'tell me about']):
            return self._answer_summary(analysis)
        
        elif any(kw in question_lower for kw in ['verified', 'legal', 'legal boundary', 'legal finding', 'certified']):
            return self._answer_verification(analysis)
        
        else:
            return {
                "answer": (
                    "I can answer questions about: change percentage, why regions were flagged, "
                    "boundary mismatch, land-use transitions, analysis summary, and verification status. "
                    "Please rephrase your question."
                ),
                "confidence": 0.0,
                "sources": [f"Analysis #{analysis.id}"]
            }
    
    def _answer_change_detected(self, analysis: AnalysisResult) -> Dict[str, Any]:
        """Answer 'What changes were detected?' or 'What is the change percentage?'"""
        if analysis.change_percentage is None:
            return {
                "answer": "No change measurement exists for this analysis (registration may have failed).",
                "confidence": 1.0,
                "sources": [f"Analysis #{analysis.id}"]
            }
        
        return {
            "answer": (
                f"The analysis detected a visual change of {analysis.change_percentage:.2f}% of the "
                f"valid comparison area ({analysis.result_summary_json and json.loads(analysis.result_summary_json).get('changed_pixels', 'N/A')}"
                f" pixels out of {json.loads(analysis.result_summary_json).get('valid_pixels', 'N/A')} pixels). "
                f"{analysis.result_summary_json and json.loads(analysis.result_summary_json).get('detected_regions', 0)} region(s) were flagged."
            ),
            "confidence": 1.0,
            "sources": [f"Analysis #{analysis.id}"]
        }
    
    def _answer_why_flagged(self, analysis: AnalysisResult, question: str) -> Dict[str, Any]:
        """Answer 'Why was region X flagged?' or 'Why was this area flagged?'"""
        import re
        region_match = re.search(r'region\s+(\d+)', question.lower())
        region_idx = int(region_match.group(1)) - 1 if region_match else 0
        
        regions = self.db.query(DetectedRegion).filter(
            DetectedRegion.analysis_id == analysis.id
        ).order_by(DetectedRegion.id).all()
        
        if not regions:
            return {
                "answer": "No regions were detected in this analysis.",
                "confidence": 1.0,
                "sources": [f"Analysis #{analysis.id}"]
            }
        
        if region_idx >= len(regions):
            return {
                "answer": f"Region {region_idx + 1} not found. This analysis has {len(regions)} region(s).",
                "confidence": 1.0,
                "sources": [f"Analysis #{analysis.id}"]
            }
        
        region = regions[region_idx]
        explanation = region.explanation_json or "No explanation stored for this region."
        
        return {
            "answer": explanation,
            "confidence": 1.0,
            "sources": [f"Analysis #{analysis.id}", f"Region #{region.id}"]
        }
    
    def _answer_boundary_mismatch(self, analysis: AnalysisResult) -> Dict[str, Any]:
        """Answer 'What is the boundary mismatch?' or 'What is the IoU?'"""
        if not analysis.boundary_summary:
            return {
                "answer": "No boundary comparison has been performed for this analysis.",
                "confidence": 1.0,
                "sources": [f"Analysis #{analysis.id}"]
            }
        
        boundary = json.loads(analysis.boundary_summary)
        iou = boundary.get('iou')
        priority = boundary.get('priority', 'unknown')
        
        return {
            "answer": (
                f"The boundary mismatch has an IoU (Intersection over Union) of {iou:.3f}; "
                f"screening priority: {priority}. "
                f"The candidate boundary extends {boundary.get('outside_share', 0)*100:.1f}% "
                f"outside the recorded boundary, and {boundary.get('missing_share', 0)*100:.1f}% "
                f"of the recorded area is missing from the candidate."
            ),
            "confidence": 1.0,
            "sources": [f"Analysis #{analysis.id}", "Boundary comparison"]
        }
    
    def _answer_land_use(self, analysis: AnalysisResult) -> Dict[str, Any]:
        """Answer 'What land-use changes were observed?'"""
        land_use = self.db.query(LandUseObservation).filter(
            LandUseObservation.analysis_id == analysis.id
        ).all()
        
        if not land_use:
            return {
                "answer": "No land-use observations were stored for this analysis.",
                "confidence": 1.0,
                "sources": [f"Analysis #{analysis.id}"]
            }
        
        transitions = []
        for obs in land_use:
            direction = "increase" if obs.delta_proportion > 0 else "decrease"
            transitions.append(
                f"{obs.category}: {obs.old_proportion*100:.1f}% → {obs.new_proportion*100:.1f}% "
                f"({obs.delta_proportion*100:+.1f}% {direction})"
            )
        
        return {
            "answer": "Land-use transitions observed: " + "; ".join(transitions) + ".",
            "confidence": 1.0,
            "sources": [f"Analysis #{analysis.id}", "Land-use observations"]
        }
    
    def _answer_summary(self, analysis: AnalysisResult) -> Dict[str, Any]:
        """Answer 'Summarize this analysis'"""
        regions = self.db.query(DetectedRegion).filter(
            DetectedRegion.analysis_id == analysis.id
        ).all()
        
        review = self.db.query(ReviewRecord).filter(
            ReviewRecord.analysis_id == analysis.id
        ).order_by(ReviewRecord.reviewed_at.desc()).first()
        
        change_pct = analysis.change_percentage if analysis.change_percentage is not None else "unknown"
        priority = analysis.review_priority or "unknown"
        
        return {
            "answer": (
                f"Analysis #{analysis.id} for parcel '{analysis.parcel.parcel_name if analysis.parcel else 'N/A'}': "
                f"detected a {change_pct}% visual change with {len(regions)} region(s) flagged. "
                f"Review priority: {priority}. "
                f"Verification status: {review.review_status if review else 'pending'}."
            ),
            "confidence": 1.0,
            "sources": [f"Analysis #{analysis.id}", f"{len(regions)} regions", "Review record" if review else "No review"]
        }
    
    def _answer_verification(self, analysis: AnalysisResult) -> Dict[str, Any]:
        """Answer 'Is this result legally verified?'"""
        review = self.db.query(ReviewRecord).filter(
            ReviewRecord.analysis_id == analysis.id
        ).order_by(ReviewRecord.reviewed_at.desc()).first()
        
        if not review:
            return {
                "answer": (
                    "No verification record exists for this analysis. "
                    "AI findings are preliminary screening aids and are NOT legally verified."
                ),
                "confidence": 1.0,
                "sources": [f"Analysis #{analysis.id}"]
            }
        
        return {
            "answer": (
                f"This analysis has a human verification record: {review.review_status} "
                f"(by {review.reviewer.name if review.reviewer else 'unknown'} on "
                f"{review.reviewed_at.strftime('%Y-%m-%d %H:%M') if review.reviewed_at else 'unknown date'}). "
                "However, this decision is a human review of the AI findings and does NOT "
                "establish a legally certified land boundary. Further legal confirmation "
                "may be required from official land authorities or surveyors."
            ),
            "confidence": 1.0,
            "sources": [f"Analysis #{analysis.id}", f"Review by {review.reviewer.name if review.reviewer else 'unknown'}"]
        }


# Convenience function for API endpoint
def answer_question(db: Session, question: str, analysis_id: Optional[int] = None) -> Dict[str, Any]:
    """API entry point for the AI assistant."""
    engine = ExplainabilityEngine(db)
    return engine.answer(question, analysis_id)


# Module exports
__all__ = ['ExplainabilityEngine', 'answer_question']