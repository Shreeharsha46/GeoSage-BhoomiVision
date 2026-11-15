import { useState, useEffect } from 'react';
import { Search, Eye, Trash2, ChevronUp, ChevronDown, Loader2, FileText } from 'lucide-react';
import { getHistory, deleteAnalysis, getAnalysisById } from '../utils/storage';
import { getParcels, addReport, putReport } from '../utils/storage';
import { generateReportPDF } from '../utils/pdf';
import { useToast } from '../context/ToastContext';

export default function HistoryView() {
  const [records, setRecords] = useState([]);
  const [search, setSearch] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'timestamp', direction: 'desc' });
  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const { success, error } = useToast();

  useEffect(() => setRecords(getHistory()), []);

  const filtered = records
    .filter(r => r.id.toLowerCase().includes(search.toLowerCase()) ||
                 (r.parcelId && r.parcelId.toLowerCase().includes(search.toLowerCase())))
    .sort((a, b) => {
      const dir = sortConfig.direction === 'asc' ? 1 : -1;
      const av = a[sortConfig.key];
      const bv = b[sortConfig.key];
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });

  const handleSort = (key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const openDetail = (rec) => {
    setSelected(rec);
    setModalOpen(true);
  };
  const closeModal = () => { setModalOpen(false); setSelected(null); };

  const remove = (id) => {
    if (window.confirm('Delete this analysis record?')) {
      deleteAnalysis(id);
      setRecords(getHistory());
    }
  };

  const generateReport = async (analysis) => {
    try {
      const parcel = getParcels().find(p => p.id === analysis.parcelId);
      const blob = await generateReportPDF(analysis, parcel);
      const saved = await addReport({ analysisId: analysis.id, parcelId: analysis.parcelId });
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
  };

  const fmtDate = (iso) => new Date(iso).toLocaleString();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
{/* Header */}
      <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Analysis History</h2>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Search size={18} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            placeholder="Search by analysis ID or parcel ID…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="glass-card"
            style={{ padding: '8px 12px', border: 'none', background: 'transparent', color: 'var(--text-primary)', outline: 'none', width: '300px' }}
          />
        </label>
      </div>

      {/* Table */}
      <div className="glass-card table-container">
        <table className="data-table">
          <thead>
            <tr>
              {['id', 'parcelId', 'timestamp', 'change_percentage', 'detected_regions'].map(col => (
                <th key={col} style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => handleSort(col === 'change_percentage' ? 'change_percentage' : col)}>
                  {col.replace('_', ' ').replace(/^\w/, c => c.toUpperCase())}
                  {sortConfig.key === (col === 'change_percentage' ? 'change_percentage' : col) && (
                    <span style={{ marginLeft: 6 }}>{sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
                  )}
                </th>
              ))}
              <th style={{ width: 120 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>No analysis records</td></tr>
            ) : (
              filtered.map(r => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>{r.parcelId || '—'}</td>
                  <td>{fmtDate(r.timestamp)}</td>
                  <td>{r.change_percentage?.toFixed(2) ?? '—'}%</td>
                  <td>{r.detected_regions ?? '—'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-ghost" onClick={() => openDetail(r)} aria-label="View"><Eye size={16} /></button>
                      <button className="btn btn-ghost" onClick={() => generateReport(r)} aria-label="Generate PDF"><FileText size={16} /></button>
                      <button className="btn btn-ghost" onClick={() => remove(r.id)} aria-label="Delete"><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Detail Modal */}
      {modalOpen && selected && (
        <div className="glass-card" style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex',
          alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24
        }} onClick={closeModal}>
        <div className="glass-card" style={{ width: '100%', maxWidth: 640, padding: 24, background: 'var(--bg-card)', maxHeight: '80vh', overflow: 'auto' }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3>Analysis Detail – {selected.id}</h3>
            <button className="btn btn-ghost" onClick={closeModal}><Eye size={18} /></button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 16 }}>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Parcel ID</span><div style={{ fontWeight: 600 }}>{selected.parcelId || '—'}</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Timestamp</span><div style={{ fontWeight: 600 }}>{fmtDate(selected.timestamp)}</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Change %</span><div style={{ fontWeight: 600, color: 'var(--accent-emerald)' }}>{selected.change_percentage?.toFixed(2) ?? '—'}%</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Regions</span><div style={{ fontWeight: 600 }}>{selected.detected_regions ?? '—'}</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Method</span><div style={{ fontWeight: 600 }}>{selected.analysis_type || '—'}</div></div>
          </div>
          {selected.highlighted_image && (
            <div>
              <h4 style={{ marginBottom: 8 }}>Highlighted Changes</h4>
              <div className="highlighted-image-wrapper">
                <img src={`data:image/png;base64,${selected.highlighted_image}`} alt="Highlighted changes" />
              </div>
            </div>
          )}
          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn btn-secondary" onClick={closeModal}>Close</button>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}