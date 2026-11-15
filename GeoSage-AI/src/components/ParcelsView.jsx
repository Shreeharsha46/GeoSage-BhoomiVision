import { useState, useEffect } from 'react';
import { Search, Plus, Edit, Trash2, ChevronUp, ChevronDown } from 'lucide-react';
import { getParcels, addParcel, updateParcel, deleteParcel } from '../utils/storage';

export default function ParcelsView() {
  const [parcels, setParcels] = useState([]);
  const [search, setSearch] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'id', direction: 'asc' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ id: '', location: '', area: '', status: 'pending' });

  useEffect(() => setParcels(getParcels()), []);

  const filtered = parcels
    .filter(p => p.id.toLowerCase().includes(search.toLowerCase()) ||
                 p.location.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const dir = sortConfig.direction === 'asc' ? 1 : -1;
      if (a[sortConfig.key] < b[sortConfig.key]) return -1 * dir;
      if (a[sortConfig.key] > b[sortConfig.key]) return 1 * dir;
      return 0;
    });

  const handleSort = (key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ id: '', location: '', area: '', status: 'pending' });
    setModalOpen(true);
  };
  const openEdit = (p) => {
    setEditing(p);
    setForm({ id: p.id, location: p.location, area: p.area, status: p.status });
    setModalOpen(true);
  };
  const closeModal = () => setModalOpen(false);

  const submit = (e) => {
    e.preventDefault();
    if (editing) {
      updateParcel(editing.id, { location: form.location, area: form.area, status: form.status });
    } else {
      addParcel({ location: form.location, area: form.area, status: form.status });
    }
    setParcels(getParcels());
    closeModal();
  };

  const remove = (id) => {
    if (window.confirm('Delete this parcel?')) {
      deleteParcel(id);
      setParcels(getParcels());
    }
  };

  const statusColors = {
    pending: 'var(--accent-cyan)',
    analyzed: 'var(--accent-emerald)',
    alert: '#ef4444',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
{/* Header */}
      <div className="glass-card" style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Parcel Management</h2>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Search size={18} style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Search by ID or location…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="glass-card"
              style={{ padding: '8px 12px', border: 'none', background: 'transparent', color: 'var(--text-primary)', outline: 'none', width: '260px' }}
            />
          </label>
          <button className="btn btn-primary" onClick={openCreate}><Plus size={18} /> Add Parcel</button>
        </div>
      </div>

      {/* Table */}
      <div className="glass-card table-container">
        <table className="data-table">
          <thead>
            <tr>
              {['id', 'location', 'area', 'status'].map(col => (
                <th key={col} style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => handleSort(col)}>
                  {col.charAt(0).toUpperCase() + col.slice(1)}
                  {sortConfig.key === col && (
                    <span style={{ marginLeft: 6 }}>{sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</span>
                  )}
                </th>
              ))}
              <th style={{ width: 100 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>No parcels found</td></tr>
            ) : (
              filtered.map(p => (
                <tr key={p.id}>
                  <td>{p.id}</td>
                  <td>{p.location}</td>
                  <td>{p.area}</td>
                  <td>
                    <span className="severity-badge" style={{ background: `${statusColors[p.status] || 'var(--accent-cyan)'}20`, color: statusColors[p.status] || 'var(--accent-cyan)', borderColor: `${statusColors[p.status] || 'var(--accent-cyan)'}40` }}>
                      {p.status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn btn-ghost" onClick={() => openEdit(p)} aria-label="Edit"><Edit size={16} /></button>
                      <button className="btn btn-ghost" onClick={() => remove(p.id)} aria-label="Delete"><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
{/* Modal */}
      {modalOpen && (
        <div className="glass-card" style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex',
          alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24
        }} onClick={closeModal}>
        <form onSubmit={submit} className="glass-card" style={{ width: '100%', maxWidth: 420, padding: 24, background: 'var(--bg-card)' }} onClick={e => e.stopPropagation()}>
          <h3 style={{ marginBottom: 16 }}>{editing ? 'Edit Parcel' : 'Create Parcel'}</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>Parcel ID</label>
              <input
                value={form.id}
                onChange={e => setForm({...form, id: e.target.value})}
                disabled={!!editing}
                className="glass-card"
                style={{ width: '100%', padding: '10px 12px', border: 'none', background: 'var(--bg-secondary)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', outline: 'none' }}
                placeholder="Auto-generated if empty"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>Location</label>
              <input
                value={form.location}
                onChange={e => setForm({...form, location: e.target.value})}
                className="glass-card"
                style={{ width: '100%', padding: '10px 12px', border: 'none', background: 'var(--bg-secondary)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', outline: 'none' }}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>Area (e.g., 2.3 ha)</label>
              <input
                value={form.area}
                onChange={e => setForm({...form, area: e.target.value})}
                className="glass-card"
                style={{ width: '100%', padding: '10px 12px', border: 'none', background: 'var(--bg-secondary)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', outline: 'none' }}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>Status</label>
              <select
                value={form.status}
                onChange={e => setForm({...form, status: e.target.value})}
                className="glass-card"
                style={{ width: '100%', padding: '10px 12px', border: 'none', background: 'var(--bg-secondary)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', outline: 'none' }}
              >
                <option value="pending">Pending</option>
                <option value="analyzed">Analyzed</option>
                <option value="alert">Alert</option>
              </select>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={closeModal}>Cancel</button>
              <button type="submit" className="btn btn-primary">{editing ? 'Save' : 'Create'}</button>
            </div>
          </div>
        </form>
        </div>
      )}
    </div>
  );
}