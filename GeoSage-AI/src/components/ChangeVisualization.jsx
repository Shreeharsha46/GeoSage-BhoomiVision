import { useState } from 'react';
import { Download, X } from 'lucide-react';

export default function ChangeVisualization({ result, onClose }) {
const [opacity, setOpacity] = useState(0.5);
  const [showHeatmap, setShowHeatmap] = useState(true);

  const downloadImage = (b64, filename) => {
    const link = document.createElement('a');
    link.href = `data:image/png;base64,${b64}`;
    link.download = filename;
    link.click();
  };

  if (!result) return null;

  const oldSrc = result.old_image ? `data:image/png;base64,${result.old_image}` : null;
  const newSrc = result.new_image ? `data:image/png;base64,${result.new_image}` : null;
  const heatmapSrc = result.heatmap_image ? `data:image/png;base64,${result.heatmap_image}` : null;
  const highlightedSrc = result.highlighted_image ? `data:image/png;base64,${result.highlighted_image}` : null;

  return (
    <section className="glass-card" style={{ padding: '24px', position: 'relative' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h3 style={{ margin: 0 }}>Change Visualization</h3>
        <button className="btn btn-ghost" onClick={onClose}><X size={18}/></button>
      </div>

      
      {oldSrc && newSrc && (
        <div style={{ position: 'relative', marginBottom: '24px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600 }}>
            Before / After Comparison
          </label>
          <div style={{ position: 'relative', width: '100%', maxWidth: '700px', aspectRatio: '4/3', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
            <img src={oldSrc} alt="Before" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            <div className="slider-container" style={{ position: 'absolute', top: 0, left: 0, width: '50%', height: '100%', overflow: 'hidden' }}>
              <img src={newSrc} alt="After" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={50}
              style={{
                position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
                cursor: 'ew-resize', opacity: 0, zIndex: 2
              }}
              onChange={(e) => {
                const val = e.target.value;
                const container = e.target.previousElementSibling;
                container.style.width = `${val}%`;
              }}
            />
            <div style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(0,0,0,0.6)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.75rem', color: '#fff' }}>Before</div>
            <div style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,0.6)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.75rem', color: '#fff' }}>After</div>
          </div>
        </div>
      )}

      {heatmapSrc && (
        <div style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: '8px' }}>
            <label style={{ fontWeight: 600 }}>Change Heatmap</label>
            <input
              type="checkbox"
              checked={showHeatmap}
              onChange={e => setShowHeatmap(e.target.checked)}
            />
            <span style={{ flex: 1 }}></span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              Opacity
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={opacity}
                onChange={e => setOpacity(parseFloat(e.target.value))}
                style={{ width: '150px' }}
              />
              <span style={{ width: '30px', textAlign: 'right' }}>{Math.round(opacity*100)}%</span>
            </label>
          </div>
          <div style={{ position: 'relative', width: '100%', maxWidth: '700px', aspectRatio: '4/3', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
            {newSrc && <img src={newSrc} alt="Base" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
            {showHeatmap && (
              <img
                src={heatmapSrc}
                alt="Heatmap"
                style={{
                  position: 'absolute', top: 0, left: 0,
                  width: '100%', height: '100%',
                  objectFit: 'cover',
                  opacity,
                  pointerEvents: 'none'
                }}
              />
            )}
          </div>
        </div>
      )}

      
      {highlightedSrc && (
        <div style={{ marginBottom: '24px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontWeight: 600 }}>Highlighted Changes (Red Boxes)</label>
          <div style={{ width: '100%', maxWidth: '700px', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
            <img src={highlightedSrc} alt="Highlighted" style={{ width: '100%', height: 'auto', display: 'block' }} />
          </div>
        </div>
      )}

      
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, marginBottom: 16 }}>
        <div className="glass-card" style={{ padding: 16 }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Changed Pixels</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{result.changed_pixels?.toLocaleString()}</div>
        </div>
        <div className="glass-card" style={{ padding: 16 }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Change %</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--accent-emerald)' }}>{result.change_percentage?.toFixed(2)}%</div>
        </div>
        <div className="glass-card" style={{ padding: 16 }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Detected Regions</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{result.detected_regions}</div>
        </div>
        <div className="glass-card" style={{ padding: 16 }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Alignment</div>
          <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>{result.alignment_note || '—'}</div>
        </div>
      </div>

      
      <div className="glass-card" style={{ padding: 12, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
        <strong>Heatmap Legend:</strong> Low change → Green/Blue tones • Medium → Yellow • High → Red. Colors are relative to pixel intensity difference, not physical area.
      </div>

      
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
        {heatmapSrc && (
          <button className="btn btn-secondary" onClick={() => downloadImage(result.heatmap_image, 'heatmap.png')}>
            <Download size={16} /> Download Heatmap
          </button>
        )}
        {highlightedSrc && (
          <button className="btn btn-secondary" onClick={() => downloadImage(result.highlighted_image, 'highlighted.png')}>
            <Download size={16} /> Download Highlighted
          </button>
        )}
        {oldSrc && (
          <button className="btn btn-ghost" onClick={() => downloadImage(result.old_image, 'old.png')}>
            <Download size={16} /> Download Before
          </button>
        )}
        {newSrc && (
          <button className="btn btn-ghost" onClick={() => downloadImage(result.new_image, 'new.png')}>
            <Download size={16} /> Download After
          </button>
        )}
      </div>
    </section>
  );
}