import { useState, useEffect } from 'react';
import { Download, Eye, Trash2, FileText } from 'lucide-react';
import { getReports, deleteReport, getParcels, getHistory, addReport, getReport, putReport } from '../utils/storage';
import { generateReportPDF } from '../utils/pdf';
import { useToast } from '../context/ToastContext';

export default function ReportsView() {
const [reports, setReports] = useState([]);
  const [previewUrl, setPreviewUrl] = useState(null);
  const { success, error, info } = useToast();

  useEffect(() => setReports(getReports()), []);

  const handlePreview = async (report) => {
    // try to get stored PDF blob
    let blob = await getReport(report.id);
    if (!blob) {
      const analysis = getHistory().find(a => a.id === report.analysisId);
      const parcel = getParcels().find(p => p.id === report.parcelId);
      if (!analysis) { error('Analysis not found'); return; }
      try {
        blob = await generateReportPDF(analysis, parcel);
        await putReport({ id: report.id, blob });
      } catch (e) {
        error('Failed to generate PDF preview');
        return;
      }
    }
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
  };

  const handleDownload = async (report) => {
    let blob = await getReport(report.id);
    if (!blob) {
      const analysis = getHistory().find(a => a.id === report.analysisId);
      const parcel = getParcels().find(p => p.id === report.parcelId);
      if (!analysis) { error('Analysis not found'); return; }
      try {
        blob = await generateReportPDF(analysis, parcel);
        await putReport({ id: report.id, blob });
      } catch (e) {
        error('Failed to download report');
        return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.id}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
    success('Report downloaded');
  };

  const handleDelete = (id) => {
    if (window.confirm('Delete this report record?')) {
      deleteReport(id);
      setReports(getReports());
      success('Report deleted');
    }
  };

  const handleGenerate = async (analysisId) => {
    const analysis = getHistory().find(a => a.id === analysisId);
    const parcel = getParcels().find(p => p.id === analysis?.parcelId);
    if (!analysis) { error('Analysis not found'); return; }
    try {
      const blob = await generateReportPDF(analysis, parcel);
      const saved = await addReport({ analysisId, parcelId: analysis.parcelId });
      await putReport({ id: saved.id, blob });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${saved.id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      setReports(getReports());
      success('Report generated and downloaded');
    } catch (e) {
      error('Failed to generate report');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>PDF Reports</h2>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{reports.length} report(s)</span>
      </div>

      <div className="glass-card table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>Report ID</th>
              <th>Parcel ID</th>
              <th>Analysis ID</th>
              <th>Date</th>
              <th style={{ width: 180 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {reports.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>No reports generated yet.</td></tr>
            ) : (
              reports.map(r => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>{r.parcelId}</td>
                  <td>{r.analysisId}</td>
                  <td>{new Date(r.timestamp).toLocaleString()}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-ghost" onClick={() => handlePreview(r)} aria-label="Preview"><Eye size={16} /></button>
                      <button className="btn btn-ghost" onClick={() => handleDownload(r)} aria-label="Download"><Download size={16} /></button>
                      <button className="btn btn-ghost" onClick={() => handleDelete(r.id)} aria-label="Delete"><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="glass-card" style={{ padding: '20px 24px' }}>
        <h3 style={{ marginBottom: 12 }}>Generate Report from Completed Analysis</h3>
        <p style={{ color: 'var(--text-muted)', marginBottom: 16, fontSize: '0.9rem' }}>Select an analysis to create a PDF report.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          {getHistory().slice(0, 10).map(a => (
            <button key={a.id} className="btn btn-secondary" onClick={() => handleGenerate(a.id)} style={{ flex: '1 1 200px' }}>
              <FileText size={16} /> {a.id} – {a.parcelId}
            </button>
          ))}
        </div>
      </div>

      {previewUrl && (
        <div className="glass-card" style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex',
          alignItems: 'center', justifyContent: 'center', zIndex: 300, padding: 24
        }} onClick={() => { URL.revokeObjectURL(previewUrl); setPreviewUrl(null); }}>
          <iframe src={previewUrl} style={{ width: '90%', height: '90%', border: 'none', borderRadius: 'var(--radius-lg)' }} title="Report Preview" onClick={e=>e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}