"""GeoSage AI - SQLAlchemy database models.

Defines the 8-table relational schema specified in the project brief:

1. User           — authentication + roles (admin / analyst)
2. LandParcel     — a land parcel owned by a user
3. LandImage      — uploaded satellite/drone images for a parcel
4. AnalysisResult — one change-detection or classification run
5. DetectedRegion — individual changed/flagged regions within an analysis
6. BoundaryRecord — uploaded / digitised boundary polygons (GeoJSON)
7. ReviewRecord   — human-in-the-loop review decisions (audit trail)
8. LandUseCategory — optional lookup for land-use classification labels

Relationships are enforced with foreign keys and cascades.
"""

import enum
import json
from datetime import datetime
from typing import List, Optional

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from database.db import Base


class ReviewStatus(enum.Enum):
    """Human review workflow states."""
    pending_verification = "pending_verification"
    verified_by_reviewer = "verified_by_reviewer"
    rejected_as_false_detection = "rejected_as_false_detection"


class PriorityLevel(enum.Enum):
    """AI-generated review priority (Innovation 5)."""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class UserRole(enum.Enum):
    """Demo roles required by the spec."""
    ADMIN = "administrator"
    ANALYST = "land_analyst"


class User(Base):
    """Authentication & authorisation."""
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(Enum(UserRole), default=UserRole.ANALYST, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    parcels = relationship("LandParcel", back_populates="owner", cascade="all, delete-orphan")
    reviews = relationship("ReviewRecord", back_populates="reviewer")

    def __repr__(self):
        return f"<User {self.email} ({self.role.value})>"


class LandParcel(Base):
    """A single land parcel belonging to a user."""
    __tablename__ = "land_parcels"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    parcel_name = Column(String(200), nullable=False)
    location = Column(String(255))                # free-text location name
    latitude = Column(Float)                       # WGS-84 decimal degrees
    longitude = Column(Float)
    coordinate_reference_system = Column(String(50), default="EPSG:4326")  # e.g. EPSG:4326
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    owner = relationship("User", back_populates="parcels")
    images = relationship("LandImage", back_populates="parcel", cascade="all, delete-orphan")
    analyses = relationship("AnalysisResult", back_populates="parcel", cascade="all, delete-orphan")
    boundaries = relationship("BoundaryRecord", back_populates="parcel", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_land_parcels_user_created", "user_id", "created_at"),
    )

    def __repr__(self):
        return f"<LandParcel {self.parcel_name} (user={self.user_id})>"


class LandImage(Base):
    """An uploaded image file attached to a parcel."""
    __tablename__ = "land_images"

    id = Column(Integer, primary_key=True, index=True)
    parcel_id = Column(Integer, ForeignKey("land_parcels.id", ondelete="CASCADE"), nullable=False, index=True)
    image_path = Column(String(500), nullable=False)     # filesystem path or URL
    image_date = Column(DateTime, nullable=False)         # acquisition date
    image_type = Column(String(20), nullable=False)       # 'old' | 'recent' | 'boundary_overlay' | 'other'
    metadata_json = Column(Text)                          # JSON blob: EXIF, CRS, transform, bands, etc.
    file_size_bytes = Column(Integer)
    width_px = Column(Integer)
    height_px = Column(Integer)
    uploaded_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    parcel = relationship("LandParcel", back_populates="images")
    analyses_as_old = relationship("AnalysisResult", foreign_keys="AnalysisResult.old_image_id", back_populates="old_image")
    analyses_as_new = relationship("AnalysisResult", foreign_keys="AnalysisResult.new_image_id", back_populates="new_image")

    def __repr__(self):
        return f"<LandImage {self.id} {self.image_type} parcel={self.parcel_id}>"


class AnalysisResult(Base):
    """One execution of change detection / classification."""
    __tablename__ = "analysis_results"

    id = Column(Integer, primary_key=True, index=True)
    parcel_id = Column(Integer, ForeignKey("land_parcels.id", ondelete="CASCADE"), nullable=False, index=True)
    old_image_id = Column(Integer, ForeignKey("land_images.id"), nullable=True)
    new_image_id = Column(Integer, ForeignKey("land_images.id"), nullable=True)
    change_percentage = Column(Float)                     # % of pixels flagged as changed
    analysis_date = Column(DateTime, default=datetime.utcnow)
    processing_method = Column(String(100))               # 'opencv_ecc_threshold' | 'landsat_rf' | 'transition'
    result_summary_json = Column(Text)                    # JSON summary of metrics, heatmap paths, etc.
    status = Column(String(20), default="completed")      # 'pending' | 'completed' | 'failed'

    # Relationships
    parcel = relationship("LandParcel", back_populates="analyses")
    old_image = relationship("LandImage", foreign_keys=[old_image_id], back_populates="analyses_as_old")
    new_image = relationship("LandImage", foreign_keys=[new_image_id], back_populates="analyses_as_new")
    regions = relationship("DetectedRegion", back_populates="analysis", cascade="all, delete-orphan")
    reviews = relationship("ReviewRecord", back_populates="analysis", cascade="all, delete-orphan")
    land_use_observations = relationship("LandUseObservation", back_populates="analysis", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<AnalysisResult {self.id} parcel={self.parcel_id} change={self.change_percentage}%>"


class DetectedRegion(Base):
    """An individual changed / flagged region inside an analysis."""
    __tablename__ = "detected_regions"

    id = Column(Integer, primary_key=True, index=True)
    analysis_id = Column(Integer, ForeignKey("analysis_results.id", ondelete="CASCADE"), nullable=False, index=True)
    region_type = Column(String(50))                      # 'change' | 'boundary_mismatch' | 'encroachment' | 'landuse_change'
    pixel_area = Column(Integer)                          # area in pixels
    geographic_area = Column(Float)                       # area in square metres (when CRS/scale known)
    confidence = Column(Float)                            # 0–1, or detection-quality indicator for classical CV
    priority = Column(Enum(PriorityLevel, native_enum=False), default=PriorityLevel.LOW)
    explanation_json = Column(Text)                       # JSON: reason, method, diff, limitations, suggested_verification
    geometry_json = Column(Text)                          # GeoJSON polygon of the region (image or map coords)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    analysis = relationship("AnalysisResult", back_populates="regions")

    def __repr__(self):
        return f"<DetectedRegion {self.id} analysis={self.analysis_id} type={self.region_type} priority={self.priority}>"


class BoundaryRecord(Base):
    """Uploaded or digitised boundary polygon for a parcel."""
    __tablename__ = "boundary_records"

    id = Column(Integer, primary_key=True, index=True)
    parcel_id = Column(Integer, ForeignKey("land_parcels.id", ondelete="CASCADE"), nullable=False, index=True)
    boundary_file = Column(String(500))                   # path to GeoJSON/KML file
    geometry_type = Column(String(30))                    # 'Polygon' | 'MultiPolygon'
    coordinate_reference_system = Column(String(50), default="EPSG:4326")
    source = Column(String(30), default="upload")         # 'upload' | 'manual_digitised' | 'official'
    uploaded_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    parcel = relationship("LandParcel", back_populates="boundaries")

    def __repr__(self):
        return f"<BoundaryRecord {self.id} parcel={self.parcel_id} source={self.source}>"


class ReviewRecord(Base):
    """Human-in-the-loop review decision (Innovation 8: audit trail)."""
    __tablename__ = "review_records"

    id = Column(Integer, primary_key=True, index=True)
    analysis_id = Column(Integer, ForeignKey("analysis_results.id", ondelete="CASCADE"), nullable=False, index=True)
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    review_status = Column(Enum(ReviewStatus, native_enum=False), default=ReviewStatus.pending_verification, nullable=False)
    comments = Column(Text)
    reviewed_at = Column(DateTime)

    # Relationships
    analysis = relationship("AnalysisResult", back_populates="reviews")
    reviewer = relationship("User", back_populates="reviews")

    __table_args__ = (
        UniqueConstraint("analysis_id", "reviewer_id", name="uq_review_analysis_reviewer"),
    )

    def __repr__(self):
        return f"<ReviewRecord {self.id} analysis={self.analysis_id} status={self.review_status.value}>"


class LandUseCategory(Base):
    """Lookup table for land-use classification labels (Module 6)."""
    __tablename__ = "land_use_categories"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(20), unique=True, nullable=False)   # e.g. 'VEG', 'AGR', 'BUILT', 'BARE', 'WATER'
    name = Column(String(100), nullable=False)
    description = Column(Text)
    color_hex = Column(String(7))                            # '#RRGGBB' for map legend
    is_active = Column(Boolean, default=True)

    def __repr__(self):
        return f"<LandUseCategory {self.code}: {self.name}>"


class LandUseObservation(Base):
    """Land-use observation for an analysis (Module 6)."""
    __tablename__ = "land_use_observations"

    id = Column(Integer, primary_key=True, index=True)
    analysis_id = Column(Integer, ForeignKey("analysis_results.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(String(50), nullable=False)  # 'VEG', 'AGR', 'BUILT', 'BARE', 'WATER', etc.
    old_proportion = Column(Float)                   # proportion in old image (0-1)
    new_proportion = Column(Float)                   # proportion in recent image (0-1)
    delta_proportion = Column(Float)                 # new - old

    analysis = relationship("AnalysisResult", back_populates="land_use_observations")

    def __repr__(self):
        return f"<LandUseObservation {self.category}: {self.old_proportion:.2f} -> {self.new_proportion:.2f}>"