import { useState, useEffect } from 'react';
import { Loader2, RefreshCw, TrendingUp, Image, ChevronDown, Bell, Check, X, FileText } from 'lucide-react';
import UploadCard from './UploadCard';
import ResultCard from './ResultCard';
import StatCard from './StatCard';
import ChangeVisualization from './ChangeVisualization';
import { useToast } from '../context/ToastContext';
import { getParcels, getHistory, addAnalysis, updateParcel, getAlerts, maybeCreateAlertFromAnalysis, addReport, putReport } from '../utils/storage';
import { generateReportPDF } from '../utils/pdf';
import { useSettings } from '../context/SettingsContext';

const API_URL = 'http://127.0.0.1:8000/analyze';

export default function DashboardView() {
  const [oldFile, setOldFile] = useState(null);
  const [newFile, setNewFile] = useState(null);
  const [oldPreview, setOldPreview] = useState(null);
  const [newPreview, setNewPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [highlightedImage, setHighlightedImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [parcels, setParcels] = useState([]);
  const [selectedParcelId, setSelectedParcelId] = useState('');
  const { success, error } = useToast();
  const { settings } = useSettings();
  const [showChangeVis, setShowChangeVis] = useState(false);

  // Load parcels for select and stats
  useEffect(() => {
    const p = getParcels();
    setParcels(p);
    if (p.length && !selectedParcelId) setSelectedParcelId(p[0].id);
  }, [selectedParcelId]);

  // Compute stats from storage
  const totalParcels = parcels.length;
  const analyzedParcels = parcels.filter(p => p.status === 'analyzed').length;
  const history = getHistory();
  const detectedChanges = history.reduce((sum, r) => sum + (r.detected_regions || 0), 0);
  const boundaryAlerts = parcels.filter(p => p.status === 'alert').length;

  // Alerts stats
  const alerts = getAlerts();
  const totalAlerts = alerts.length;
  const newAlerts = alerts.filter(a => a.status === 'new').length;
  const recentAlerts = alerts.slice(0, 5); // newest first

  const handleFileSelect = (file, setter, previewSetter) => {
    if (!file.type.startsWith('image/')) { error('Please select a valid image.'); return; }
    if (file.size > 10 * 1024 * 1024) { error('Maximum image size is 10 MB.'); return; }
    setter(file);
    setResult(null);
    setHighlightedImage(null);
    const reader = new FileReader();
    reader.onload = () => previewSetter(reader.result);
    reader.readAsDataURL(file);
  };

  const clearFile = (which) => {
    if (which === 'old') { setOldFile(null); setOldPreview(null); }
    else { setNewFile(null); setNewPreview(null); }
    setResult(null); setHighlightedImage(null);
  };

  const analyzeLand = async () => {
    if (!oldFile || !newFile) { error('Upload both satellite images.'); return; }
    if (!selectedParcelId) { error('Select a parcel first.'); return; }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('old_image', oldFile);
      formData.append('new_image', newFile);
      // Include image analysis settings from user preferences
      formData.append('threshold', settings.imageAnalysis.pixelThreshold);
      formData.append('blur_kernel', settings.imageAnalysis.blurKernelSize);
      formData.append('min_contour_area', settings.imageAnalysis.minContourArea);
      formData.append('ecc_max_iter', settings.imageAnalysis.eccMaxIter);
      formData.append('ecc_eps', settings.imageAnalysis.eccEps);

      const response = await fetch(API_URL, { method: 'POST', body: formData });
      const data = await response.json();

      if (!response.ok) throw new Error(data.detail || 'Analysis failed.');

      setResult(data);
      if (data.highlighted_image) {
        setHighlightedImage(`data:image/png;base64,${data.highlighted_image}`);
      }

      // Save to history with parcel link
      const savedAnalysis = addAnalysis({
        parcelId: selectedParcelId,
        ...data,
        highlighted_image: data.highlighted_image,
      });

      // Generate alert if change % > 0
      const alert = maybeCreateAlertFromAnalysis(savedAnalysis);
      if (alert) {
        success(`Alert generated: ${alert.severity.toUpperCase()} severity (${alert.change_percentage.toFixed(2)}% change).`);
      }

      // Update parcel status to analyzed
      updateParcel(selectedParcelId, { status: 'analyzed' });
      setParcels(getParcels());

      success('Analysis completed and saved!');
    } catch (err) {
      error(err.message || 'Backend connection failed.');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Parcel selector */}
      <div className="glass-card" style={{ padding: '16px 24px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
          Parcel:
          <select
            value={selectedParcelId}
            onChange={e => setSelectedParcelId(e.target.value)}
            className="glass-card"
            style={{ padding: '8px 12px', border: 'none', background: 'var(--bg-secondary)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', outline: 'none', minWidth: 220 }}
          >
            {parcels.map(p => <option key={p.id} value={p.id}>{p.id} – {p.location}</option>)}
          </select>
        </label>
      </div>

      {/* Stats overview */}
      <div className="dashboard-grid" role="region" aria-label="Key metrics">
        <StatCard label="Total Parcels" value={totalParcels.toLocaleString()} trend={0} icon={<TrendingUp size={24} />} iconColor="var(--accent-emerald)" />
        <StatCard label="Analyzed Parcels" value={analyzedParcels.toLocaleString()} trend={0} icon={<TrendingUp size={24} />} iconColor="var(--accent-cyan)" />
        <StatCard label="Detected Changes" value={detectedChanges.toLocaleString()} trend={0} icon={<TrendingUp size={24} />} iconColor="var(--accent-gold)" />
        <StatCard label="Boundary Alerts" value={boundaryAlerts.toLocaleString()} trend={0} icon={<TrendingUp size={24} />} iconColor="#ef4444" />
        <StatCard label="Total Alerts" value={totalAlerts.toLocaleString()} trend={0} icon={<Bell size={24} />} iconColor="var(--accent-cyan)" />
        <StatCard label="New Alerts" value={newAlerts.toLocaleString()} trend={0} icon={<Bell size={24} />} iconColor="var(--accent-gold)" />
      </div>

      {/* Recent Alerts */}
      <div className="glass-card" style={{ padding: '20px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Recent Alerts</h3>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{recentAlerts.length} of {totalAlerts}</span>
        </div>
        {recentAlerts.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '16px' }}>No alerts yet. Run an analysis to generate alerts.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {recentAlerts.map(a => (
              <div key={a.id} className="glass-card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className={`severity-badge ${a.severity === 'high' ? 'severity-high' : a.severity === 'medium' ? 'severity-medium' : 'severity-low'}`}>
                    {a.severity.toUpperCase()}
                  </span>
                  <div>
                    <div style={{ fontWeight: 600 }}>{a.parcelId} • {new Date(a.timestamp).toLocaleString()}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{a.change_percentage.toFixed(2)}% change • {a.detected_regions} regions</div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{a.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upload section */}
      <div className="section-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
        <UploadCard title="Old Satellite Image" preview={oldPreview} onSelect={f => handleFileSelect(f, setOldFile, setOldPreview)} onRemove={() => clearFile('old')} disabled={loading} />
        <UploadCard title="Recent Satellite Image" preview={newPreview} onSelect={f => handleFileSelect(f, setNewFile, setNewPreview)} onRemove={() => clearFile('new')} disabled={loading} />
      </div>

      {/* Analyze button */}
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <button className="btn btn-primary" onClick={analyzeLand} disabled={loading || !oldFile || !newFile} style={{ minWidth: 280, padding: '16px 32px', fontSize: '1rem' }}>
          {loading ? (<> <Loader2 className="animate-spin" size={20} /> Analyzing...</>) : (<> <RefreshCw size={20} /> Analyze Land Changes </>)}
        </button>
      </div>

      {/* Results */}
      {result && (
        <>
          <ResultCard result={result} highlightedImage={highlightedImage} />
          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'center', gap: 12 }}>
            <button className="btn btn-secondary" onClick={() => setShowChangeVis(true)}>
              Open Change Visualization
            </button>
            <button className="btn btn-secondary" onClick={async () => {
              try {
                const parcel = getParcels().find(p => p.id === selectedParcelId);
                const blob = await generateReportPDF(result, parcel);
                const saved = await addReport({ analysisId: result.id, parcelId: selectedParcelId });
                // store PDF blob in IndexedDB
                await putReport({ id: saved.id, blob });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${saved.id}.pdf`;
                a.click();
                URL.revokeObjectURL(url);
                success('Report generated and downloaded');
              } catch (e) {
                error('Failed to generate report');
              }
            }}>
              <FileText size={16} /> Generate PDF Report
            </button>
          </div>
        </>
      )}
      {showChangeVis && (
        <ChangeVisualization result={result} onClose={() => setShowChangeVis(false)} />
      )}

      {!result && !loading && !oldFile && !newFile && (
        <div className="glass-card empty-state" style={{ padding: '60px 24px' }}>
          <Image size={64} style={{ opacity: 0.3 }} />
          <h3 className="empty-state-title">Ready to Analyze</h3>
          <p className="empty-state-desc">Select a parcel, upload an old and a recent satellite image, then click Analyze.</p>
        </div>
      )}
    </div>
  );
}