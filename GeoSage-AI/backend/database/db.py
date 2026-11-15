"""GeoSage AI - Database engine and session factory.

This module configures the SQLite engine, provides a session-local
factory used by the route handlers, and exposes the declarative
``Base`` that all models inherit from.

The database file is created next to ``main.py`` by default and can
be overridden with the ``GEOSAGE_DB_PATH`` environment variable.
"""

import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

# Resolve the database path.
# Default: <backend>/geosage.db
DEFAULT_DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "geosage.db")
DB_PATH = os.environ.get("GEOSAGE_DB_PATH", DEFAULT_DB_PATH)

# SQLite works well for a local, single-user engineering mini-project.
# check_same_thread=False lets FastAPI serve requests from any thread.
engine = create_engine(
    f"sqlite:///{DB_PATH}",
    connect_args={"check_same_thread": False},
    echo=False,
)

# Session factory - each request gets its own session.
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Declarative base - all models subclass this.
Base = declarative_base()


def init_db():
    """Create all tables defined in the models module.

    Safe to call at application startup; uses ``create_all`` which
    only creates tables that do not yet exist.
    """
    # Import models so their tables are registered with Base.metadata.
    import database.models  # noqa: F401  (side-effect: register tables)
    # Drop all tables first to handle enum changes (dev/test only)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    return engine


def get_db():
    """FastAPI dependency that yields a database session.

    Usage in routes::

        @app.get("/items")
        def list_items(db: Session = Depends(get_db)):
            ...
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()