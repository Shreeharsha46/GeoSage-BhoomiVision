# GeoSage

**AI-Powered Rural Land Intelligence & Boundary Verification System**

*"Intelligent Land Monitoring, Boundary Verification and Change Detection Using AI."*

GeoSage is an academic engineering mini project that compares old and recent
satellite/drone images of rural land parcels to flag detected changes, screen
possible boundary mismatches, classify land-use transitions, and generate
explainable, human-reviewable PDF reports.

> ⚠️ **Disclaimer — read before use.** All AI findings produced by GeoSage are
> *preliminary screening aids only*. They are never legally verified property
> boundaries and must be confirmed by authorized land surveyors or officials.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, JavaScript, Bootstrap 5, Leaflet.js, Chart.js |
| Backend | Python 3.11+, Flask, REST API |
| AI / CV | OpenCV, NumPy, Pillow, scikit-image, scikit-learn |
| Geospatial | Rasterio, GeoPandas, Shapely, folium |
| Database | SQLite + SQLAlchemy |
| Reports | ReportLab, Matplotlib |

Everything is free and open source. The application runs fully offline —
no paid APIs, no cloud AI services.

## Quick start (PowerShell)

```powershell
cd path\to\GeoSage

# 1. Create and activate a virtual environment (any Python 3.11+ works)
python -m venv venv
.\venv\Scripts\Activate.ps1

# If script execution is blocked on your machine, run this once:
#   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned

# 2. Install dependencies
pip install --upgrade pip
pip install -r requirements.txt

# 3. (Optional) create your local config
Copy-Item .env.example .env

# 4. Run the application
python app.py
# -> open http://127.0.0.1:5000
```

Initialize the database explicitly (it is also created automatically on first run):

```powershell
flask --app app init-db
```

## Testing

```powershell
.\venv\Scripts\python.exe -m pytest tests -v
```

## Project structure

```
GeoSage/
├── app.py                  # Flask application factory + entry point
├── config.py               # Central configuration (paths, limits, env)
├── requirements.txt
├── .env.example
│
├── database/               # SQLAlchemy models + db instance (7 tables)
├── modules/                # AI/CV engine (Stages 3-5)
│   ├── image_processing.py · image_registration.py
│   ├── change_detection.py · boundary_detection.py
│   ├── landuse_detection.py · geospatial.py
│   ├── risk_analysis.py · explainable_ai.py
│   └── report_generator.py
├── routes/                 # Flask blueprints (Stages 2-7)
├── templates/              # Jinja2 pages
├── static/                 # css / js / images
├── uploads/                # old_images/ · recent_images/ · boundaries/
├── outputs/                # heatmaps/ · masks/ · reports/
├── tests/                  # pytest suite
└── sample_data/            # demo imagery + sample_boundary.geojson
```

## Development roadmap

| Stage | Scope | Status |
|---|---|---|
| 1 | Project init, folder structure, Flask app, database | ✅ done |
| 2 | Login/registration, dashboard, image upload | ⏳ next |
| 3 | Image registration (ORB + homography), comparison, change detection | |
| 4 | Change heatmap, boundary comparison, geospatial support | |
| 5 | Land-use classification, explainable AI, risk priorities | |
| 6 | Historical timeline, interactive GIS map, charts | |
| 7 | PDF report generator, AI assistant, UI polish | |
| 8 | Testing, documentation, demo preparation | |

## Core design rules

1. Real working functionality — no placeholder buttons, no fake AI predictions.
2. Classical CV results are clearly labelled as classical CV; model confidence
   is shown only when a model actually produces a calibrated score.
3. Missing geospatial metadata is handled explicitly — coordinates are never
   invented; parcels without them are marked *not georeferenced*.
4. Every AI finding is a *review priority*, requiring human verification, and
   every verification decision is stored in an audit trail.
