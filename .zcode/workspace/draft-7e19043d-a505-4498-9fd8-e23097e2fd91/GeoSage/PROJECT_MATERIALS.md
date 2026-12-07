# GeoSage · BHOOMI VISION — Technical Specification & Bill of Materials

---

## 1. System Overview & Architecture

**GeoSage (BHOOMI VISION)** is a local, offline, secure, and open-source rural land intelligence and boundary verification platform. It provides automated change detection, vector boundary screening, classical land-use baseline monitoring, affine georeferencing, explainable findings, and PDF reporting without relying on any paid APIs or cloud AI services.

### Core Architectural Principles
- **Honest AI & Transparent Metrics:** All computer vision methods (ORB feature matching, RANSAC homography, image differencing) and georeferencing algorithms report metrics honestly. Registration failures are explicitly explained rather than forced.
- **Strict Coordinate-Space Discipline:** Geographic space (`EPSG:4326`) and Image space (pixels) are never mixed. Metric areas are computed strictly in projected local UTM zones via `pyproj`, never from raw latitude/longitude degrees.
- **Backend Authorization & Security:** Role-based access control (Admin vs. Analyst), secure file serving with permission checks, CSRF protection, and path-traversal prevention.

---

## 2. Tech Stack & Programming Languages

| Layer | Technologies & Frameworks |
|---|---|
| **Backend** | Python 3.13+, Flask 3.0 (Application Factory pattern), SQLAlchemy 2.0 / Flask-SQLAlchemy 3.1, Flask-Login 0.6, Flask-WTF 1.2, python-dotenv |
| **Frontend** | HTML5, CSS3, JavaScript (ES6+), Bootstrap 5.3, Bootstrap Icons 1.11, Leaflet.js 1.9, Chart.js 4.4 |
| **Computer Vision** | OpenCV (`opencv-python-headless` 4.9), NumPy 1.26, Pillow 10.2, scikit-image 0.23, scikit-learn 1.4 |
| **Geospatial GIS** | Shapely 2.0, GeoPandas 0.14, rasterio 1.3, folium 0.16, pyproj |
| **Reports & Charts** | ReportLab 4.1 (PDF generation), Matplotlib 3.8 |
| **Database** | SQLite 3 (local relational storage) |
| **Testing** | pytest 8.0, end-to-end test runner (`test_acceptance.py`) |

---

## 3. Python Package Manifest (`requirements.txt`)

```text
Flask>=3.0
Flask-SQLAlchemy>=3.1
SQLAlchemy>=2.0
Flask-Login>=0.6
Flask-WTF>=1.2
python-dotenv>=1.0
gunicorn>=21.0
numpy>=1.26
opencv-python-headless>=4.9
Pillow>=10.2
scikit-image>=0.23
scikit-learn>=1.4
Shapely>=2.0
GeoPandas>=0.14
rasterio>=1.3
folium>=0.16
boto3>=1.34
matplotlib>=3.8
ReportLab>=4.1
pytest>=8.0
```


---

## 4. Algorithms & Implementation Details

### A. ORB Feature Detection & RANSAC Registration (`modules/registration.py`)
1. **Feature Extraction:** Extracts Oriented FAST and Rotated BRIEF (ORB) keypoints and descriptors from grayscale captures.
2. **Feature Matching:** K-nearest neighbor matching (`k=2`) with Lowe's ratio test threshold (`0.75`).
3. **Homography Estimation:** RANSAC algorithm estimates the transformation matrix with strict thresholds (`MIN_GOOD_MATCHES = 15`, `MIN_INLIER_RATIO = 0.30`, `MAX_MEDIAN_REPROJECTION_ERROR = 8.0px`).
4. **Warping:** Warps the recent image onto the previous coordinate space and generates an overlap mask.

### B. Visual Change Detection (`modules/change_detection.py`)
1. **Absolute Difference:** Computes pixel-wise difference on the overlapping region.
2. **Otsu Thresholding:** Automatically determines binarization thresholds for change segmentation.
3. **Morphological Operations:** Opening and closing filters remove noise artifacts.
4. **Region Extraction:** extracts changed regions, calculating pixel areas, bounding boxes, centroids, and mean intensity.

### C. Affine Georeferencing Engine (`modules/georeference.py`)
1. **Least-Squares Affine Fit:** Solves the system $x' = ax + by + c, y' = dx + ey + f$ mapping pixels $(x, y)$ to geographic coordinates $(\lambda, \phi)$ from 4 control points.
2. **Transform Residuals:** Computes Root Mean Square (RMS) error of the fit in degrees.
3. **Projected Metric Scale:** Projects image corners to local UTM zones using `pyproj` for accurate ground resolution ($m/px$) and footprint area ($m^2$).

### D. Geospatial Boundary Screening (`modules/boundaries.py`)
1. **Parsing:** Validates and parses GeoJSON and KML files into Shapely objects.
2. **Overlap & IoU:** Computes Intersection over Union (IoU) and Hausdorff boundary distance.
3. **Encroachment Screening:** Classifies screening priority (`low`, `medium`, `high`) based on outside-area and missing-area shares.

---

## 5. Database Schema & Tables

GeoSage uses SQLAlchemy ORM with SQLite, containing 8 relational tables:
1. **`users`**: Authentication, roles, and status.
2. **`land_parcels`**: Monitored parcels and WGS84 center points.
3. **`land_images`**: Uploaded imagery and capture metadata.
4. **`image_georeferences`**: Affine matrices, spatial resolution, and area metrics.
5. **`analysis_results`**: Pipeline runs, change percentages, and artifacts JSON.
6. **`detected_regions`**: Flagged regions, bounding boxes, and explanations.
7. **`boundary_records`**: Vector boundary files and comparison results.
8. **`review_records`**: Human verification audit trail and reviewer comments.

---

## 6. Hardware & Software Requirements

- **Processor:** Dual-core CPU (2.0 GHz+).
- **RAM:** 4 GB minimum (8 GB recommended for raster operations).
- **Python Environment:** Python 3.10 to 3.14.
- **Browser:** Chrome, Firefox, Edge, or Safari with JavaScript enabled.
