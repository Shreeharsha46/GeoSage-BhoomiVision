"""
GeoSage AI Backend - FastAPI Application
AI-Powered Rural Land Intelligence & Boundary Verification System
"""
from fastapi import FastAPI, UploadFile, File, HTTPException, Body, Form, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr
from typing import List, Optional, Dict
from datetime import datetime, timedelta

import cv2
import numpy as np
import base64
import joblib
import os
import tempfile
import json

# Import raster processing functions
from raster_processor import (
    validate_geotiff_for_landsat,
    classify_landsat_geotiff,
    analyze_transitions,
    LandsatClassifier,
    TransitionAnalyzer,
)

# Import auth module
from auth import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user,
    get_current_active_user,
    require_admin,
    require_analyst_or_admin,
    UserCreate,
    UserLogin,
    UserResponse,
    Token,
    ACCESS_TOKEN_EXPIRE_MINUTES,
    REFRESH_TOKEN_EXPIRE_DAYS,
    oauth2_scheme,
)

# Import database
from database import init_db, get_db
from database.models import (
    User, UserRole, LandParcel, LandImage, 
    AnalysisResult, DetectedRegion, BoundaryRecord, ReviewRecord
)
from sqlalchemy.orm import Session

# Import modules
from modules.explainability import answer_question as ask_assistant

app = FastAPI(title="GeoSage AI Backend")

# Initialize database on startup
init_db()

# Load land‑cover model at startup
MODEL_PATH = os.path.join(os.path.dirname(__file__), "model", "landcover_rf.joblib")
META_PATH = os.path.join(os.path.dirname(__file__), "model", "landcover_meta.json")
landcover_model = None
landcover_meta = {}
if os.path.exists(MODEL_PATH):
    landcover_model = joblib.load(MODEL_PATH)
    if os.path.exists(META_PATH):
        import json
        with open(META_PATH, "r") as f:
            landcover_meta = json.load(f)
    print("Land‑cover model loaded")
else:
    print("WARNING: Land‑cover model not found at", MODEL_PATH)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,  # Enable for auth cookies
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# AUTHENTICATION ENDPOINTS
# ============================================================

@app.post("/auth/register", response_model=UserResponse, status_code=201)
async def register_user(user_data: UserCreate, db: Session = Depends(get_db)):
    """Register a new user (always creates Analyst role)."""
    # Check if email already exists
    existing = db.query(User).filter(User.email == user_data.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Hash password and create user
    password_hash = hash_password(user_data.password)
    user = User(
        name=user_data.name,
        email=user_data.email,
        password_hash=password_hash,
        role=user_data.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@app.post("/auth/login", response_model=Token)
async def login(user_data: UserLogin, db: Session = Depends(get_db)):
    """Authenticate user and return access + refresh tokens."""
    user = db.query(User).filter(User.email == user_data.email).first()
    if not user or not verify_password(user_data.password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account disabled")
    
    # Create tokens
    access_data = {"sub": user.email, "role": user.role.value}
    access_token = create_access_token(access_data)
    refresh_token = create_refresh_token(access_data)
    
    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@app.post("/auth/refresh", response_model=Token)
async def refresh_token(refresh_token: str = Body(..., embed=True)):
    """Exchange a refresh token for a new access token."""
    token_data = decode_token(refresh_token)
    if token_data.sub is None:
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    
    # Verify user still exists and is active
    db = next(get_db())
    try:
        user = db.query(User).filter(User.email == token_data.sub).first()
        if not user or not user.is_active:
            raise HTTPException(status_code=401, detail="User not found or disabled")
    finally:
        db.close()
    
    access_data = {"sub": user.email, "role": user.role.value}
    new_access = create_access_token(access_data)
    new_refresh = create_refresh_token(access_data)
    
    return Token(
        access_token=new_access,
        refresh_token=new_refresh,
        expires_in=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@app.get("/auth/me", response_model=UserResponse)
async def get_current_user_info(current_user: User = Depends(get_current_active_user)):
    """Return the currently authenticated user's info."""
    return current_user


# ============================================================
# ADMIN USER MANAGEMENT ENDPOINTS
# ============================================================

@app.get("/admin/users", response_model=List[UserResponse])
async def list_users(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin)
):
    """List all users (admin only)."""
    users = db.query(User).order_by(User.created_at.desc()).all()
    return users


@app.patch("/admin/users/{user_id}/role")
async def update_user_role(
    user_id: int,
    role: UserRole,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin)
):
    """Update a user's role (admin only)."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == admin_user.id:
        raise HTTPException(status_code=400, detail="Cannot change own role")
    user.role = role
    db.commit()
    return {"message": f"User role updated to {role.value}"}


@app.patch("/admin/users/{user_id}/toggle")
async def toggle_user_active(
    user_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin)
):
    """Activate/deactivate a user (admin only)."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == admin_user.id:
        raise HTTPException(status_code=400, detail="Cannot deactivate self")
    user.is_active = not user.is_active
    db.commit()
    return {"message": f"User {'activated' if user.is_active else 'deactivated'}"}


# ============================================================
# EXISTING ENDPOINTS (with auth protection where needed)
# ============================================================

@app.get("/")
def home():
    return {
        "project": "GeoSage AI",
        "status": "Backend running",
        "version": "2.0.0",
        "auth": "JWT Bearer tokens (register/login at /auth/register, /auth/login)"
    }


async def read_image(file: UploadFile):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(400, "Please upload an image.")

    data = await file.read()

    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "Maximum image size is 10 MB.")

    image_array = np.frombuffer(data, np.uint8)
    image = cv2.imdecode(image_array, cv2.IMREAD_COLOR)

    if image is None:
        raise HTTPException(400, "Invalid image file.")

    return image


def align_images_ecc(template_gray, target_gray, max_iter=100, eps=1e-5):
    """Align target_gray to template_gray using ECC. Returns aligned target (same size) or None on failure."""
    try:
        warp_mode = cv2.MOTION_EUCLIDEAN
        warp_matrix = np.eye(2, 3, dtype=np.float32)
        criteria = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, max_iter, eps)
        cc, warp_matrix = cv2.findTransformECC(
            template_gray, target_gray, warp_matrix, warp_mode, criteria
        )
        aligned = cv2.warpAffine(
            target_gray,
            warp_matrix,
            (template_gray.shape[1], template_gray.shape[0]),
            flags=cv2.INTER_LINEAR + cv2.WARP_INVERSE_MAP,
        )
        return aligned
    except Exception:
        return None


def generate_heatmap(diff):
    """Create a green-yellow-red heatmap from a difference image (0-255)."""
    norm = cv2.normalize(diff, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)
    heatmap = cv2.applyColorMap(norm, cv2.COLORMAP_JET)
    return heatmap


def encode_image_base64(img):
    _, buf = cv2.imencode('.png', img)
    return base64.b64encode(buf).decode('utf-8')


@app.post("/analyze")
async def analyze_land(
    old_image: UploadFile = File(...),
    new_image: UploadFile = File(...),
    threshold: int = Form(30),
    blur_kernel: int = Form(5),
    min_contour_area: int = Form(100),
    ecc_max_iter: int = Form(100),
    ecc_eps: float = Form(1e-5),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    old = await read_image(old_image)
    new = await read_image(new_image)

    if old.shape != new.shape:
        raise HTTPException(
            400,
            "Images must have identical dimensions. "
            "Align both images before analysis."
        )

    old_gray = cv2.cvtColor(old, cv2.COLOR_BGR2GRAY)
    new_gray = cv2.cvtColor(new, cv2.COLOR_BGR2GRAY)

    # Attempt ECC alignment of new to old
    aligned_new_gray = align_images_ecc(old_gray, new_gray, max_iter=ecc_max_iter, eps=ecc_eps)
    if aligned_new_gray is None:
        aligned_new_gray = new_gray
        alignment_note = "ECC alignment failed; using original images."
    else:
        alignment_note = "Images aligned using ECC registration."

    if blur_kernel % 2 == 0:
        blur_kernel += 1
    old_blur = cv2.GaussianBlur(old_gray, (blur_kernel, blur_kernel), 0)
    new_blur = cv2.GaussianBlur(aligned_new_gray, (blur_kernel, blur_kernel), 0)

    difference = cv2.absdiff(old_blur, new_blur)

    _, mask = cv2.threshold(
        difference, threshold, 255, cv2.THRESH_BINARY
    )

    changed_pixels = cv2.countNonZero(mask)
    total_pixels = mask.shape[0] * mask.shape[1]

    change_percent = (
        changed_pixels / total_pixels
    ) * 100

    contours, _ = cv2.findContours(
        mask,
        cv2.RETR_EXTERNAL,
        cv2.CHAIN_APPROX_SIMPLE
    )

    significant_regions = [
        contour for contour in contours
        if cv2.contourArea(contour) >= min_contour_area
    ]

    highlighted = new.copy()
    for contour in significant_regions:
        x, y, w, h = cv2.boundingRect(contour)
        cv2.rectangle(highlighted, (x, y), (x + w, y + h), (0, 0, 255), 2)

    heatmap_img = generate_heatmap(difference)

    highlighted_b64 = encode_image_base64(highlighted)
    heatmap_b64 = encode_image_base64(heatmap_img)
    old_b64 = encode_image_base64(old)
    new_b64 = encode_image_base64(new)

    # Save analysis to database
    # First, save uploaded images to disk
    upload_dir = os.path.join(os.path.dirname(__file__), "..", "uploads")
    os.makedirs(upload_dir, exist_ok=True)
    
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    old_filename = f"old_{current_user.id}_{timestamp}.png"
    new_filename = f"new_{current_user.id}_{timestamp}.png"
    
    old_path = os.path.join(upload_dir, old_filename)
    new_path = os.path.join(upload_dir, new_filename)
    
    cv2.imwrite(old_path, old)
    cv2.imwrite(new_path, new)
    
    # Create parcel if none exists for user, or use first one
    parcel = db.query(LandParcel).filter(LandParcel.user_id == current_user.id).first()
    if not parcel:
        parcel = LandParcel(
            user_id=current_user.id,
            parcel_name="Default Parcel",
            location="Unknown"
        )
        db.add(parcel)
        db.flush()
    
    # Save land images
    old_image_record = LandImage(
        parcel_id=parcel.id,
        image_path=old_path,
        image_date=datetime.now(),
        image_type="old",
        file_size_bytes=os.path.getsize(old_path),
        width_px=old.shape[1],
        height_px=old.shape[0],
    )
    new_image_record = LandImage(
        parcel_id=parcel.id,
        image_path=new_path,
        image_date=datetime.now(),
        image_type="recent",
        file_size_bytes=os.path.getsize(new_path),
        width_px=new.shape[1],
        height_px=new.shape[0],
    )
    db.add_all([old_image_record, new_image_record])
    db.flush()
    
    # Create analysis result
    analysis = AnalysisResult(
        parcel_id=parcel.id,
        old_image_id=old_image_record.id,
        new_image_id=new_image_record.id,
        change_percentage=round(change_percent, 2),
        processing_method="OpenCV pixel difference with ECC alignment",
        result_summary_json=json.dumps({
            "changed_pixels": int(changed_pixels),
            "total_pixels": int(total_pixels),
            "detected_regions": len(significant_regions),
            "alignment_note": alignment_note,
        })
    )
    db.add(analysis)
    db.flush()
    
    # Save detected regions
    for i, contour in enumerate(significant_regions):
        x, y, w, h = cv2.boundingRect(contour)
        area = cv2.contourArea(contour)
        # Create simple explanation
        explanation = {
            "reason": f"Region {i+1} shows {area:.0f} pixels of change",
            "method": "OpenCV ECC alignment + absolute difference thresholding",
            "diff_intensity": float(cv2.mean(difference, mask=cv2.drawContours(np.zeros_like(mask), [contour], -1, 255, -1))[0]),
            "limitations": "Pixel difference only; not verified land change",
            "suggested_verification": "Ground truth or higher-resolution imagery"
        }
        region = DetectedRegion(
            analysis_id=analysis.id,
            region_type="change",
            pixel_area=int(area),
            geographic_area=None,
            confidence=None,
            priority="low",
            explanation_json=json.dumps(explanation),
            geometry_json=json.dumps({"type": "Polygon", "coordinates": [[[x, y], [x+w, y], [x+w, y+h], [x, y+h], [x, y]]]})
        )
        db.add(region)
    
    # Create initial review record (pending)
    review = ReviewRecord(
        analysis_id=analysis.id,
        reviewer_id=current_user.id,
        review_status="pending_verification",
        comments="Auto-created pending review",
        reviewed_at=datetime.now()
    )
    db.add(review)
    db.commit()
    db.refresh(analysis)

    return {
        "status": "success",
        "analysis_id": analysis.id,
        "analysis_type": "OpenCV pixel difference with ECC alignment",
        "changed_pixels": int(changed_pixels),
        "total_pixels": int(total_pixels),
        "change_percentage": round(change_percent, 2),
        "detected_regions": len(significant_regions),
        "highlighted_image": highlighted_b64,
        "heatmap_image": heatmap_b64,
        "old_image": old_b64,
        "new_image": new_b64,
        "alignment_note": alignment_note,
        "note": (
            "Results indicate image pixel differences, "
            "not verified land changes. Images must be "
            "geographically aligned with comparable "
            "resolution, lighting and acquisition conditions."
        )
    }


# ============================================================
# LAND-PARCEL & IMAGE MANAGEMENT ENDPOINTS
# ============================================================

class ParcelCreate(BaseModel):
    parcel_name: str
    location: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    coordinate_reference_system: str = "EPSG:4326"


class ParcelResponse(BaseModel):
    id: int
    parcel_name: str
    location: Optional[str]
    latitude: Optional[float]
    longitude: Optional[float]
    coordinate_reference_system: str
    created_at: datetime
    
    class Config:
        from_attributes = True


@app.post("/parcels", response_model=ParcelResponse)
async def create_parcel(
    parcel_data: ParcelCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Create a new land parcel for the current user."""
    parcel = LandParcel(
        user_id=current_user.id,
        parcel_name=parcel_data.parcel_name,
        location=parcel_data.location,
        latitude=parcel_data.latitude,
        longitude=parcel_data.longitude,
        coordinate_reference_system=parcel_data.coordinate_reference_system,
    )
    db.add(parcel)
    db.commit()
    db.refresh(parcel)
    return parcel


@app.get("/parcels", response_model=List[ParcelResponse])
async def list_parcels(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """List all parcels owned by the current user."""
    parcels = db.query(LandParcel).filter(LandParcel.user_id == current_user.id).order_by(LandParcel.created_at.desc()).all()
    return parcels


@app.get("/parcels/{parcel_id}", response_model=ParcelResponse)
async def get_parcel(
    parcel_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Get a specific parcel by ID."""
    parcel = db.query(LandParcel).filter(
        LandParcel.id == parcel_id,
        LandParcel.user_id == current_user.id
    ).first()
    if not parcel:
        raise HTTPException(status_code=404, detail="Parcel not found")
    return parcel


# ============================================================
# ANALYSIS HISTORY ENDPOINTS
# ============================================================

class AnalysisResponse(BaseModel):
    id: int
    parcel_id: int
    change_percentage: Optional[float]
    analysis_date: datetime
    processing_method: Optional[str]
    result_summary_json: Optional[str]
    
    class Config:
        from_attributes = True


@app.get("/analyses", response_model=List[AnalysisResponse])
async def list_analyses(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """List all analyses for the current user's parcels."""
    user_parcel_ids = [p.id for p in db.query(LandParcel).filter(LandParcel.user_id == current_user.id).all()]
    if not user_parcel_ids:
        return []
    analyses = db.query(AnalysisResult).filter(
        AnalysisResult.parcel_id.in_(user_parcel_ids)
    ).order_by(AnalysisResult.analysis_date.desc()).all()
    return analyses


@app.get("/analyses/{analysis_id}")
async def get_analysis(
    analysis_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Get full analysis details including regions and reviews."""
    # Verify ownership
    analysis = db.query(AnalysisResult).join(LandParcel).filter(
        AnalysisResult.id == analysis_id,
        LandParcel.user_id == current_user.id
    ).first()
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    
    regions = db.query(DetectedRegion).filter(DetectedRegion.analysis_id == analysis.id).all()
    reviews = db.query(ReviewRecord).filter(ReviewRecord.analysis_id == analysis.id).all()
    
    return {
        "analysis": analysis,
        "regions": regions,
        "reviews": reviews,
    }


# ============================================================
# REVIEW / VERIFICATION ENDPOINTS
# ============================================================

class ReviewCreate(BaseModel):
    review_status: str  # pending_verification, verified_by_reviewer, rejected_as_false_detection
    comments: Optional[str] = None


@app.post("/analyses/{analysis_id}/review")
async def submit_review(
    analysis_id: int,
    review_data: ReviewCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Submit a human review for an analysis."""
    # Verify analysis exists and user owns it
    analysis = db.query(AnalysisResult).join(LandParcel).filter(
        AnalysisResult.id == analysis_id,
        LandParcel.user_id == current_user.id
    ).first()
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    
    # Validate status
    valid_statuses = ["pending_verification", "verified_by_reviewer", "rejected_as_false_detection"]
    if review_data.review_status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {valid_statuses}")
    
    # Check if review already exists by this user
    existing = db.query(ReviewRecord).filter(
        ReviewRecord.analysis_id == analysis_id,
        ReviewRecord.reviewer_id == current_user.id
    ).first()
    if existing:
        existing.review_status = review_data.review_status
        existing.comments = review_data.comments
        existing.reviewed_at = datetime.now()
    else:
        review = ReviewRecord(
            analysis_id=analysis_id,
            reviewer_id=current_user.id,
            review_status=review_data.review_status,
            comments=review_data.comments,
            reviewed_at=datetime.now()
        )
        db.add(review)
    
    db.commit()
    return {"message": f"Review submitted: {review_data.review_status}"}


# ============================================================
# LAND-COVER CLASSIFICATION ENDPOINTS (unchanged, but add auth)
# ============================================================

from typing import List, Optional
from pydantic import BaseModel

class ClassifyRequest(BaseModel):
    features: List[float]


@app.post("/classify")
async def classify_landcover(
    req: ClassifyRequest,
    current_user: User = Depends(get_current_active_user)
):
    if landcover_model is None:
        raise HTTPException(status_code=503, detail="Land-cover model not loaded")
    if len(req.features) != 36:
        raise HTTPException(status_code=400, detail="Expected exactly 36 features")
    X = np.array(req.features, dtype=float).reshape(1, -1)
    pred_class = int(landcover_model.predict(X)[0])
    proba = landcover_model.predict_proba(X)[0].tolist()
    
    class_names = landcover_meta.get("class_names", ["red soil", "cotton crop", "grey soil", "damp grey soil", "soil with vegetation stubble", "very damp grey soil"])
    class_idx = int(np.where(landcover_model.classes_ == pred_class)[0][0])
    predicted_class_name = class_names[class_idx]
    
    return {
        "predicted_class": predicted_class_name,
        "predicted_class_label": pred_class,
        "predicted_class_index": int(class_idx),
        "probabilities": dict(zip(class_names, [float(p) for p in proba])),
        "model_accuracy": landcover_meta.get("test_accuracy"),
    }


@app.get("/model/meta")
async def model_meta():
    if not landcover_meta:
        raise HTTPException(status_code=503, detail="Model metadata not available")
    return landcover_meta


# ============================================================
# MULTISPECTRAL LANDSAT ENDPOINTS (unchanged, but add auth)
# ============================================================

from typing import List, Optional, Dict

class LandsatUploadResponse(BaseModel):
    compatible: bool
    errors: List[str] = []
    warnings: List[str] = []
    metadata: Dict[str, object]
    band_info: List[str]

class ClassifyRasterRequest(BaseModel):
    raster_path: str

class TransitionRequest(BaseModel):
    raster1_path: str
    raster2_path: str

@app.post("/landsat/validate")
async def validate_landsat_geotiff(
    raster: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user)
):
    data = await raster.read()
    if len(data) > 100 * 1024 * 1024:
        raise HTTPException(413, "Maximum file size is 100 MB.")

    with tempfile.NamedTemporaryFile(delete=False, suffix='.tif') as tmp:
        tmp.write(data)
        tmp_path = tmp.name

    try:
        result = validate_geotiff_for_landsat(tmp_path)
        return LandsatUploadResponse(**result)
    finally:
        try:
            os.unlink(tmp_path)
        except:
            pass


@app.post("/landsat/classify")
async def classify_landsat_raster(
    req: ClassifyRasterRequest,
    current_user: User = Depends(get_current_active_user)
):
    if not os.path.exists(req.raster_path):
        raise HTTPException(status_code=404, detail="Raster file not found")
    try:
        result = classify_landsat_geotiff(req.raster_path)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Classification failed: {str(e)}")


def convert_to_serializable(obj):
    import numpy as np
    from rasterio.transform import Affine
    from rasterio.crs import CRS
    
    if isinstance(obj, (np.integer, np.floating)):
        return obj.item()
    elif isinstance(obj, np.ndarray):
        return obj.tolist()
    elif isinstance(obj, Affine):
        return list(obj)
    elif isinstance(obj, CRS):
        return str(obj) if obj else None
    elif isinstance(obj, dict):
        return {k: convert_to_serializable(v) for k, v in obj.items()}
    elif isinstance(obj, (list, tuple)):
        return [convert_to_serializable(v) for v in obj]
    elif obj is None:
        return None
    else:
        return obj


@app.post("/landsat/classify/upload")
async def classify_uploaded_landsat(
    raster: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user)
):
    data = await raster.read()
    if len(data) > 200 * 1024 * 1024:
        raise HTTPException(413, "Maximum file size is 200 MB.")

    with tempfile.NamedTemporaryFile(delete=False, suffix='.tif') as tmp:
        tmp.write(data)
        tmp_path = tmp.name

    try:
        result = classify_landsat_geotiff(tmp_path)
        result = convert_to_serializable(result)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Classification failed: {str(e)}")
    finally:
        try:
            os.unlink(tmp_path)
        except:
            pass


@app.post("/landsat/transition")
async def analyze_landsat_transition(
    req: TransitionRequest,
    current_user: User = Depends(get_current_active_user)
):
    if not os.path.exists(req.raster1_path) or not os.path.exists(req.raster2_path):
        raise HTTPException(status_code=404, detail="One or both raster files not found")
    try:
        result = analyze_transitions(req.raster1_path, req.raster2_path)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transition analysis failed: {str(e)}")


@app.post("/landsat/transition/upload")
async def analyze_landsat_transition_upload(
    raster1: UploadFile = File(...),
    raster2: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user)
):
    data1 = await raster1.read()
    data2 = await raster2.read()
    
    if len(data1) > 200 * 1024 * 1024 or len(data2) > 200 * 1024 * 1024:
        raise HTTPException(413, "Maximum file size is 200 MB per raster.")

    with tempfile.NamedTemporaryFile(delete=False, suffix='.tif') as tmp1:
        tmp1.write(data1)
        tmp1_path = tmp1.name
    
    with tempfile.NamedTemporaryFile(delete=False, suffix='.tif') as tmp2:
        tmp2.write(data2)
        tmp2_path = tmp2.name

    try:
        result = analyze_transitions(tmp1_path, tmp2_path)
        result = convert_to_serializable(result)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transition analysis failed: {str(e)}")
    finally:
        try:
            os.unlink(tmp1_path)
        except:
            pass
        try:
            os.unlink(tmp2_path)
        except:
            pass


# ============================================================
# AI ASSISTANT ENDPOINT
# ============================================================

class AssistantQuery(BaseModel):
    question: str
    analysis_id: Optional[int] = None


@app.post("/assistant/ask")
async def ask_assistant_endpoint(
    query: AssistantQuery,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Ask the AI assistant a question about analysis results."""
    result = ask_assistant(db, query.question, query.analysis_id)
    return result


@app.get("/landsat/model/meta")
async def get_model_meta():
    if not os.path.exists(META_PATH):
        raise HTTPException(status_code=404, detail="Model metadata not found")
    with open(META_PATH, 'r') as f:
        return json.load(f)


@app.get("/landsat/download/{file_type}/{file_name}")
async def download_landsat_file(
    file_type: str,
    file_name: str,
    current_user: User = Depends(get_current_active_user)
):
    safe_name = os.path.basename(file_name)
    file_path = os.path.join("model", "outputs", safe_name)
    
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File not found")
    
    from fastapi.responses import FileResponse
    return FileResponse(file_path, media_type='application/octet-stream', filename=safe_name)