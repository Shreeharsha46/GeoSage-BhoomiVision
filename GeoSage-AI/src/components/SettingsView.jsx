import { useState, useCallback } from 'react';
import {
  Sun, Moon, MapPin, Zap, AlertTriangle,
  Database, Bell, Info, Save, RotateCcw, Download,
  Upload, Trash2, ChevronDown, Monitor, Map as MapIcon,
  Image, Bell as BellIcon, HelpCircle, ExternalLink,
    
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';

const BASE_LAYERS = ['OpenStreetMap', 'Satellite (Esri)'];

function SectionCard({ title, description, icon: Icon, children, collapsible = true, defaultOpen = true }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="glass-card settings-section" style={{"marginBottom": 16}}>
      <div
        className="settings-section-header"
        onClick={() => collapsible && setIsOpen(!isOpen)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '16px 20px',
          cursor: collapsible ? 'pointer' : 'default',
          borderBottom: collapsible ? '1px solid var(--border-color)' : 'none',
        }}
      >
        <div style={{
          width: 40, height: 40, borderRadius: 'var(--radius-md)',
          background: 'linear-gradient(135deg, var(--accent-emerald), var(--accent-cyan))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Icon size={20} color="white" />
        </div>
        <div style={{"flex": 1}}>
          <h3 style={{"fontSize": "1rem", "fontWeight": 600, "color": "var(--text-primary)"}}>{title}</h3>
          <p style={{"fontSize": "0.8rem", "color": "var(--text-muted)", "marginTop": 2}}>{description}</p>
        </div>
        {collapsible && (
          <ChevronDown size={20} color="var(--text-muted)" style={{"transition": "transform var(--transition-fast)", "transform": isOpen ? 'rotate(180deg)' : 'rotate(0deg)'}} />
        )}
      </div>
      <div style={{"display": isOpen ? 'block' : 'none'}}>
        <div style={{"padding": "20px"}}>{children}</div>
      </div>
    </div>
  );
}

function SettingRow({ label, description, children, style }) {
  return (
    <div className="setting-row" style={{"display": "flex", "flexDirection": "column", "gap": 8, "marginBottom": 20, ...style}}>
      <div style={{"display": "flex", "alignItems": "center", "justifyContent": "space-between", "gap": 12}}>
        <div>
          <label style={{"fontSize": "0.875rem", "fontWeight": 500, "color": "var(--text-primary)"}}>{label}</label>
          {description && <p style={{"fontSize": "0.75rem", "color": "var(--text-muted)", "marginTop": 2}}>{description}</p>}
        </div>
        <div style={{"flexShrink": 0}}>{children}</div>
      </div>
    </div>
  );
}
function Toggle({ checked, onChange, disabled, size = 'medium' }) {
  const sizes = {
    small: { w: 36, h: 20, thumb: 16 },
    medium: { w: 48, h: 26, thumb: 22 },
    large: { w: 60, h: 32, thumb: 28 },
  };
  const s = sizes[size];
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      style={{
        width: s.w, height: s.h, borderRadius: s.h / 2,
        background: checked ? 'var(--accent-emerald)' : 'var(--border-color)',
        border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
        position: 'relative', transition: 'all var(--transition-fast)',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <span style={{
        position: 'absolute', top: 2, left: checked ? s.w - s.thumb - 2 : 2,
        width: s.thumb, height: s.thumb, borderRadius: '50%',
        background: 'white', boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
        transition: 'left var(--transition-fast)',
      }} />
    </button>
  );
}

function Select({ value, onChange, options, disabled, style }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      style={{
        padding: '8px 12px', borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
        color: 'var(--text-primary)', fontSize: '0.875rem',
        minWidth: 180, cursor: disabled ? 'not-allowed' : 'pointer',
        outline: 'none', appearance: 'none',
        backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b8d7a' stroke-width='2'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E\")",
        backgroundRepeat: 'no-repeat', backgroundPosition: 'right 10px center',
        paddingRight: 36, ...style,
      }}
    >
      {options.map(opt => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  );
}

function NumberInput({ value, onChange, min, max, step, disabled, unit, style }) {
  return (
    <div style={{"display": "flex", "alignItems": "center", "gap": 8, ...style}}>
      <input
        type="number"
        value={value}
        onChange={(e) => {
          const val = parseFloat(e.target.value);
          if (!isNaN(val)) onChange(Math.max(min, Math.min(max, val)));
        }}
        onBlur={(e) => {
          const val = parseFloat(e.target.value);
          if (isNaN(val)) onChange(min);
        }}
        min={min} max={max} step={step} disabled={disabled}
        style={{
          width: 80, padding: '8px 10px', borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
          color: 'var(--text-primary)', fontSize: '0.875rem',
          outline: 'none', opacity: disabled ? 0.5 : 1,
        }}
      />
      {unit && <span style={{"fontSize": "0.8rem", "color": "var(--text-muted)"}}>{unit}</span>}
    </div>
  );
}

function CoordinateInput({ value, onChange, label, disabled }) {
  return (
    <div style={{"display": "flex", "alignItems": "center", "gap": 8}}>
      <span style={{"fontSize": "0.75rem", "color": "var(--text-muted)", "width": 20}}>{label}</span>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        step="0.001"
        disabled={disabled}
        style={{
          flex: 1, padding: '8px 10px', borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-color)', background: 'var(--bg-secondary)',
          color: 'var(--text-primary)', fontSize: '0.875rem', outline: 'none',
          opacity: disabled ? 0.5 : 1,
        }}
      />
    </div>
  );
}
function ActionButton({ label, onClick, icon: Icon, variant = 'primary', disabled, style }) {
  const variants = {
    primary: { bg: 'var(--accent-emerald)', color: 'white', border: 'none' },
    secondary: { bg: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' },
    danger: { bg: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)' },
    ghost: { bg: 'transparent', color: 'var(--text-secondary)', border: 'none' },
  };
  const v = variants[variant];
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8,
        padding: '10px 16px', borderRadius: 'var(--radius-md)',
        fontSize: '0.875rem', fontWeight: 500, cursor: disabled ? 'not-allowed' : 'pointer',
        transition: 'all var(--transition-fast)', opacity: disabled ? 0.5 : 1,
        background: v.bg, color: v.color, border: v.border, ...style,
      }}
    >
      {Icon && <Icon size={16} />}
      {label}
    </button>
  );
}

function Divider() {
  return <hr style={{"border": "none", "borderTop": "1px solid var(--border-color)", "margin": "16px 0"}} />;
}
export default function SettingsView() {
  const { settings, updateSettings, resetSettings, resetAllSettings, exportSettings, importSettings, clearDemoData } = useSettings();
  const { success, error, info, warning } = useToast();
  const { theme, toggleTheme } = useTheme();
  const [importFile, setImportFile] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleThemeChange = useCallback((newTheme) => {
    if (theme !== newTheme) toggleTheme();
    updateSettings('appearance', { theme: newTheme });
  }, [theme, toggleTheme, updateSettings]);

  const handleImport = useCallback(async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const result = await importSettings(file);
      success(result.message);
      e.target.value = '';
    } catch (err) {
      error(err.message);
    }
  }, [importSettings, success, error]);

  const handleClearDemo = useCallback(async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      warning('Click again to confirm clearing all demo data');
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    try {
      const result = await clearDemoData();
      success(result.message);
      setConfirmClear(false);
    } catch (err) {
      error('Failed to clear demo data: ' + err.message);
    }
  }, [clearDemoData, success, error, warning, confirmClear]);

  return (
    <div className="settings-view" style={{"maxWidth": 900, "margin": "0 auto"}}>
      <div style={{"display": "flex", "alignItems": "center", "justifyContent": "space-between", "marginBottom": 24, "flexWrap": "wrap", "gap": 16}}>
        <div>
          <h1 style={{"fontSize": "1.75rem", "fontWeight": 700, "color": "var(--text-primary)"}}>Settings</h1>
          <p style={{"fontSize": "0.875rem", "color": "var(--text-muted)", "marginTop": 4}}>Manage application preferences and configuration</p>
        </div>
        <div style={{"display": "flex", "gap": 12}}>
          <ActionButton label="Reset All" onClick={() => { if (window.confirm('Reset all settings to defaults?')) resetAllSettings(); }} icon={RotateCcw} variant="secondary" />
          <ActionButton label="Export" onClick={exportSettings} icon={Download} variant="secondary" />
          <ActionButton label="Import" onClick={() => document.getElementById('settings-import').click()} icon={Upload} variant="primary" />
          <input id="settings-import" type="file" accept=".json" onChange={handleImport} style={{"display": "none"}} />
        </div>
      </div>

      <div style={{"display": "grid", "gap": 16}}>
        <SectionCard title="Appearance" description="Theme, animations, and visual preferences" icon={Monitor}>
          <SettingRow
            label="Color Theme"
            description="Choose between dark and light mode"
          >
            <div style={{"display": "flex", "gap": 8}}>
              <button
                onClick={() => handleThemeChange('dark')}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '10px 16px', borderRadius: 'var(--radius-md)',
                  border: `2px solid ${settings.appearance.theme === 'dark' ? 'var(--accent-emerald)' : 'var(--border-color)'}`,
                  background: settings.appearance.theme === 'dark' ? 'rgba(34,197,94,0.1)' : 'var(--bg-secondary)',
                  color: 'var(--text-primary)', cursor: 'pointer', transition: 'all var(--transition-fast)',
                }}
              >
                <Moon size={16} /> Dark
              </button>
              <button
                onClick={() => handleThemeChange('light')}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '10px 16px', borderRadius: 'var(--radius-md)',
                  border: `2px solid ${settings.appearance.theme === 'light' ? 'var(--accent-emerald)' : 'var(--border-color)'}`,
                  background: settings.appearance.theme === 'light' ? 'rgba(34,197,94,0.1)' : 'var(--bg-secondary)',
                  color: 'var(--text-primary)', cursor: 'pointer', transition: 'all var(--transition-fast)',
                }}
              >
                <Sun size={16} /> Light
              </button>
            </div>
          </SettingRow>

          <SettingRow
            label="Animations"
            description="Enable smooth transitions and hover effects"
          >
            <Toggle checked={settings.appearance.animations} onChange={(v) => updateSettings('appearance', { animations: v })} />
          </SettingRow>

          <SettingRow
            label="Reduced Motion"
            description="Disable all animations for accessibility (overrides animations setting)"
          >
            <Toggle checked={settings.appearance.reducedMotion} onChange={(v) => updateSettings('appearance', { reducedMotion: v })} />
          </SettingRow>

          <Divider />
          <ActionButton label="Reset Appearance" onClick={() => resetSettings('appearance')} icon={RotateCcw} variant="ghost" style={{"fontSize": "0.8rem", "padding": "6px 12px"}} />
        </SectionCard>

        <SectionCard title="GIS Map" description="Default map layer, zoom, and center coordinates" icon={MapIcon}>
          <SettingRow
            label="Default Base Layer"
            description="The map layer shown when opening the GIS Map page"
          >
            <Select
              value={settings.gisMap.defaultLayer}
              onChange={(v) => updateSettings('gisMap', { defaultLayer: v })}
              options={BASE_LAYERS.map(l => ({ value: l, label: l }))}
            />
          </SettingRow>

          <SettingRow
            label="Default Zoom Level"
            description="Initial zoom when opening the map (1-19)"
          >
            <NumberInput value={settings.gisMap.defaultZoom} onChange={(v) => updateSettings('gisMap', { defaultZoom: v })} min={1} max={19} step={1} />
          </SettingRow>

          <SettingRow
            label="Default Center Coordinates"
            description="Initial map center [latitude, longitude]"
          >
            <div style={{"display": "flex", "gap": 12, "flexWrap": "wrap"}}>
              <CoordinateInput
                label="Lat"
                value={settings.gisMap.defaultCenter[0]}
                onChange={(v) => updateSettings('gisMap', { defaultCenter: [v, settings.gisMap.defaultCenter[1]] })}
              />
              <CoordinateInput
                label="Lng"
                value={settings.gisMap.defaultCenter[1]}
                onChange={(v) => updateSettings('gisMap', { defaultCenter: [settings.gisMap.defaultCenter[0], v] })}
              />
            </div>
          </SettingRow>

          <SettingRow
            label="Show Scale Control"
            description="Display the scale bar on the map"
          >
            <Toggle checked={settings.gisMap.showScaleControl} onChange={(v) => updateSettings('gisMap', { showScaleControl: v })} />
          </SettingRow>

          <SettingRow
            label="Show Attribution"
            description="Display map data attribution"
          >
            <Toggle checked={settings.gisMap.showAttribution} onChange={(v) => updateSettings('gisMap', { showAttribution: v })} />
          </SettingRow>

          <Divider />
          <ActionButton label="Reset GIS Map" onClick={() => resetSettings('gisMap')} icon={RotateCcw} variant="ghost" style={{"fontSize": "0.8rem", "padding": "6px 12px"}} />
        </SectionCard>
        <SectionCard title="Image Analysis" description="Pixel change detection thresholds and processing parameters (connected to FastAPI backend)" icon={Image}>
          <div style={{"padding": "12px", "background": "rgba(6,182,212,0.1)", "border": "1px solid rgba(6,182,212,0.3)", "borderRadius": "var(--radius-md)", "marginBottom": 16, "display": "flex", "alignItems": "flex-start", "gap": 10}}>
            <Zap size={20} color="var(--accent-cyan)" style={{"flexShrink": 0, "marginTop": 2}} />
            <div style={{"fontSize": "0.8rem", "color": "var(--text-secondard)"}}>
              <strong>Backend Connection:</strong> These parameters are sent to the FastAPI <code>/analyze</code> endpoint for pixel change detection.
              The threshold determines sensitivity - lower values detect more changes, higher values detect only significant differences.
            </div>
          </div>

          <SettingRow
            label="Pixel Difference Threshold"
            description="Threshold (0-255) for binary change mask. Lower = more sensitive. Sent to FastAPI as 'threshold' parameter."
          >
            <NumberInput value={settings.imageAnalysis.pixelThreshold} onChange={(v) => updateSettings('imageAnalysis', { pixelThreshold: v })} min={1} max={255} step={1} />
          </SettingRow>

          <SettingRow
            label="Gaussian Blur Kernel Size"
            description="Odd number (3, 5, 7...) for pre-processing blur. Sent to FastAPI as 'blur_kernel' parameter."
          >
            <NumberInput value={settings.imageAnalysis.blurKernelSize} onChange={(v) => updateSettings('imageAnalysis', { blurKernelSize: v | 1 })} min={3} max={15} step={2} />
          </SettingRow>

          <SettingRow
            label="Minimum Contour Area"
            description="Minimum pixel area for a change region to be counted. Sent to FastAPI as 'min_contour_area' parameter."
          >
            <NumberInput value={settings.imageAnalysis.minContourArea} onChange={(v) => updateSettings('imageAnalysis', { minContourArea: v })} min={10} max={10000} step={10} unit="px²" />
          </SettingRow>

          <Divider />
          <p style={{"fontSize": "0.8rem", "color": "var(--text-muted)", "marginBottom": 12}}>ECC Alignment Parameters (Advanced)</p>

          <SettingRow
            label="ECC Max Iterations"
            description="Maximum iterations for image alignment convergence"
          >
            <NumberInput value={settings.imageAnalysis.eccMaxIter} onChange={(v) => updateSettings('imageAnalysis', { eccMaxIter: v })} min={10} max={500} step={10} />
          </SettingRow>

          <SettingRow
            label="ECC Epsilon"
            description="Convergence threshold for ECC alignment"
          >
            <NumberInput value={settings.imageAnalysis.eccEps} onChange={(v) => updateSettings('imageAnalysis', { eccEps: v })} min={1e-7} max={1e-3} step={1e-6} />
          </SettingRow>

          <Divider />
          <ActionButton label="Reset Image Analysis" onClick={() => resetSettings('imageAnalysis')} icon={RotateCcw} variant="ghost" style={{"fontSize": "0.8rem", "padding": "6px 12px"}} />
        </SectionCard>
        <SectionCard title="Alerts" description="Severity thresholds and alert behavior" icon={AlertTriangle}>
          <SettingRow
            label="Low Severity Threshold"
            description="Change percentage > this value = Low severity (green)"
          >
            <NumberInput value={settings.alerts.lowThreshold} onChange={(v) => updateSettings('alerts', { lowThreshold: v })} min={0} max={50} step={0.5} unit="%" />
          </SettingRow>

          <SettingRow
            label="Medium Severity Threshold"
            description="Change percentage > this value = Medium severity (amber)"
          >
            <NumberInput value={settings.alerts.mediumThreshold} onChange={(v) => updateSettings('alerts', { mediumThreshold: v })} min={0} max={100} step={0.5} unit="%" />
          </SettingRow>

          <SettingRow
            label="High Severity"
            description="Change percentage > medium threshold = High severity (red). This is automatic."
          >
            <div style={{"display": "flex", "alignItems": "center", "gap": 8, "padding": "8px 12px", "background": "rgba(239,68,68,0.1)", "border": "1px solid rgba(239,68,68,0.3)", "borderRadius": "var(--radius-md)", "color": "#ef4444", "fontSize": "0.875rem"}}>
              <span>{'>'} {settings.alerts.mediumThreshold}%</span>
            </div>
          </SettingRow>

          <Divider />

          <SettingRow
            label="Auto-create Alerts"
            description="Automatically create alerts when analysis detects changes"
          >
            <Toggle checked={settings.alerts.enableAutoAlerts} onChange={(v) => updateSettings('alerts', { enableAutoAlerts: v })} />
          </SettingRow>

          <SettingRow
            label="Alert Retention"
            description="Days to keep alerts before auto-archiving"
          >
            <NumberInput value={settings.alerts.alertRetentionDays} onChange={(v) => updateSettings('alerts', { alertRetentionDays: v })} min={7} max={365} step={1} unit="days" />
          </SettingRow>

          <Divider />
          <ActionButton label="Reset Alerts" onClick={() => resetSettings('alerts')} icon={RotateCcw} variant="ghost" style={{"fontSize": "0.8rem", "padding": "6px 12px"}} />
        </SectionCard>
        <SectionCard title="Data Management" description="Export, import, and clear application data" icon={Database}>
          <SettingRow
            label="Auto-save History"
            description="Automatically save analysis results to history"
          >
            <Toggle checked={settings.dataManagement.autoSaveHistory} onChange={(v) => updateSettings('dataManagement', { autoSaveHistory: v })} />
          </SettingRow>

          <SettingRow
            label="Max History Items"
            description="Maximum number of analysis records to keep in localStorage"
          >
            <NumberInput value={settings.dataManagement.maxHistoryItems} onChange={(v) => updateSettings('dataManagement', { maxHistoryItems: v })} min={10} max={1000} step={10} />
          </SettingRow>

          <SettingRow
            label="Enable IndexedDB"
            description="Use IndexedDB for storing large images (recommended)"
          >
            <Toggle checked={settings.dataManagement.enableIndexedDB} onChange={(v) => updateSettings('dataManagement', { enableIndexedDB: v })} />
          </SettingRow>

          <Divider />

          <div style={{"display": "flex", "flexWrap": "wrap", "gap": 12, "marginBottom": 8}}>
            <ActionButton label="Export All Data" onClick={exportSettings} icon={Download} variant="secondary" />
            <ActionButton label="Import Data" onClick={() => document.getElementById('data-import').click()} icon={Upload} variant="secondary" />
            <input id="data-import" type="file" accept=".json" onChange={handleImport} style={{"display": "none"}} />
          </div>

          <p style={{"fontSize": "0.8rem", "color": "var(--text-muted)", "marginBottom": 12}}>
            Exports settings only. For full data backup, use the browser's developer tools to export localStorage and IndexedDB.
          </p>

          <Divider />

          <div style={{"padding": "16px", "background": "rgba(239,68,68,0.05)", "border": "1px solid rgba(239,68,68,0.2)", "borderRadius": "var(--radius-md)"}}>
            <div style={{"display": "flex", "alignItems": "flex-start", "gap": 12, "marginBottom": 12}}>
              <AlertTriangle size={20} color="#ef4444" style={{"flexShrink": 0}} />
              <div style={{"flex": 1}}>
                <strong style={{"color": "var(--text-primary)"}}>Danger Zone</strong>
                <p style={{"fontSize": "0.8rem", "color": "var(--text-muted)", "marginTop": 4}}>
                  This will permanently delete all demo/sample data (parcels, history, alerts, reports).
                  User-created data will be preserved. This action cannot be undone.
                </p>
              </div>
            </div>
            <ActionButton
              label={confirmClear ? 'Click Again to Confirm' : 'Clear Demo Data'}
              onClick={handleClearDemo}
              icon={Trash2}
              variant="danger"
              disabled={!confirmClear}
            />
          </div>

          <Divider />
          <ActionButton label="Reset Data Management" onClick={() => resetSettings('dataManagement')} icon={RotateCcw} variant="ghost" style={{"fontSize": "0.8rem", "padding": "6px 12px"}} />
        </SectionCard>
        <SectionCard title="Notifications" description="Toast and notification preferences" icon={BellIcon}>
          <SettingRow
            label="Enable Toast Notifications"
            description="Show in-app toast messages for actions and alerts"
          >
            <Toggle checked={settings.notifications.enableToasts} onChange={(v) => updateSettings('notifications', { enableToasts: v })} />
          </SettingRow>

          <SettingRow
            label="Toast Duration"
            description="How long toasts stay visible (milliseconds)"
          >
            <NumberInput value={settings.notifications.toastDuration} onChange={(v) => updateSettings('notifications', { toastDuration: v })} min={1000} max={10000} step={500} unit="ms" />
          </SettingRow>

          <SettingRow
            label="Enable Sound"
            description="Play a subtle sound when toasts appear"
          >
            <Toggle checked={settings.notifications.enableSound} onChange={(v) => updateSettings('notifications', { enableSound: v })} />
          </SettingRow>

          <SettingRow
            label="Desktop Notifications"
            description="Request permission for browser desktop notifications"
          >
            <Toggle checked={settings.notifications.showDesktopNotifications} onChange={(v) => updateSettings('notifications', { showDesktopNotifications: v })} />
          </SettingRow>

          <Divider />
          <ActionButton label="Reset Notifications" onClick={() => resetSettings('notifications')} icon={RotateCcw} variant="ghost" style={{"fontSize": "0.8rem", "padding": "6px 12px"}} />
        </SectionCard>

        <SectionCard title="About" description="Version information and technologies used" icon={HelpCircle} collapsible={false}>
          <div style={{"display": "grid", "gridTemplateColumns": "repeat(auto-fit, minmax(200px, 1fr))", "gap": 16, "marginBottom": 24}}>
            <div className="glass-card" style={{"padding": "20px", "textAlign": "center", "border": "1px solid var(--border-color)"}}><div style={{"fontSize": "2.5rem", "fontWeight": 800, "color": "var(--accent-emerald)", "lineHeight": 1}}>{settings.about.version}</div><div style={{"fontSize": "0.8rem", "color": "var(--text-muted)", "marginTop": 4}}>Current Version</div></div>
            <div className="glass-card" style={{"padding": "20px", "textAlign": "center", "border": "1px solid var(--border-color)"}}><div style={{"fontSize": "1.25rem", "fontWeight": 600, "color": "var(--text-primary)", "lineHeight": 1}}>{settings.about.buildDate}</div><div style={{"fontSize": "0.8rem", "color": "var(--text-muted)", "marginTop": 4}}>Build Date</div></div>
            <div className="glass-card" style={{"padding": "20px", "textAlign": "center", "border": "1px solid var(--border-color)"}}><div style={{"fontSize": "1.25rem", "fontWeight": 600, "color": "var(--text-primary)", "lineHeight": 1}}>{settings.about.technologies.length}</div><div style={{"fontSize": "0.8rem", "color": "var(--text-muted)", "marginTop": 4}}>Technologies</div></div>
          </div>

          <div style={{"marginBottom": 24}}>
            <h4 style={{"fontSize": "0.875rem", "fontWeight": 600, "color": "var(--text-secondary)", "marginBottom": 12}}>Technologies</h4>
            <div style={{"display": "flex", "flexWrap": "wrap", "gap": 8}}>
              {settings.about.technologies.map((tech, i) => (
                <span key={i} style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '6px 12px', borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-secondary)', border: '1px solid var(--border-color)',
                  fontSize: '0.75rem', color: 'var(--text-secondary)',
                }}>
                  <span style={{"fontWeight": 600}}>{tech.name}</span>
                  <span style={{"color": "var(--text-muted)"}}>{tech.version}</span>
                </span>
              ))}
            </div>
          </div>

          <Divider />

          <div style={{"display": "flex", "flexWrap": "wrap", "gap": 12, "alignItems": "center"}}>
            <p style={{"fontSize": "0.8rem", "color": "var(--text-muted)"}}>
              GeoSage AI - Land Change Detection & Verification Platform
            </p>
            <div style={{"display": "flex", "gap": 8}}>
              <a href="https://github.com" target="_blank" rel="noopener noreferrer" style={{"color": "var(--text-muted)", "transition": "color var(--transition-fast)"}} onMouseOver={(e) => e.target.style.color = 'var(--accent-emerald)'} onMouseOut={(e) => e.target.style.color = 'var(--text-muted)'}><ExternalLink size={18} /></a>
              <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" style={{"color": "var(--text-muted)", "transition": "color var(--transition-fast)"}} onMouseOver={(e) => e.target.style.color = 'var(--accent-cyan)'} onMouseOut={(e) => e.target.style.color = 'var(--text-muted)'}><ExternalLink size={18} /></a>
              <a href="https://twitter.com" target="_blank" rel="noopener noreferrer" style={{"color": "var(--text-muted)", "transition": "color var(--transition-fast)"}} onMouseOver={(e) => e.target.style.color = 'var(--accent-gold)'} onMouseOut={(e) => e.target.style.color = 'var(--text-muted)'}><ExternalLink size={18} /></a>
            </div>
          </div>
        </SectionCard>

      </div>
    </div>
  );
}
