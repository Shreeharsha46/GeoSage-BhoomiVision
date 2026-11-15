import { describe, it, expect, beforeEach, vi } from 'vitest';
import { 
  getParcels, addParcel, updateParcel, deleteParcel,
  getHistory, addAnalysis, getAlerts, addAlert,
  getAlertThresholds, getImageAnalysisSettings,
  getDataManagementSettings, getAlertSettings,
  enforceAlertRetention, maybeCreateAlertFromAnalysis,
  getReports, addReport
} from '../utils/storage';

// Mock IndexedDB putImage to avoid IDBRequest errors in jsdom
vi.mock('../utils/idb', () => ({
  putImage: vi.fn().mockResolvedValue(undefined),
  getImage: vi.fn().mockResolvedValue(null),
  putReport: vi.fn().mockResolvedValue(undefined),
  getReport: vi.fn().mockResolvedValue(null),
  getAllReports: vi.fn().mockResolvedValue([]),
  deleteReport: vi.fn().mockResolvedValue(undefined),
}));

describe('Parcel CRUD', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('adds a parcel', () => {
    const p = addParcel({ location: 'Test Zone', area: '1 ha', status: 'pending' });
    expect(p.id).toMatch(/^PRC-/);
    const all = getParcels();
    expect(all.length).toBe(4); // 3 demo + 1 new
  });

  it('updates a parcel', () => {
    const p = addParcel({ location: 'Test Zone', area: '1 ha', status: 'pending' });
    updateParcel(p.id, { status: 'analyzed' });
    expect(getParcels().find(x => x.id === p.id).status).toBe('analyzed');
  });

  it('deletes a parcel', () => {
    const p = addParcel({ location: 'Test Zone', area: '1 ha', status: 'pending' });
    deleteParcel(p.id);
    expect(getParcels().find(x => x.id === p.id)).toBeUndefined();
  });
});

describe('History Persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('stores and retrieves analysis history', async () => {
    const analysis = {
      parcelId: 'PRC-001',
      change_percentage: 12.5,
      detected_regions: 3,
      status: 'success',
      old_image: '',
      new_image: '',
      heatmap_image: '',
      highlighted_image: ''
    };
    const saved = await addAnalysis(analysis);
    expect(saved.id).toMatch(/^ANL-/);
    expect(saved.parcelId).toBe('PRC-001');
    
    const history = getHistory();
    expect(history.length).toBe(1);
    expect(history[0].change_percentage).toBe(12.5);
  });
});

describe('Alert Thresholds & Severity', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('uses default alert thresholds', () => {
    const thresholds = getAlertThresholds();
    expect(thresholds.low).toBe(2);
    expect(thresholds.medium).toBe(10);
  });

  it('uses custom alert thresholds from settings', async () => {
    localStorage.setItem('geosage_settings', JSON.stringify({
      alerts: { lowThreshold: 5, mediumThreshold: 20 }
    }));
    vi.resetModules();
    const { getAlertThresholds: getAlertThresholdsNew } = await import('../utils/storage');
    
    const thresholds = getAlertThresholdsNew();
    expect(thresholds.low).toBe(5);
    expect(thresholds.medium).toBe(20);
  });

  it('creates alert from analysis with correct severity', async () => {
    localStorage.setItem('geosage_settings', JSON.stringify({
      alerts: { lowThreshold: 2, mediumThreshold: 10, enableAutoAlerts: true }
    }));
    vi.resetModules();
    const { maybeCreateAlertFromAnalysis: mca, getAlerts: ga } = await import('../utils/storage');
    
    const alert = mca({ id: 'ANL-001', parcelId: 'PRC-001', change_percentage: 15, detected_regions: 2 });
    expect(alert).not.toBeNull();
    expect(alert.severity).toBe('high');
    
    const alerts = ga();
    expect(alerts.length).toBe(1);
    expect(alerts[0].parcelId).toBe('PRC-001');
  });

  it('does not create duplicate alert for same analysis', async () => {
    localStorage.setItem('geosage_settings', JSON.stringify({
      alerts: { lowThreshold: 2, mediumThreshold: 10, enableAutoAlerts: true }
    }));
    vi.resetModules();
    const { maybeCreateAlertFromAnalysis: mca, getAlerts: ga } = await import('../utils/storage');
    
    mca({ id: 'ANL-001', parcelId: 'PRC-001', change_percentage: 15, detected_regions: 2 });
    const alert2 = mca({ id: 'ANL-001', parcelId: 'PRC-001', change_percentage: 15, detected_regions: 2 });
    
    expect(alert2).not.toBeNull();
    expect(alert2.id).toBe(alert2.id); // Same alert returned
    expect(ga().length).toBe(1);
  });
});

describe('Alert Retention', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('enforces alert retention days', async () => {
    localStorage.setItem('geosage_settings', JSON.stringify({
      alerts: { alertRetentionDays: 30 }
    }));
    vi.resetModules();
    const { addAlert, enforceAlertRetention, getAlerts } = await import('../utils/storage');
    
    const oldDate = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
    addAlert({ parcelId: 'PRC-001', change_percentage: 15, timestamp: oldDate });
    addAlert({ parcelId: 'PRC-002', change_percentage: 5 });
    
    enforceAlertRetention();
    const alerts = getAlerts();
    expect(alerts.length).toBe(1);
    expect(alerts[0].parcelId).toBe('PRC-002');
  });
});

describe('Reports', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('creates and retrieves reports', async () => {
    const { addReport, getReports } = await import('../utils/storage');
    
    const report = await addReport({ analysisId: 'ANL-001', parcelId: 'PRC-001' });
    expect(report.id).toMatch(/^RPT-/);
    expect(report.analysisId).toBe('ANL-001');
    
    const reports = getReports();
    expect(reports.length).toBe(1);
  });
});

describe('Settings Integration', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('reads image analysis settings from localStorage', async () => {
    localStorage.setItem('geosage_settings', JSON.stringify({
      imageAnalysis: { pixelThreshold: 50, blurKernelSize: 7 }
    }));
    vi.resetModules();
    const { getImageAnalysisSettings } = await import('../utils/storage');
    
    const settings = getImageAnalysisSettings();
    expect(settings.pixelThreshold).toBe(50);
    expect(settings.blurKernelSize).toBe(7);
  });

  it('reads data management settings from localStorage', async () => {
    localStorage.setItem('geosage_settings', JSON.stringify({
      dataManagement: { maxHistoryItems: 50, enableIndexedDB: false }
    }));
    vi.resetModules();
    const { getDataManagementSettings } = await import('../utils/storage');
    
    const settings = getDataManagementSettings();
    expect(settings.maxHistoryItems).toBe(50);
    expect(settings.enableIndexedDB).toBe(false);
  });

  it('reads alert settings from localStorage', async () => {
    localStorage.setItem('geosage_settings', JSON.stringify({
      alerts: { enableAutoAlerts: false, alertRetentionDays: 60 }
    }));
    vi.resetModules();
    const { getAlertSettings } = await import('../utils/storage');
    
    const settings = getAlertSettings();
    expect(settings.enableAutoAlerts).toBe(false);
    expect(settings.alertRetentionDays).toBe(60);
  });
});
