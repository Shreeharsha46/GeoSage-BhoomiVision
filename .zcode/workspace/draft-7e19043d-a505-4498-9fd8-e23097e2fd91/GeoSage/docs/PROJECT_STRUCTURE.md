# GeoSage · BHOOMI VISION — Project Structure & Developer Guide

---

## 1. Directory Organization

```text
GeoSage/
├── app.py              # Application entry point (Factory Pattern)
├── config.py           # Multi-environment configuration (Dev/Prod/Test)
├── database/           # Persistence Layer
│   ├── db.py           # SQLAlchemy instance
│   ├── models.py       # ER Diagram / Table definitions
│   └── migrations.py   # Additive schema updates
├── modules/            # Business Logic & Core Engines (Independent of Flask)
│   ├── registration.py # ORB/RANSAC Image alignment
│   ├── change_detect.py# Difference-based change engine
│   ├── georeference.py # Affine coordinate transformation
│   ├── boundaries.py   # GIS/Vector operations
│   ├── landuse.py      # HSV segmentation monitoring
│   ├── visuals.py      # Heatmap & artifact generation
│   ├── priority.py     # Weighted screening engine
│   └── report.py       # PDF generation (ReportLab)
├── routes/             # Interface Layer (Blueprints)
│   ├── auth.py         # Login/Register/Roles
│   ├── parcels.py      # CRUD for land parcels
│   ├── analysis.py     # Comparison workflow
│   ├── georef.py       # GIS Dashboard & Workspace
│   └── assistant.py    # Retrieval-based AI assistant
├── static/             # Frontend Assets
│   ├── css/            # Dark/Light theme styles
│   ├── js/             # Dashboard/GIS interactivity
│   └── vendor/         # Pinned libraries (Leaflet, Bootstrap)
├── templates/          # Jinja2 HTML views
├── tests/              # Automated Test Suite (Pytest)
├── uploads/            # Encrypted/Private user imagery
└── outputs/            # Generated heatmaps and PDF reports
```

---

## 2. Feature Implementation Map

| Feature | Logic Module | Route Controller | View Template |
|---|---|---|---|
| **Auth & Security** | `database/models.py` | `routes/auth.py` | `templates/auth/` |
| **Parcel Mgmt** | `database/models.py` | `routes/parcels.py` | `templates/parcels/` |
| **Image Alignment** | `modules/registration.py` | `routes/analysis.py` | `templates/analysis/` |
| **Change Detection**| `modules/change_detect.py`| `routes/analysis.py` | `templates/analysis/` |
| **GIS Workspace** | `modules/georeference.py`| `routes/georef.py` | `templates/georef/` |
| **Boundary Screening**| `modules/boundaries.py` | `routes/boundaries.py`| `templates/boundaries/`|
| **Land-Use Intel** | `modules/landuse.py` | `routes/landuse.py` | `templates/landuse/` |
| **AI Assistant** | `modules/assistant.py` | `routes/assistant.py` | `templates/assistant/` |
| **PDF Reporting** | `modules/report.py` | `routes/reports.py` | `templates/reports/` |

---

## 3. Implementation Conventions

### Coordinate-Space Separation
Developers must strictly maintain the distinction between:
- **`geographic`**: WGS84 (lon/lat) used for Leaflet and vector files.
- **`image`**: Pixel coordinates $(x,y)$ used for CV detection and cropping.
*Conversion between the two must only occur via a confirmed `ImageGeoreference` affine transform.*

### Application Factory
The application is instantiated via `create_app()` in `app.py`. This allows:
- Isolated testing using in-memory SQLite (`tests/conftest.py`).
- Different configuration profiles (`DevelopmentConfig`, `ProductionConfig`).

### Testing Protocol
1. **Unit Tests:** Run `pytest tests/` to verify logic modules.
2. **Acceptance Tests:** Run `python test_acceptance.py` to verify the full user flow (Auth → Upload → Analyze → Report).

---

## 4. Future Development Recommendations

1. **Async Pipelines:** Currently, CV analysis is synchronous. Transition to Celery/Redis for long-running image comparisons.
2. **Cloud Storage Integration:** Enable the `boto3` backend in `config.py` for AWS S3/R2 storage of large imagery.
3. **Deep Learning Integration:** Replace the classical HSV land-use module with a pre-trained PyTorch/TensorFlow segmentation model (e.g., U-Net).
4. **Enhanced GIS:** Support for COG (Cloud Optimized GeoTIFF) for server-side tiling of high-resolution drone imagery.
