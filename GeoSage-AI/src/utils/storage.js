// LocalStorage utility for GeoSage AI
// All data is stored in the browser; clearly labelled as sample/demo data.

import { putImage, getImage, putReport, getReport, getAllReports, deleteReport as deleteReportIDB } from './idb';

// Re-export idb functions for convenience
export { putReport, getReport, getAllReports };

const PARCELS_KEY = 'geosage_parcels';
const HISTORY_KEY = 'geosage_analysis_history';
const ALERTS_KEY = 'geosage_boundary_alerts';
const REPORTS_KEY = 'geosage_reports';
const SETTINGS_KEY = 'geosage_settings';

// Default alert thresholds (can be overridden by settings)
export const ALERT_THRESHOLDS = {
  low: 2,      // >0 - 2%
  medium: 10,  // >2 - 10%
  // >10% => high
};

const DEFAULT_ALERT_THRESHOLDS = {
  low: 2,      // >0 - 2%
  medium: 10,  // >2 - 10%
  // >10% => high
};

// Get alert thresholds from settings or use defaults
export function getAlertThresholds() {
  try {
    const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (settings.alerts && settings.alerts.lowThreshold !== undefined && settings.alerts.mediumThreshold !== undefined) {
      return {
        low: settings.alerts.lowThreshold,
        medium: settings.alerts.mediumThreshold,
      };
    }
  } catch {}
  return DEFAULT_ALERT_THRESHOLDS;
}

// Get image analysis settings from localStorage
export function getImageAnalysisSettings() {
  try {
    const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (settings.imageAnalysis) {
      return settings.imageAnalysis;
    }
  } catch {}
  return {
    pixelThreshold: 30,
    blurKernelSize: 5,
    minContourArea: 100,
    eccMaxIter: 100,
    eccEps: 1e-5,
  };
}

// Get data management settings
export function getDataManagementSettings() {
  try {
    const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (settings.dataManagement) {
      return settings.dataManagement;
    }
  } catch {}
  return {
    autoSaveHistory: true,
    maxHistoryItems: 100,
    enableIndexedDB: true,
  };
}

// Get notification settings
export function getNotificationSettings() {
  try {
    const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (settings.notifications) {
      return settings.notifications;
    }
  } catch {}
  return {
    enableToasts: true,
    toastDuration: 4000,
    enableSound: false,
    showDesktopNotifications: false,
  };
}

// Get alert settings
export function getAlertSettings() {
  try {
    const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (settings.alerts) {
      return settings.alerts;
    }
  } catch {}
  return {
    lowThreshold: 2,
    mediumThreshold: 10,
    enableAutoAlerts: true,
    alertRetentionDays: 90,
  };
}

// ---------- Helpers ----------
function read(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function write(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

function severityFromChange(pct) {
  const thresholds = getAlertThresholds();
  if (pct > thresholds.medium) return 'high';
  if (pct > thresholds.low) return 'medium';
  return 'low';
}

// ---------- Parcels ----------
export function getParcels() {
  return read(PARCELS_KEY, [
    { id: 'PRC-001', location: 'Sector 12, Zone A', area: '2.3 ha', status: 'analyzed', _demo: true },
    { id: 'PRC-002', location: 'Sector 7, Zone B', area: '1.8 ha', status: 'pending', _demo: true },
    { id: 'PRC-003', location: 'Sector 19, Zone C', area: '3.1 ha', status: 'alert', _demo: true },
  ]);
}
export function saveParcels(parcels) { write(PARCELS_KEY, parcels); }
export function addParcel(parcel) {
  const parcels = getParcels();
  const newParcel = { ...parcel, id: parcel.id || 'PRC-' + uid().toUpperCase(), _demo: false };
  saveParcels([...parcels, newParcel]);
  return newParcel;
}
export function updateParcel(id, updates) {
  const parcels = getParcels().map(p => (p.id === id ? { ...p, ...updates } : p));
  saveParcels(parcels);
}
export function deleteParcel(id) {
  const parcels = getParcels().filter(p => p.id !== id);
  saveParcels(parcels);
}

// ---------- Analysis History ----------
export function getHistory() { return read(HISTORY_KEY, []); }
export function saveHistory(history) { write(HISTORY_KEY, history); }

export async function addAnalysis(record) {
  const settings = getDataManagementSettings();
  if (!settings.autoSaveHistory) {
    return { ...record, id: 'ANL-' + uid().toUpperCase(), timestamp: new Date().toISOString(), saved: false };
  }
  
  const history = getHistory();
  const {
    old_image,
    new_image,
    heatmap_image,
    highlighted_image,
    ...meta
  } = record;

  const analysisId = 'ANL-' + uid().toUpperCase();
  const timestamp = record.timestamp || new Date().toISOString();
  const newRecord = { ...meta, id: analysisId, timestamp };

  await Promise.all([
    putImage(analysisId + '_old', old_image),
    putImage(analysisId + '_new', new_image),
    putImage(analysisId + '_heatmap', heatmap_image),
    putImage(analysisId + '_highlight', highlighted_image),
  ]);

  // Enforce max history items
  let newHistory = [newRecord, ...history];
  const maxItems = getDataManagementSettings().maxHistoryItems;
  if (newHistory.length > maxItems) {
    newHistory = newHistory.slice(0, maxItems);
  }

  saveHistory(newHistory);
  return { ...newRecord, saved: true };
}

export function getHistorySync() { return read(HISTORY_KEY, []); }
export async function getAnalysisImages(analysisId) {
  const [old_image, new_image, heatmap_image, highlighted_image] = await Promise.all([
    getImage(analysisId + '_old'),
    getImage(analysisId + '_new'),
    getImage(analysisId + '_heatmap'),
    getImage(analysisId + '_highlight'),
  ]);
  return { old_image, new_image, heatmap_image, highlighted_image };
}

export function getAnalysisById(id) { return getHistory().find(r => r.id === id); }
export function deleteAnalysis(id) { saveHistory(getHistory().filter(r => r.id !== id)); }

// ---------- Boundary Alerts ----------
export function getAlerts() { return read(ALERTS_KEY, []); }
export function saveAlerts(alerts) { write(ALERTS_KEY, alerts); }

export function enforceAlertRetention() {
  const settings = getAlertSettings();
  const retentionDays = settings.alertRetentionDays;
  const cutoff = Date.now() - (retentionDays * 24 * 60 * 60 * 1000);
  const alerts = getAlerts();
  const filtered = alerts.filter(a => new Date(a.timestamp).getTime() > cutoff);
  if (filtered.length !== alerts.length) {
    saveAlerts(filtered);
  }
  return filtered;
}

export function addAlert(alert) {
  enforceAlertRetention();
  const alerts = getAlerts();
  const newAlert = {
    ...alert,
    id: 'ALT-' + uid().toUpperCase(),
    timestamp: alert.timestamp || new Date().toISOString(),
    status: 'new',
  };
  saveAlerts([newAlert, ...alerts]);
  return newAlert;
}

export function updateAlert(id, updates) {
  const alerts = getAlerts().map(a => (a.id === id ? { ...a, ...updates } : a));
  saveAlerts(alerts);
}

export function deleteAlert(id) {
  saveAlerts(getAlerts().filter(a => a.id !== id));
}

export function maybeCreateAlertFromAnalysis(analysis) {
  const pct = analysis.change_percentage ?? 0;
  if (pct <= 0) return null;
  const existing = getAlerts().find(a => a.analysisId === analysis.id);
  if (existing) return existing;
  const severity = severityFromChange(pct);
  return addAlert({
    parcelId: analysis.parcelId,
    analysisId: analysis.id,
    change_percentage: pct,
    detected_regions: analysis.detected_regions ?? 0,
    severity,
    message: 'Pixel-change analysis indicates ' + pct.toFixed(2) + '% difference (' + severity + ' severity). This is a preliminary indicator, not a confirmed encroachment.',
  });
}

// ---------- Reports ----------
export function getReports() { return read(REPORTS_KEY, []); }
export function saveReports(reports) { write(REPORTS_KEY, reports); }

export async function addReport(reportMeta) {
  const reports = getReports();
  const id = 'RPT-' + uid().toUpperCase();
  const timestamp = new Date().toISOString();
  const fullReport = { id, timestamp, ...reportMeta };
  saveReports([fullReport, ...reports]);
  return fullReport;
}

export async function deleteReport(id) {
  const reports = getReports().filter(r => r.id !== id);
  saveReports(reports);
  await deleteReportIDB(id);
}

// ---------- Data Management ----------
export async function clearDemoData() {
  const parcels = getParcels();
  const userParcels = parcels.filter(p => !p._demo);
  saveParcels(userParcels);
  saveHistory([]);
  saveAlerts([]);
  saveReports([]);
  return { success: true, message: 'Demo data cleared successfully' };
}

