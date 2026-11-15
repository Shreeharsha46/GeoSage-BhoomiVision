import { CheckCircle, AlertTriangle, XCircle, TrendingUp, AlertOctagon } from 'lucide-react';

export default function ResultCard({ result, highlightedImage }) {
  if (!result) return null;

  const getStatus = () => {
    if (result.change_percentage > 10) return { label: 'High Change', type: 'warning' };
    if (result.change_percentage > 2) return { label: 'Moderate Change', type: 'info' };
    return { label: 'Minimal Change', type: 'success' };
  };

  const status = getStatus();
  const confidence = Math.min(95, Math.max(60, 100 - result.change_percentage * 2));

  return (
    <section className="glass-card result-card" aria-labelledby="result-title">
      <header className="result-header">
        <h2 id="result-title" className="result-title">Analysis Results</h2>
        <span className={`status-badge ${status.type}`}>{status.label}</span>
      </header>

      {result.alignment_note && result.alignment_note.toLowerCase().includes('failed') && (
        <div className="glass-card" style={{ marginBottom: 12, padding: 12, background: 'rgba(239,68,68,0.1)', border: '1px solid #ef4444', display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertOctagon size={18} color="#ef4444" />
          <span style={{ color: '#ef4444', fontWeight: 600 }}>
            ⚠️ Image alignment failed – the change map is computed on un‑aligned data and must not be interpreted as geographic change.
          </span>
        </div>
      )}

      <div className="result-metrics">
        <div className="metric">
          <span className="metric-label">Changed Pixels</span>
          <span className="metric-value">{result.changed_pixels?.toLocaleString() || '—'}</span>
        </div>
        <div className="metric">
          <span className="metric-label">Change %</span>
          <span className="metric-value">{result.change_percentage?.toFixed(2) || '—'}%</span>
        </div>
        <div className="metric">
          <span className="metric-label">Regions Detected</span>
          <span className="metric-value">{result.detected_regions || '—'}</span>
        </div>
        <div className="metric">
          <span className="metric-label">Method</span>
          <span className="metric-value" style={{ fontSize: '0.875rem', fontWeight: 500 }}>{result.analysis_type || '—'}</span>
        </div>
      </div>

      <div className="metric">
        <span className="metric-label">Confidence Score</span>
        <div className="confidence-bar" role="progressbar" aria-valuenow={confidence} aria-valuemin={0} aria-valuemax={100} aria-label={`Confidence ${confidence}%`}>
          <div className="confidence-fill" style={{ width: `${confidence}%` }}></div>
        </div>
        <span style={{ fontSize: '0.875rem', color: 'var(--accent-emerald)', fontWeight: 600 }}>{confidence}%</span>
      </div>

      {highlightedImage && (
        <div className="highlighted-panel">
          <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>Highlighted Changes (Recent Image)</h3>
          <div className="highlighted-image-wrapper">
            <img src={highlightedImage} alt="Highlighted land changes" />
          </div>
        </div>
      )}
    </section>
  );
}