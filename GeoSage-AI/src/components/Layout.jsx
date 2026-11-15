import { useState, useEffect } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import DashboardView from './DashboardView';
import ParcelsView from './ParcelsView';
import HistoryView from './HistoryView';
import AlertsView from './AlertsView';
import MapView from './MapView';
import ReportsView from './ReportsView';
import LandCoverView from './LandCoverView';
import SettingsView from './SettingsView';
import { useToast } from '../context/ToastContext';

const pageTitles = {
  dashboard: 'Dashboard',
  map: 'GIS Map',
  landcover: 'Land Cover',
  parcels: 'Parcels',
  alerts: 'Alerts',
  history: 'History',
  reports: 'Reports',
  settings: 'Settings',
};

function Placeholder({ title, desc }) {
  return (
    <div className="glass-card empty-state" style={{ minHeight: '400px' }}>
      <h2 className="empty-state-title">{title}</h2>
      <p className="empty-state-desc">{desc}</p>
    </div>
  );
}

export default function Layout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activePage, setActivePage] = useState('dashboard');
  const { toasts, dismissToast } = useToast();

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 1024) setSidebarOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardView />;
      case 'map':
        return <MapView />;
      case 'landcover':
        return <LandCoverView />;
      case 'parcels':
        return <ParcelsView />;
      case 'history':
        return <HistoryView />;
      case 'alerts':
        return <AlertsView />;
      case 'reports':
        return <ReportsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <>
      <Sidebar
        active={activePage}
        onNavigate={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />
      <Header
        onMenuClick={() => setSidebarOpen(!sidebarOpen)}
        pageTitle={pageTitles[activePage] || 'GeoSage AI'}
        sidebarCollapsed={sidebarCollapsed}
      />
      <main className={`main-content ${sidebarCollapsed ? 'shifted' : ''}`} role="main">
        {renderPage()}
      </main>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            zIndex: 99,
            display: window.innerWidth <= 1024 ? 'block' : 'none',
          }}
        />
      )}

      {/* Toast container */}
      <div className="toast-container" role="region" aria-label="Notifications">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type}`} role="alert">
            <span className="toast-message">{t.message}</span>
            <button className="toast-close" onClick={() => dismissToast(t.id)} aria-label="Dismiss">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
        ))}
      </div>
    </>
  );
}