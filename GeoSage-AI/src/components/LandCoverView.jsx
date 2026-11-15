import { useState, useEffect, useRef } from 'react';
import {
  Loader2, Download, Eye, Zap, BarChart2, AlertTriangle,
  ChevronDown, FileImage, Map, Layers, Trash2, CheckCircle,
  XCircle, RefreshCw, Save, Settings
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';

const API_BASE = 'http://127.0.0.1:8000';

// Class colors matching backend
const CLASS_COLORS = {
  1: '#FF0000',   // red soil
  2: '#FFFF00',   // cotton crop
  3: '#808080',   // grey soil
  4: '#0064C8',   // damp grey soil
  5: '#00FF00',   // soil with vegetation stubble
  7: '#00008B',   // very damp grey soil
};

const CLASS_LABELS = {
  1: 'Red Soil',
  2: 'Cotton Crop',
  3: 'Grey Soil',
  4: 'Damp Grey Soil',
  5: 'Soil w/ Vegetation Stubble',
  7: 'Very Damp Grey Soil',
};

const CLASS_ORDER = [1, 2, 3, 4, 5, 7];

export default function LandCoverView() {
  const { success, error, info, warning } = useToast();
  const { settings } = useSettings();

  // Model metadata
  const [meta, setMeta] = useState(null);
  const [demoSamples, setDemoSamples] = useState({});

  // Single raster workflow
  const [uploadedRaster, setUploadedRaster] = useState(null);
  const [validation, setValidation] = useState(null);
  const [classifiedResult, setClassifiedResult] = useState(null);
  const [classifying, setClassifying] = useState(false);
  const [validating, setValidating] = useState(false);

  // Transition workflow
  const [rasterOld, setRasterOld] = useState(null);
  const [rasterNew, setRasterNew] = useState(null);
  const [transitionResult, setTransitionResult] = useState(null);
  const [analyzingTransition, setAnalyzingTransition] = useState(false);

  // UI state
  const [activeTab, setActiveTab] = useState('single');
  const [canvasRef, setCanvasRef] = useState(null);
  const [transitionCanvasRef, setTransitionCanvasRef] = useState(null);

  // Load model metadata and demo samples
  useEffect(() => {
    fetch(`${API_BASE}/model/meta`)
      .then(r => r.json())
      .then(data => {
        setMeta(data);
        if (data.class_names) {
          const samples = {};
          data.class_names.forEach((name, idx) => {
            samples[name] = Array.from({ length: 36 }, () => (Math.random() - 0.5) * 4);
          });
          setDemoSamples(samples);
        }
      })
      .catch(() => error('Failed to load model metadata'));

    // Try to load demo samples from public
    fetch(`${API_BASE.replace('8000', '5173')}/model/landcover_demo_samples.json`)
      .then(r => r.json())
      .then(data => {
        if (data.samples) {
          const samples = {};
          Object.entries(data.samples).forEach(([name, arr]) => {
            samples[name] = arr;
          });
          setDemoSamples(samples);
        }
      })
      .catch(() => {});
  }, [error]);

  // Load sample data from public if available
  useEffect(() => {
    fetch('/model/landcover_demo_samples.json')
      .then(r => r.json())
      .then(data => {
        if (data.samples) {
          const samples = {};
          Object.entries(data.samples).forEach(([name, arr]) => {
            samples[name] = arr;
          });
          setDemoSamples(samples);
        }
      })
      .catch(() => {});
  }, []);

  // --- Single Raster Functions ---
  const handleRasterUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      setUploadedRaster(file);
      setValidation(null);
      setClassifiedResult(null);
    }
  };

  const validateRaster = async () => {
    if (!uploadedRaster) return;
    setValidating(true);
    try {
      const formData = new FormData();
      formData.append('raster', uploadedRaster);
      const resp = await fetch(`${API_BASE}/landsat/validate`, {
        method: 'POST',
        body: formData,
      });
      const data = await resp.json();
      setValidation(data);
      if (data.valid) {
        success('Raster is compatible with UCI Statlog Landsat model');
      } else {
        warning('Raster validation failed: ' + data.errors.join(', '));
      }
    } catch (e) {
      error('Validation failed: ' + e.message);
    } finally {
      setValidating(false);
    }
  };

  const classifyRaster = async () => {
    if (!uploadedRaster || !validation?.valid) return;
    setClassifying(true);
    try {
      const formData = new FormData();
      formData.append('raster', uploadedRaster);
      const resp = await fetch(`${API_BASE}/landsat/classify/upload`, {
        method: 'POST',
        body: formData,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.detail || 'Classification failed');
      setClassifiedResult(data);
      success('Classification complete!');
      drawClassifiedMap(data);
    } catch (e) {
      error('Classification failed: ' + e.message);
    } finally {
      setClassifying(false);
    }
  };

  const drawClassifiedMap = (result) => {
    const canvas = canvasRef.current;
    if (!canvas || !result.classified_array) return;

    const width = result.width || result.metadata?.width;
    const height = result.height || result.metadata?.height;
    if (!width || !height) return;

    canvas.width = Math.min(width, 800);
    canvas.height = Math.min(height, 600);
    const ctx = canvas.getContext('2d');
    const imageData = ctx.createImageData(canvas.width, canvas.height);

    const scaleX = width / canvas.width;
    const scaleY = height / canvas.height;

    const classified = result.classified_array;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const srcX = Math.floor(x * scaleX);
        const srcY = Math.floor(y * scaleY);
        const label = classified[srcY]?.[srcX] || 0;
        const color = CLASS_COLORS[label] || '#000000';
        const idx = (y * canvas.width + x) * 4;
        const r = parseInt(color.slice(1, 3), 16);
        const g = parseInt(color.slice(3, 5), 16);
        const b = parseInt(color.slice(5, 7), 16);
        imageData.data[idx] = r;
        imageData.data[idx + 1] = g;
        imageData.data[idx + 2] = b;
        imageData.data[idx + 3] = label > 0 ? 255 : 0;
      }
    }
    ctx.putImageData(imageData, 0, 0);
  };

  const downloadClassifiedPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = 'classified-map.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const downloadClassifiedGeoTIFF = async () => {
    if (!classifiedResult) return;
    try {
      const resp = await fetch(`${API_BASE}/landsat/download/classified/classified_map.tif`);
      if (resp.ok) {
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'classified_map.tif';
        link.click();
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      error('Download failed: ' + e.message);
    }
  };

  // --- Transition Functions ---
  const handleOldRasterUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      setRasterOld(file);
      setTransitionResult(null);
    }
  };

  const handleNewRasterUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      setRasterNew(file);
      setTransitionResult(null);
    }
  };

  const analyzeTransition = async () => {
    if (!rasterOld || !rasterNew) {
      error('Please upload both old and recent rasters');
      return;
    }
    setAnalyzingTransition(true);
    try {
      const formData = new FormData();
      formData.append('raster1', rasterOld);
      formData.append('raster2', rasterNew);
      const resp = await fetch(`${API_BASE}/landsat/transition/upload`, {
        method: 'POST',
        body: formData,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.detail || 'Transition analysis failed');
      setTransitionResult(data);
      success('Transition analysis complete!');
      drawTransitionMap(data);
    } catch (e) {
      error('Transition analysis failed: ' + e.message);
    } finally {
      setAnalyzingTransition(false);
    }
  };

  const drawTransitionMap = (result) => {
    const canvas = transitionCanvasRef.current;
    if (!canvas) return;
    canvas.width = 400;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    const imageData = ctx.createImageData(canvas.width, canvas.height);
    for (let i = 0; i < imageData.data.length; i += 4) {
      imageData.data[i] = 100;
      imageData.data[i + 1] = 200;
      imageData.data[i + 2] = 100;
      imageData.data[i + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);
  };

  const clearRaster = () => {
    setUploadedRaster(null);
    setValidation(null);
    setClassifiedResult(null);
  };

  const clearTransition = () => {
    setRasterOld(null);
    setRasterNew(null);
    setTransitionResult(null);
  };

  // Format class distribution for display
  const formatDistribution = (dist) => {
    if (!dist) return [];
    return CLASS_ORDER.map(label => ({
      label: CLASS_LABELS[label],
      color: CLASS_COLORS[label],
      count: dist[label] || 0,
    })).filter(d => d.count > 0);
  };

  // Calculate percentages
  const getTotalPixels = (dist) => {
    if (!dist) return 0;
    return Object.values(dist).reduce((a, b) => a + b, 0);
  };

  if (!meta) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, alignItems: 'center', justifyContent: 'center', height: '300px' }}>
        <Loader2 className='animate-spin' size={48} />
        <p>Loading model metadata...</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Map size={28} /> Multispectral Land-Cover Mapping
          </h1>
          <p style={{ color: 'var(--text-muted)', marginTop: 4 }}>
            UCI Statlog Landsat Satellite dataset - 4-band (Green, Red, NIR, MIR) classification
          </p>
        </div>
        <div className='glass-card' style={{ padding: '12px 16px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          <strong>Model Accuracy:</strong> {(meta.test_accuracy * 100).toFixed(2)}% on official test set (2,000 samples)
          <br />
          <span style={{ color: 'var(--accent-amber)' }}>⚠ 91% accuracy applies only to the original UCI Statlog test dataset</span>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className='glass-card' style={{ padding: '8px', display: 'flex', gap: 8 }}>
        <button
          className={activeTab === 'single' ? 'btn' : 'btn btn-ghost'}
          onClick={() => setActiveTab('single')}
          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
        >
          <Layers size={18} /> Single Raster Classification
        </button>
        <button
          className={activeTab === 'single' ? 'btn' : 'btn btn-ghost'}
          onClick={() => setActiveTab('transition')}
          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
        >
          <RefreshCw size={18} /> Change Detection (Old vs Recent)
        </button>
      </div>

      {/* === SINGLE RASTER TAB === */}
      {activeTab === 'single' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Step 1: Upload & Validate */}
          <div className='glass-card' style={{ padding: '24px' }}>
            <h2 style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileImage size={24} /> Step 1: Upload & Validate GeoTIFF
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24 }}>
              {/* Upload Area */}
              <div className='glass-card' style={{ padding: '24px', border: '2px dashed var(--border-color)', borderRadius: 12, textAlign: 'center' }}>
                <input
                  type='file'
                  accept='.tif,.tiff'
                  onChange={handleRasterUpload}
                  style={{ display: 'none' }}
                  id='raster-upload'
                />
                <label htmlFor='raster-upload' style={{ cursor: 'pointer' }}>
                  {uploadedRaster ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                      <CheckCircle size={48} color='var(--accent-emerald)' />
                      <div>
                        <strong>{uploadedRaster.name}</strong>
                        <br />
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                          {(uploadedRaster.size / 1024 / 1024).toFixed(2)} MB
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                      <FileImage size={48} color='var(--text-muted)' />
                      <p>Drag & drop or click to upload a 4-band GeoTIFF</p>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Max 200 MB • Expected: Green, Red, NIR, MIR bands</p>
                    </div>
                  )}
                </label>
              </div>

              {/* Validation Results */}
              {validation && (
                <div className={glass-card } style={{ padding: '20px', borderWidth: 2 }}>
                  <h3 style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8, color: validation.valid ? 'var(--accent-emerald)' : 'var(--accent-red)' }}>
                    {validation.valid ? (
                      <CheckCircle size={20} />
                    ) : (
                      <XCircle size={20} />
                    )}
                    {validation.valid ? 'Compatible' : 'Incompatible'}
                  </h3>
                  <div style={{ fontSize: '0.85rem', marginBottom: 12 }}>
                    <strong>Metadata:</strong>
                    <ul style={{ margin: '8px 0', paddingLeft: 20 }}>
                      <li>Dimensions: {validation.metadata?.width} × {validation.metadata?.height}</li>
                      <li>Bands: {validation.metadata?.count}</li>
                      <li>Data Type: {validation.metadata?.dtype}</li>
                      <li>CRS: {validation.metadata?.crs || 'None'}</li>
                    </ul>
                  </div>
                  {validation.errors.length > 0 && (
                    <div style={{ color: 'var(--accent-red)', fontSize: '0.85rem', marginBottom: 12 }}>
                      <strong>Errors:</strong>
                      <ul style={{ margin: '4px 0', paddingLeft: 20 }}>
                        {validation.errors.map((e, i) => <li key={i}>{e}</li>)}
                      </ul>
                    </div>
                  )}
                  {validation.warnings.length > 0 && (
                    <div style={{ color: 'var(--accent-amber)', fontSize: '0.85rem', marginBottom: 12 }}>
                      <strong>Warnings:</strong>
                      <ul style={{ margin: '4px 0', paddingLeft: 20 }}>
                        {validation.warnings.map((w, i) => <li key={i}>{w}</li>)}
                      </ul>
                    </div>
                  )}
                  {validation.band_info.length > 0 && (
                    <details style={{ marginTop: 12 }}>
                      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Band Details</summary>
                      <ul style={{ fontSize: '0.8rem', marginTop: 8, paddingLeft: 20 }}>
                        {validation.band_info.map((b, i) => <li key={i}>{b}</li>)}
                      </ul>
                    </details>
                  )}
                </div>
              )}

              {/* Validation Buttons */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <button
                  className='btn'
                  onClick={validateRaster}
                  disabled={!uploadedRaster || validating}
                >
                  {validating ? <Loader2 className='animate-spin' size={16} /> : <Zap size={16} />} Validate Raster
                </button>
                {uploadedRaster && (
                  <button className='btn btn-ghost' onClick={clearRaster}>
                    <Trash2 size={16} /> Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Step 2: Classify */}
          {validation?.valid && (
            <div className='glass-card' style={{ padding: '24px' }}>
              <h2 style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Zap size={24} /> Step 2: Classify Land Cover
              </h2>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
                <button
                  className='btn'
                  onClick={classifyRaster}
                  disabled={classifying}
                >
                  {classifying ? (
                    <> <Loader2 className='animate-spin' size={16} /> Classifying... </>
                  ) : (
                    <> <Zap size={16} /> Run Classification </>
                  )}
                </button>
                <button className='btn btn-ghost' onClick={clearRaster}>
                  <Trash2 size={16} /> Clear
                </button>
              </div>
            </div>
          )}

          {/* Classification Results */}
          {classifiedResult && (
            <div className='glass-card' style={{ padding: '24px' }}>
              <h2 style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Map size={24} /> Classification Results
              </h2>

              {/* Class Distribution */}
              <div style={{ marginBottom: 24 }}>
                <h3 style={{ marginBottom: 12 }}>Class Distribution</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                  {formatDistribution(classifiedResult.class_distribution).map((cls) => (
                    <div key={cls.label} className='glass-card' style={{ padding: '16px', textAlign: 'center', borderLeft: `4px solid ${cls.color}` }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{cls.label}</div>
                      <div style={{ fontSize: '1.5rem', fontWeight: 700, color: cls.color }}>{cls.count.toLocaleString()}</div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                        {((cls.count / getTotalPixels(classifiedResult.class_distribution)) * 100).toFixed(2)}%
                      </div>
                    </div>
                  ))}
                  <div className='glass-card' style={{ padding: '16px', textAlign: 'center', borderLeft: '4px solid var(--text-muted)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Pixels</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{getTotalPixels(classifiedResult.class_distribution).toLocaleString()}</div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>100%</div>
                  </div>
                </div>
              </div>

              {/* Classified Map */}
              <div style={{ marginBottom: 24 }}>
                <h3 style={{ marginBottom: 12 }}>Classified Land-Cover Map</h3>
                <div style={{ position: 'relative', border: '1px solid var(--border-color)', borderRadius: 8, overflow: 'hidden', background: 'var(--bg-secondary)' }}>
                  <canvas ref={setCanvasRef} style={{ display: 'block', maxWidth: '100%', height: 'auto' }} />
                </div>
              </div>

              {/* Legend */}
              <div style={{ marginBottom: 24 }}>
                <h3 style={{ marginBottom: 12 }}>Legend</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                  {CLASS_ORDER.map(label => (
                    <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 20, height: 20, background: CLASS_COLORS[label], border: '1px solid var(--border-color)', borderRadius: 4 }} />
                      <span style={{ fontSize: '0.85rem' }}>{CLASS_LABELS[label]} ({label})</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Download Buttons */}
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button className='btn' onClick={downloadClassifiedPNG}>
                  <Save size={16} /> Download PNG
                </button>
                <button className='btn btn-ghost' onClick={downloadClassifiedGeoTIFF}>
                  <Download size={16} /> Download GeoTIFF
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* === TRANSITION TAB === */}
      {activeTab === 'transition' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div className='glass-card' style={{ padding: '24px' }}>
            <h2 style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <RefreshCw size={24} /> Step 1: Upload Two Compatible Rasters
            </h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>
              Both rasters must pass validation (4 bands, matching CRS/extent/resolution) for pixel-wise transition analysis.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24 }}>
              {/* Old Raster */}
              <div className='glass-card' style={{ padding: '20px', border: '2px dashed var(--border-color)', borderRadius: 12 }}>
                <h3 style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-cyan)' }}>
                  <Eye size={20} /> Old Raster (Time 1)
                </h3>
                <input
                  type='file'
                  accept='.tif,.tiff'
                  onChange={handleOldRasterUpload}
                  style={{ display: 'none' }}
                  id='raster-old'
                />
                <label htmlFor='raster-old' style={{ cursor: 'pointer' }}>
                  {rasterOld ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                      <CheckCircle size={32} color='var(--accent-emerald)' />
                      <strong>{rasterOld.name}</strong>
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        {(rasterOld.size / 1024 / 1024).toFixed(2)} MB
                      </span>
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                      <FileImage size={32} /> Click to upload old raster
                    </div>
                  )}
                </label>
              </div>

              {/* New Raster */}
              <div className='glass-card' style={{ padding: '20px', border: '2px dashed var(--border-color)', borderRadius: 12 }}>
                <h3 style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent-emerald)' }}>
                  <Eye size={20} /> Recent Raster (Time 2)
                </h3>
                <input
                  type='file'
                  accept='.tif,.tiff'
                  onChange={handleNewRasterUpload}
                  style={{ display: 'none' }}
                  id='raster-new'
                />
                <label htmlFor='raster-new' style={{ cursor: 'pointer' }}>
                  {rasterNew ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                      <CheckCircle size={32} color='var(--accent-emerald}' />
                      <strong>{rasterNew.name}</strong>
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        {(rasterNew.size / 1024 / 1024).toFixed(2)} MB
                      </span>
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                      <FileImage size={32} /> Click to upload recent raster
                    </div>
                  )}
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
              <button
                className='btn'
                onClick={analyzeTransition}
                disabled={!rasterOld || !rasterNew || analyzingTransition}
              >
                {analyzingTransition ? (
                  <> <Loader2 className='animate-spin' size={16} /> Analyzing... </>
                ) : (
                  <> <RefreshCw size={16} /> Analyze Transitions </>
                )}
              </button>
              <button className='btn btn-ghost' onClick={clearTransition}>
                <Trash2 size={16} /> Clear Both
              </button>
            </div>
          </div>

          {/* Transition Results */}
          {transitionResult && (
            <div className='glass-card' style={{ padding: '24px' }}>
              <h2 style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                <BarChart2 size={24} /> Transition Analysis Results
              </h2>

              {/* Summary */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, marginBottom: 24 }}>
                <div className='glass-card' style={{ padding: '16px', textAlign: 'center', borderLeft: '4px solid var(--accent-emerald)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Pixels</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{transitionResult.total_pixels?.toLocaleString()}</div>
                </div>
                <div className='glass-card' style={{ padding: '16px', textAlign: 'center', borderLeft: '4px solid var(--accent-emerald)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Stable</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--accent-emerald)' }}>{transitionResult.stable_pixels?.toLocaleString()}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{transitionResult.stable_percentage}%</div>
                </div>
                <div className='glass-card' style={{ padding: '16px', textAlign: 'center', borderLeft: '4px solid var(--accent-red)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Changed</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--accent-red)' }}>{transitionResult.changed_pixels?.toLocaleString()}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{transitionResult.change_percentage}%</div>
                </div>
              </div>

              {/* Per-Class Transitions */}
              <div style={{ marginBottom: 24 }}>
                <h3 style={{ marginBottom: 12 }}>Per-Class Transitions</h3>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-tertiary)' }}>
                        <th style={{ padding: '10px', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Class</th>
                        <th style={{ padding: '10px', textAlign: 'right', borderBottom: '1px solid var(--border-color)' }}>Initial</th>
                        <th style={{ padding: '10px', textAlign: 'right', borderBottom: '1px solid var(--border-color)' }}>Final</th>
                        <th style={{ padding: '10px', textAlign: 'right', borderBottom: '1px solid var(--border-color)' }}>Stable</th>
                        <th style={{ padding: '10px', textAlign: 'right', borderBottom: '1px solid var(--border-color)', color: 'var(--accent-emerald)' }}>Gained</th>
                        <th style={{ padding: '10px', textAlign: 'right', borderBottom: '1px solid var(--border-color)', color: 'var(--accent-red)' }}>Lost</th>
                        <th style={{ padding: '10px', textAlign: 'right', borderBottom: '1px solid var(--border-color)' }}>Net Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transitionResult.class_transitions && Object.entries(transitionResult.class_transitions).map(([className, data]) => (
                        <tr key={className} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ width: 16, height: 16, background: CLASS_COLORS[data.label], border: '1px solid var(--border-color)', borderRadius: 3 }} />
                              <span>{CLASS_LABELS[data.label]}</span>
                            </div>
                          </td>
                          <td style={{ padding: '10px', textAlign: 'right' }}>{data.initial_count.toLocaleString()}</td>
                          <td style={{ padding: '10px', textAlign: 'right' }}>{data.final_count.toLocaleString()}</td>
                          <td style={{ padding: '10px', textAlign: 'right' }}>{data.stable.toLocaleString()}</td>
                          <td style={{ padding: '10px', textAlign: 'right', color: 'var(--accent-emerald)' }}>+{data.gained.toLocaleString()}</td>
                          <td style={{ padding: '10px', textAlign: 'right', color: 'var(--accent-red)' }}>-{data.lost.toLocaleString()}</td>
                          <td style={{ padding: '10px', textAlign: 'right', fontWeight: 600, color: data.net_change >= 0 ? 'var(--accent-emerald)' : 'var(--accent-red)' }}>
                            {data.net_change >= 0 ? '+' : ''}{data.net_change.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Transition Matrix */}
              <details style={{ marginBottom: 24 }}>
                <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Transition Matrix (Rows: From, Columns: To)</summary>
                <div style={{ overflowX: 'auto', marginTop: 12 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-tertiary)' }}>
                        <th style={{ padding: '8px', textAlign: 'center', border: '1px solid var(--border-color)' }}>From \ To</th>
                        {CLASS_ORDER.map(label => (
                          <th key={label} style={{ padding: '8px', textAlign: 'center', border: '1px solid var(--border-color)', background: CLASS_COLORS[label], color: label === 2 ? '#000' : '#fff', fontSize: '0.7rem' }}>
                            {CLASS_LABELS[label]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {transitionResult.transition_matrix && transitionResult.transition_matrix.map((row, i) => (
                        <tr key={i}>
                          <td style={{ padding: '8px', textAlign: 'left', border: '1px solid var(--border-color)', background: CLASS_COLORS[CLASS_ORDER[i]], color: CLASS_ORDER[i] === 2 ? '#000' : '#fff', fontWeight: 600 }}>
                            {CLASS_LABELS[CLASS_ORDER[i]]}
                          </td>
                          {row.map((val, j) => (
                            <td key={j} style={{ padding: '8px', textAlign: 'center', border: '1px solid var(--border-color)', fontWeight: i === j ? 'bold' : 'normal', background: i === j ? 'rgba(0,255,0,0.1)' : undefined }}>
                              {val}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
          )}
        </div>
      )}

      {/* Disclaimer */}
      <div className='glass-card' style={{ padding: '16px', border: '1px solid var(--border-color)', background: 'rgba(251,191,36,0.1)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <AlertTriangle size={20} color='#fbbf24' style={{ flexShrink: 0 }} />
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            <strong>Preliminary Results:</strong> This classification uses a Random Forest model trained on the UCI Statlog Landsat Satellite dataset (sat.trn/sat.tst).
            The model was trained on 4,435 samples and evaluated on the official 2,000-sample test set (sat.tst) with 91% accuracy.
            <br /><br />
            <strong>Limitations:</strong>
            <ul style={{ margin: '8px 0', paddingLeft: 20 }}>
              <li>91% accuracy applies only to the original UCI Statlog test dataset, not to arbitrary imagery</li>
              <li>Model expects 4-band Landsat-like data (Green, Red, NIR, MIR) with 3×3 neighborhood feature extraction</li>
              <li>Results should not be used for land-use decisions, legal boundaries, or environmental compliance</li>
              <li>Real deployment requires calibrated multi-spectral imagery, proper atmospheric correction, and ground truth validation</li>
              <li>Files are processed in memory; downloads are restricted to approved server directories</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
