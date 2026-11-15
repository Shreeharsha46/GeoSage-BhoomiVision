import { useState, useEffect } from 'react';
import { Search, Filter, ChevronUp, ChevronDown, Eye, CheckCircle, XCircle, Bell } from 'lucide-react';
import { getAlerts, updateAlert, deleteAlert, ALERT_THRESHOLDS } from '../utils/storage';
import { useToast } from '../context/ToastContext';

export default function AlertsView() {
  const [alerts, setAlerts] = useState([]);
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortConfig, setSortConfig] = useState({ key: 'timestamp', direction: 'desc' });
  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const { success, error, info } = useToast();

  useEffect(() => setAlerts(getAlerts()), []);

  const filtered = alerts
    .filter(a =>
      (a.id.toLowerCase().includes(search.toLowerCase()) ||
        (a.parcelId && a.parcelId.toLowerCase().includes(search.toLowerCase()))) &&
      (severityFilter === 'all' || a.severity === severityFilter) &&
      (statusFilter === 'all' || a.status === statusFilter)
    )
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

  const openDetail = (alert) => { setSelected(alert); setModalOpen(true); };
  const closeModal = () => { setModalOpen(false); setSelected(null); };

  const markReviewed = (id) => {
    updateAlert(id, { status: 'reviewed' });
    setAlerts(getAlerts());
    info('Alert marked as reviewed.');
  };
  const markDismissed = (id) => {
    updateAlert(id, { status: 'dismissed' });
    setAlerts(getAlerts());
    info('Alert dismissed.');
  };
  const remove = (id) => {
    if (window.confirm('Delete this alert permanently?')) {
      deleteAlert(id);
      setAlerts(getAlerts());
      success('Alert deleted.');
    }
  };

  const fmtDate = (iso) => new Date(iso).toLocaleString();

  const severityBadgeClass = (sev) => ({
    low: 'severity-low',
    medium: 'severity-medium',
    high: 'severity-high',
  }[sev] || 'severity-low');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
{/* Header with filters */}
      <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Boundary Alerts</h2>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Search size={18} style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Search by alert ID or parcel ID…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="glass-card"
              style={{ padding: '8px 12px', border: 'none', background: 'transparent', color: 'var(--text-primary)', outline: 'none', width: '260px' }}
            />
          </label>
          <select value={severityFilter} onChange={e => setSeverityFilter(e.target.value)} className="glass-card" style={{ padding: '8px 12px', border: 'none', background: 'var(--bg-secondary)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', outline: 'none' }}>
            <option value="all">All Severities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="glass-card" style={{ padding: '8px 12px', border: 'none', background: 'var(--bg-secondary)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', outline: 'none' }}>
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="reviewed">Reviewed</option>
            <option value="dismissed">Dismissed</option>
          </select>
        </div>
      </div>

      {/* Threshold info */}
      <div className="glass-card" style={{ padding: '12px 20px', fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <span>{'Thresholds (configurable): Low >0‑' + ALERT_THRESHOLDS.low + '% • Medium >' + ALERT_THRESHOLDS.low + '‑' + ALERT_THRESHOLDS.medium + '% • High >' + ALERT_THRESHOLDS.medium + '%'}</span>
        <span>Alerts are preliminary pixel‑change indicators, not confirmed encroachments.</span>
      </div>

      {/* Table */}
      <div className="glass-card table-container">
        <table className="data-table">
          <thead>
            <tr>
              {['id', 'parcelId', 'timestamp', 'change_percentage', 'detected_regions', 'severity', 'status'].map(col => (
                <th key={col} style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => handleSort(col)}>
                  {col.replace('_', ' ').replace(/^\w/, c => c.toUpperCase())}
                  {sortConfig.key === col && (
                    <span style={{ marginLeft: 6 }}>{sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
                  )}
                </th>
              ))}
              <th style={{ width: 180 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>No alerts match the current filters.</td></tr>
            ) : (
              filtered.map(a => (
                <tr key={a.id}>
                  <td>{a.id}</td>
                  <td>{a.parcelId || '—'}</td>
                  <td>{fmtDate(a.timestamp)}</td>
                  <td>{a.change_percentage?.toFixed(2) ?? '—'}%</td>
                  <td>{a.detected_regions ?? '—'}</td>
                  <td>
                    <span className={`severity-badge ${severityBadgeClass(a.severity)}`}>{a.severity.toUpperCase()}</span>
                  </td>
                  <td>
                    <span className={`severity-badge ${a.status === 'new' ? 'severity-high' : a.status === 'reviewed' ? 'severity-low' : 'severity-medium'}`}>
                      {a.status.charAt(0).toUpperCase() + a.status.slice(1)}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button className="btn btn-ghost" onClick={() => openDetail(a)} aria-label="View"><Eye size={16} /></button>
                      {a.status === 'new' && (
                        <>
                          <button className="btn btn-ghost" onClick={() => markReviewed(a.id)} aria-label="Mark reviewed"><CheckCircle size={16} /></button>
                          <button className="btn btn-ghost" onClick={() => markDismissed(a.id)} aria-label="Dismiss"><XCircle size={16} /></button>
                        </>
                      )}
                      <button className="btn btn-ghost" onClick={() => remove(a.id)} aria-label="Delete"><XCircle size={16} /></button>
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
        <div className="glass-card" style={{ width: '100%', maxWidth: 720, padding: 24, background: 'var(--bg-card)', maxHeight: '85vh', overflow: 'auto' }} onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3>Alert Detail – {selected.id}</h3>
            <button className="btn btn-ghost" onClick={closeModal}><Bell size={18} /></button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 16 }}>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Parcel ID</span><div style={{ fontWeight: 600 }}>{selected.parcelId || '—'}</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Analysis ID</span><div style={{ fontWeight: 600 }}>{selected.analysisId || '—'}</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Timestamp</span><div style={{ fontWeight: 600 }}>{fmtDate(selected.timestamp)}</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Change %</span><div style={{ fontWeight: 600, color: 'var(--accent-emerald)' }}>{selected.change_percentage?.toFixed(2) ?? '—'}%</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Regions</span><div style={{ fontWeight: 600 }}>{selected.detected_regions ?? '—'}</div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Severity</span><div style={{ fontWeight: 600 }}><span className={`severity-badge ${severityBadgeClass(selected.severity)}`}>{selected.severity.toUpperCase()}</span></div></div>
            <div><span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Status</span><div style={{ fontWeight: 600 }}><span className={`severity-badge ${selected.status === 'new' ? 'severity-high' : selected.status === 'reviewed' ? 'severity-low' : 'severity-medium'}`}>{selected.status.charAt(0).toUpperCase() + selected.status.slice(1)}</span></div></div>
          </div>
          <div style={{ marginBottom: 16 }}>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', display: 'block', marginBottom: 4 }}>Message</span>
            <p style={{ whiteSpace: 'pre-wrap' }}>{selected.message}</p>
          </div>
          {selected.highlighted_image && (
            <div>
              <h4 style={{ marginBottom: 8 }}>Highlighted Changes (from analysis)</h4>
              <div className="highlighted-image-wrapper">
                <img src={`data:image/png;base64,${selected.highlighted_image}`} alt="Highlighted changes" />
              </div>
            </div>
          )}
          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button className="btn btn-secondary" onClick={closeModal}>Close</button>
          </div>
        </div>
        </div>
      )}
    </div>
  );
}