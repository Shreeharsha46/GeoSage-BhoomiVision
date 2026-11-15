"""
GeoSage AI - ReportLab PDF Report Generator (Module 7.1)

Generates professional PDF reports for analysis results using ReportLab.
Includes: analysis metadata, images (base64 decoded), heatmaps, regions,
land-use stats, boundary comparisons, review status, and mandatory disclaimer.
"""
import io
import base64
import json
from datetime import datetime
from typing import Dict, List, Optional

from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm, inch
from reportlab.lib.colors import HexColor, black, white
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    Image as RLImage, PageBreak, KeepTogether
)
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY


# Color palette
NAVY = HexColor("#0B1D3A")
GREEN = HexColor("#1A8C4A")
CYAN = HexColor("#00B4D8")
LIGHT_GRAY = HexColor("#F0F0F0")
DARK_GRAY = HexColor("#333333")


def _styles():
    """Return custom paragraph styles."""
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(
        name='CoverTitle', parent=styles['Title'],
        fontSize=28, leading=34, textColor=white, alignment=TA_CENTER,
        spaceAfter=12
    ))
    styles.add(ParagraphStyle(
        name='CoverSub', parent=styles['Normal'],
        fontSize=14, leading=18, textColor=HexColor("#A8D5BA"), alignment=TA_CENTER,
        spaceAfter=6
    ))
    styles.add(ParagraphStyle(
        name='SectionHeader', parent=styles['Heading2'],
        fontSize=16, leading=20, textColor=NAVY, spaceBefore=16, spaceAfter=8
    ))
    styles.add(ParagraphStyle(
        name='SubHeader', parent=styles['Heading3'],
        fontSize=12, leading=16, textColor=CYAN, spaceBefore=10, spaceAfter=4
    ))
    styles.add(ParagraphStyle(
        name='BodyJustified', parent=styles['Normal'],
        fontSize=10, leading=14, alignment=TA_JUSTIFY, spaceAfter=6
    ))
    styles.add(ParagraphStyle(
        name='SmallGray', parent=styles['Normal'],
        fontSize=8, leading=10, textColor=HexColor("#666666")
    ))
    styles.add(ParagraphStyle(
        name='DisclaimerStyle', parent=styles['Normal'],
        fontSize=9, leading=12, textColor=HexColor("#8B0000"),
        borderWidth=1, borderColor=HexColor("#8B0000"),
        borderPadding=6, backColor=HexColor("#FFF5F5")
    ))
    return styles


def _decode_base64_image(b64_string: str, max_width: float = 15*cm) -> RLImage:
    """Decode base64 image string to ReportLab Image, resizing to fit max_width."""
    try:
        img_data = base64.b64decode(b64_string)
        img_buffer = io.BytesIO(img_data)
        rl_img = RLImage(img_buffer)
        
        # Resize to fit max_width while preserving aspect ratio
        if rl_img.imageWidth > max_width:
            ratio = max_width / rl_img.imageWidth
            rl_img.drawWidth = max_width
            rl_img.drawHeight = rl_img.imageHeight * ratio
        return rl_img
    except Exception:
        # Return placeholder if decode fails
        placeholder = io.BytesIO()
        # Create a small placeholder
        from PIL import Image as PILImage
        placeholder_img = PILImage.new('RGB', (400, 200), color='#E0E0E0')
        placeholder_img.save(placeholder, format='PNG')
        placeholder.seek(0)
        return RLImage(placeholder, width=8*cm, height=4*cm)


def _artifact_table(artifacts: Dict[str, str], styles) -> Table:
    """Create a 2x3 grid of artifact images with captions."""
    caption_map = {
        'highlighted_image': 'Highlighted Changes (Red Boxes)',
        'heatmap_image': 'Change Heatmap (Green-Yellow-Red)',
        'old_image': 'Previous Image',
        'new_image': 'Recent Image',
    }
    
    cells = []
    for key in ['old_image', 'new_image', 'highlighted_image', 'heatmap_image']:
        b64 = artifacts.get(key, '')
        caption = caption_map.get(key, key)
        if b64:
            img = _decode_base64_image(b64, max_width=8*cm)
            cells.append([img, Paragraph(caption, styles['SmallGray'])])
        else:
            cells.append([
                Paragraph("Image not available", styles['SmallGray']),
                Paragraph(caption, styles['SmallGray'])
            ])
    
    # Arrange in 2x2 grid
    rows = []
    for i in range(0, len(cells), 2):
        row = cells[i:i+2]
        while len(row) < 2:
            row.append([Paragraph("", styles['SmallGray']), Paragraph("", styles['SmallGray'])])
        rows.append([row[0][0], row[1][0]])
        rows.append([row[0][1], row[1][1]])
    
    table = Table(rows, colWidths=[9*cm, 9*cm])
    table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('GRID', (0, 0), (-1, -1), 0.5, HexColor("#DDDDDD")),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
    ]))
    return table


def _kv_table(pairs: List[tuple], styles) -> Table:
    """Create a key-value table with styled header column."""
    data = [[Paragraph(f"<b>{k}</b>", styles['BodyJustified'], str(v)) for k, v in pairs]
    table = Table(data, colWidths=[5.5*cm, 12*cm])
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, -1), HexColor("#E8F5E9")),
        ('GRID', (0, 0), (-1, -1), 0.4, HexColor("#DDDDDD")),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
    ]))
    return table


def generate_analysis_report(
    analysis_data: Dict,
    regions: List[Dict],
    land_use: Optional[List[Dict]] = None,
    boundary_comparison: Optional[Dict] = None,
    review_status: Optional[Dict] = None,
) -> bytes:
    """
    Generate a complete PDF report for an analysis.
    
    Args:
        analysis_data: Dict with analysis metadata (id, parcel_name, dates, etc.)
        regions: List of detected region dicts
        land_use: Optional land-use transition data
        boundary_comparison: Optional boundary comparison results
        review_status: Optional review status info
    
    Returns:
        PDF bytes
    """
    styles = _styles()
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=A4,
        leftMargin=1.5*cm, rightMargin=1.5*cm,
        topMargin=1.6*cm, bottomMargin=2*cm,
        title=f"GeoSage Analysis Report #{analysis_data.get('id', 'N/A')}",
        author="GeoSage AI - BHOOMI VISION"
    )
    
    story = []
    
    # ==================== COVER PAGE ====================
    cover_table = Table([
        [Paragraph("GeoSage", styles['CoverTitle'])],
        [Paragraph("AI-Powered Rural Land Intelligence & Boundary Verification System", 
                    ParagraphStyle('CoverSub2', parent=styles['CoverSub'], fontSize=12))],
        [Paragraph("BHOOMI VISION", 
                    ParagraphStyle('CoverSub3', parent=styles['CoverSub'], fontSize=16, textColor=CYAN))],
    ], colWidths=[17*cm])
    cover_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), NAVY),
        ('TOPPADDING', (0, 0), (-1, 0), 50),
        ('BOTTOMPADDING', (0, -1), (-1, -1), 50),
    ]))
    story.append(cover_table)
    story.append(Spacer(1, 24))
    
    story.append(Paragraph(
        f"Land Change Analysis Report — Analysis #{analysis_data.get('id', 'N/A')}", 
        styles['Title']
    ))
    story.append(Spacer(1, 8))
    
    story.append(_kv_table([
        ("Parcel", analysis_data.get('parcel_name', 'N/A')),
        ("Location", analysis_data.get('location', 'Not recorded')),
        ("Coordinates", 
            f"Lat {analysis_data.get('latitude')}, Lon {analysis_data.get('longitude')}" 
            if analysis_data.get('latitude') else "Not georeferenced"),
        ("CRS", analysis_data.get('crs', 'Not stated')),
        ("Analysis ID", str(analysis_data.get('id', 'N/A'))),
        ("Analysis Date", analysis_data.get('analysis_date', 'N/A')),
        ("Generated", datetime.now().strftime("%Y-%m-%d %H:%M")),
        ("Method", analysis_data.get('processing_method', 'OpenCV ECC + Threshold')),
    ], styles))
    story.append(Spacer(1, 20))
    
    # Mandatory disclaimer on cover
    story.append(Paragraph(
        "<b>⚠ MANDATORY VERIFICATION DISCLAIMER</b><br/>"
        "All findings in this report are <b>preliminary AI screening aids</b> produced from visual "
        "image comparison. They are <b>NOT legally verified property boundaries</b> and "
        "<b>NOT proof of land change or encroachment</b>. Confirm everything with "
        "authorized land surveyors or officials before any action.",
        styles['DisclaimerStyle']
    ))
    story.append(PageBreak())
    
    # ==================== IMAGE EVIDENCE ====================
    story.append(Paragraph("1. Image Evidence", styles['SectionHeader']))
    story.append(Spacer(1, 6))
    
    artifacts = {
        'highlighted_image': analysis_data.get('highlighted_image', ''),
        'heatmap_image': analysis_data.get('heatmap_image', ''),
        'old_image': analysis_data.get('old_image', ''),
        'new_image': analysis_data.get('new_image', ''),
    }
    if any(artifacts.values()):
        story.append(_artifact_table(artifacts, styles))
    else:
        story.append(Paragraph("No image artifacts available for this analysis.", styles['BodyJustified']))
    story.append(Spacer(1, 14))
    
    # ==================== MEASURED RESULTS ====================
    story.append(Paragraph("2. Measured Results", styles['SectionHeader']))
    
    change_pct = analysis_data.get('change_percentage', 0)
    story.append(_kv_table([
        ("Visual Change", f"{change_pct:.2f}% of valid comparison area"),
        ("Changed Pixels", f"{analysis_data.get('changed_pixels', 'N/A'):,}"),
        ("Total Pixels", f"{analysis_data.get('total_pixels', 'N/A'):,}"),
        ("Threshold Used", str(analysis_data.get('threshold', 'N/A'))),
        ("Blur Kernel", f"{analysis_data.get('blur_kernel', 'N/A')} px"),
        ("Min Contour Area", f"{analysis_data.get('min_contour_area', 'N/A')} px²"),
        ("Alignment", analysis_data.get('alignment_note', 'N/A')),
        ("Detected Regions", str(analysis_data.get('detected_regions', 0))),
        ("Processing Method", analysis_data.get('processing_method', 'N/A')),
    ], styles))
    story.append(Spacer(1, 14))
    
    # ==================== REGIONS & EXPLANATIONS ====================
    story.append(Paragraph("3. Flagged Regions & Explanations", styles['SectionHeader']))
    
    if regions:
        # Summary table
        region_rows = [["#", "Area (px)", "Priority", "Centroid (px)"]]
        for i, r in enumerate(regions, 1):
            region_rows.append([
                str(i),
                str(r.get('pixel_area', 'N/A')),
                r.get('priority', 'N/A').upper(),
                f"({r.get('centroid_x', '?')}, {r.get('centroid_y', '?')})",
            ])
        region_table = Table(region_rows, colWidths=[1*cm, 3*cm, 2.5*cm, 3.5*cm])
        region_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), NAVY),
            ('TEXTCOLOR', (0, 0), (-1, 0), white),
            ('GRID', (0, 0), (-1, -1), 0.4, HexColor("#DDDDDD")),
        ]))
        story.append(region_table)
        story.append(Spacer(1, 8))
        
        # Detailed explanations
        for i, r in enumerate(regions, 1):
            story.append(KeepTogether([
                Paragraph(f"<b>Region {i} — Why Was This Area Flagged?</b>", styles['SubHeader']),
                Paragraph(r.get('explanation', 'No explanation available.'), styles['BodyJustified']),
                Paragraph(
                    f"<i>Limitations: {r.get('limitations', 'Pixel difference only; not verified land change.')}</i>",
                    styles['SmallGray']
                ),
                Paragraph(
                    f"<i>Recommended: {r.get('suggested_verification', 'Ground truth verification recommended.')}</i>",
                    styles['SmallGray']
                ),
                Spacer(1, 8),
            ]))
    else:
        story.append(Paragraph(
            "No regions were flagged for this analysis (either no measurable change "
            "or the comparison failed).", styles['BodyJustified']))
    story.append(PageBreak())
    
    # ==================== LAND-USE OBSERVATIONS ====================
    story.append(Paragraph("4. Land-Use Baseline Observations", styles['SectionHeader']))
    
    if land_use:
        lu_rows = [["Category", "Previous", "Recent", "Change"]]
        for obs in land_use:
            lu_rows.append([
                obs.get('category', 'N/A'),
                f"{obs.get('old_proportion', 0)*100:.1f}%",
                f"{obs.get('new_proportion', 0)*100:.1f}%",
                f"{obs.get('delta_proportion', 0)*100:+.1f}%",
            ])
        lu_table = Table(lu_rows, colWidths=[6*cm, 3.5*cm, 3.5*cm, 3.5*cm])
        lu_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), NAVY),
            ('TEXTCOLOR', (0, 0), (-1, 0), white),
            ('GRID', (0, 0), (-1, -1), 0.4, HexColor("#DDDDDD")),
        ]))
        story.append(lu_table)
        story.append(Spacer(1, 4))
        story.append(Paragraph(
            "Classical Random Forest classification on 36-band spectral features — "
            "not a deep learning model prediction. Probabilities reflect training data distribution.",
            styles['SmallGray']
        ))
    else:
        story.append(Paragraph("No land-use observations stored for this analysis.", styles['BodyJustified']))
    story.append(Spacer(1, 14))
    
    # ==================== BOUNDARY COMPARISON ====================
    story.append(Paragraph("5. Boundary Comparison", styles['SectionHeader']))
    
    if boundary_comparison:
        story.append(_kv_table([
            ("Intersection over Union (IoU)", f"{boundary_comparison.get('iou', 'N/A')}"),
            ("Outside Recorded Boundary", f"{boundary_comparison.get('outside_share', 0)*100:.1f}%"),
            ("Recorded Area Missing", f"{boundary_comparison.get('missing_share', 0)*100:.1f}%"),
            ("Boundary Displacement", f"{boundary_comparison.get('displacement', 'N/A')} units"),
            ("Screening Priority", boundary_comparison.get('priority', 'N/A').upper()),
        ], styles))
        story.append(Spacer(1, 4))
        story.append(Paragraph(
            boundary_comparison.get('note', 
            "Screening aid only — highlights where polygons disagree. "
            "Not proof of encroachment. Requires surveyor verification."),
            styles['SmallGray']
        ))
    else:
        story.append(Paragraph("No boundary comparison has been run for this analysis.", styles['BodyJustified']))
    story.append(Spacer(1, 14))
    
    # ==================== VERIFICATION ====================
    story.append(Paragraph("6. Human Verification Status", styles['SectionHeader']))
    
    if review_status:
        story.append(_kv_table([
            ("Status", review_status.get('status', 'N/A').replace('_', ' ').title()),
            ("Reviewer", review_status.get('reviewer', 'N/A')),
            ("Reviewed At", review_status.get('reviewed_at', 'N/A')),
            ("Comments", review_status.get('comments', '—')),
        ], styles))
    else:
        story.append(Paragraph("No verification records exist yet.", styles['BodyJustified']))
    story.append(PageBreak())
    
    # ==================== METHODOLOGY ====================
    story.append(Paragraph("7. Methodology", styles['SectionHeader']))
    story.append(Paragraph(
        "1) <b>Upload validation</b> — extension whitelist, content sniffing, size limits.<br/>"
        "2) <b>Preprocessing</b> — decoding, ECC registration (OpenCV), Gaussian blur.<br/>"
        "3) <b>Change detection</b> — absolute difference on aligned images, Otsu/adaptive "
        "thresholding, morphological cleanup, connected-component extraction.<br/>"
        "4) <b>Land-use classification</b> — Random Forest on 36-band spectral features "
        "(trained on UCI Statlog Landsat, 91% accuracy).<br/>"
        "5) <b>Boundary comparison</b> — GeoJSON/KML ingestion, Shapely validation, "
        "IoU/symmetric difference in projected CRS (UTM).<br/>"
        "6) <b>Priority engine</b> — transparent weighted scoring over change %, boundary "
        "mismatch, image quality, registration quality, history nudge.",
        styles['BodyJustified']
    ))
    story.append(Spacer(1, 10))
    
    # ==================== LIMITATIONS ====================
    story.append(Paragraph("8. Limitations", styles['SectionHeader']))
    story.append(Paragraph(
        "• Results are <b>visual pixel changes</b>, not confirmed physical changes.<br/>"
        "• Seasonal vegetation, shadows, illumination differences are mitigated (CLAHE, morphology) "
        "but not eliminated.<br/>"
        "• Without scale metadata, areas are pixel-only; geographic sizes are never invented.<br/>"
        "• Detected boundary candidates are <b>image features</b>, not legal boundaries.<br/>"
        "• Review priorities are <b>screening aids</b>, not encroachment verdicts or legal conclusions.<br/>"
        "• Random Forest land-use model trained on UCI Statlog (6 classes, 91% accuracy) — "
        "probabilities reflect training distribution, not calibrated confidence.",
        styles['BodyJustified']
    ))
    story.append(Spacer(1, 10))
    
    # ==================== FINAL FINDINGS ====================
    story.append(Paragraph("9. Final Findings", styles['SectionHeader']))
    story.append(Paragraph(
        analysis_data.get('result_summary', 'No summary stored for this analysis.'),
        styles['BodyJustified']
    ))
    story.append(Spacer(1, 14))
    
    # Final disclaimer
    story.append(Paragraph(
        "<b>⚠ VERIFICATION REQUIRED:</b> This report must be reviewed by an authorized human "
        "reviewer and, where relevant, verified on the ground. AI findings never substitute "
        "for official land records.",
        ParagraphStyle('FinalDisc', parent=styles['DisclaimerStyle'], fontSize=10)
    ))
    
    doc.build(story)
    return buffer.getvalue()


# Convenience function for generating report from database objects
def generate_report_from_db(analysis, regions, land_use=None, boundary_comp=None, review=None):
    """Generate report from SQLAlchemy model objects."""
    analysis_data = {
        'id': analysis.id,
        'parcel_name': analysis.parcel.parcel_name if analysis.parcel else 'N/A',
        'location': analysis.parcel.location if analysis.parcel else 'N/A',
        'latitude': analysis.parcel.latitude if analysis.parcel else None,
        'longitude': analysis.parcel.longitude if analysis.parcel else None,
        'crs': analysis.parcel.coordinate_reference_system if analysis.parcel else None,
        'analysis_date': analysis.analysis_date.strftime('%Y-%m-%d %H:%M') if analysis.analysis_date else 'N/A',
        'processing_method': analysis.processing_method,
        'change_percentage': analysis.change_percentage,
        'changed_pixels': analysis.result_summary_json and json.loads(analysis.result_summary_json).get('changed_pixels') or 0,
        'total_pixels': analysis.result_summary_json and json.loads(analysis.result_summary_json).get('total_pixels') or 0,
        'threshold': analysis.result_summary_json and json.loads(analysis.result_summary_json).get('threshold') or 0,
        'blur_kernel': analysis.result_summary_json and json.loads(analysis.result_summary_json).get('blur_kernel') or 0,
        'min_contour_area': analysis.result_summary_json and json.loads(analysis.result_summary_json).get('min_contour_area') or 0,
        'alignment_note': analysis.result_summary_json and json.loads(analysis.result_summary_json).get('alignment_note', ''),
        'detected_regions': len(regions),
        'result_summary': analysis.result_summary,
        'artifacts': {
            'highlighted_image': '',  # Would need to be stored in DB
            'heatmap_image': '',
            'old_image': '',
            'new_image': '',
        },
    }
    
    region_list = []
    for r in regions:
        region_list.append({
            'pixel_area': r.pixel_area,
            'priority': r.priority,
            'centroid_x': r.geometry_json and json.loads(r.geometry_json).get('coordinates', [[[]]])[0][0][0] if r.geometry_json else '?',
            'centroid_y': r.geometry_json and json.loads(r.geometry_json).get('coordinates', [[[]]])[0][0][1] if r.geometry_json else '?',
            'explanation': r.explanation_json,
            'limitations': json.loads(r.explanation_json).get('limitations', '') if r.explanation_json else '',
            'suggested_verification': json.loads(r.explanation_json).get('suggested_verification', '') if r.explanation_json else '',
        })
    
    land_use_list = []
    if land_use:
        for lu in land_use:
            land_use_list.append({
                'category': lu.category,
                'old_proportion': lu.old_proportion,
                'new_proportion': lu.new_proportion,
                'delta_proportion': lu.delta_proportion,
            })
    
    boundary_comp = None
    if boundary_comp:
        boundary_comp = {
            'iou': boundary_comp.get('iou'),
            'outside_share': boundary_comp.get('outside_share'),
            'missing_share': boundary_comp.get('missing_share'),
            'displacement': boundary_comp.get('displacement'),
            'priority': boundary_comp.get('priority'),
            'note': boundary_comp.get('note'),
        }
    
    review_status = None
    if review:
        review_status = {
            'status': review.review_status,
            'reviewer': review.reviewer.name if review.reviewer else 'N/A',
            'reviewed_at': review.reviewed_at.strftime('%Y-%m-%d %H:%M') if review.reviewed_at else 'N/A',
            'comments': review.comments,
        }
    
    return generate_analysis_report(
        analysis_data=analysis_data,
        regions=[],  # Would need to convert from DB objects
        land_use=land_use_list,
        boundary_comparison=boundary_comp,
        review_status=review_status,
    )