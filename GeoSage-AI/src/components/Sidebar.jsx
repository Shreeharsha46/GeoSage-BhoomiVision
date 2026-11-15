import { useState } from 'react';
import {
  LayoutDashboard,
  Search,
  MapPin,
  AlertTriangle,
  FileText,
  Settings,
  ChevronLeft,
  ChevronRight,
  Globe,
  Layers,
  History,
  Map,
  Leaf,
} from 'lucide-react';

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'map', label: 'GIS Map', icon: Map },
  { id: 'landcover', label: 'Land Cover', icon: Leaf },
  { id: 'parcels', label: 'Parcels', icon: MapPin },
  { id: 'alerts', label: 'Alerts', icon: AlertTriangle },
  { id: 'history', label: 'History', icon: History },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ active, onNavigate, collapsed, onToggleCollapse }) {
  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`} role="navigation" aria-label="Main navigation">
      <div className="sidebar-header">
        <div className="sidebar-logo" aria-hidden="true">
          <Globe size={20} color="white" />
        </div>
        <span className="sidebar-title">GeoSage AI</span>
      </div>

      <nav className="sidebar-nav" aria-label="Sidebar navigation">
        {navItems.map(item => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={20} aria-hidden="true" />
              <span className="nav-label">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <button
          className="nav-item"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          style={{ justifyContent: 'center' }}
        >
          {collapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
          {!collapsed && <span className="nav-label">Collapse</span>}
        </button>
      </div>
    </aside>
  );
}