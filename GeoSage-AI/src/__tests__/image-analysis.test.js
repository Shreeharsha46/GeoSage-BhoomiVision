import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock fetch for API calls
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('Image Analysis Settings Integration', () => {
  let getImageAnalysisSettings;
  let getDataManagementSettings;
  let getAlertSettings;

  beforeEach(async () => {
    localStorage.clear();
    vi.resetModules();
    mockFetch.mockReset();
    // Re-import the functions after module reset
    const storage = await import('../utils/storage');
    getImageAnalysisSettings = storage.getImageAnalysisSettings;
    getDataManagementSettings = storage.getDataManagementSettings;
    getAlertSettings = storage.getAlertSettings;
    mockFetch.mockReset();
  });

  it('should use default image analysis settings when no custom settings stored', () => {
    const settings = getImageAnalysisSettings();
    expect(settings.pixelThreshold).toBe(30);
    expect(settings.blurKernelSize).toBe(5);
    expect(settings.minContourArea).toBe(100);
    expect(settings.eccMaxIter).toBe(100);
    expect(settings.eccEps).toBe(1e-5);
  });

  it('should use custom image analysis settings from localStorage', async () => {
    localStorage.setItem('geosage_settings', JSON.stringify({
      imageAnalysis: {
        pixelThreshold: 50,
        blurKernelSize: 7,
        minContourArea: 200,
        eccMaxIter: 200,
        eccEps: 1e-4,
      }
    }));
    
    const storage = await import('../utils/storage');
    getImageAnalysisSettings = storage.getImageAnalysisSettings;
    
    const settings = getImageAnalysisSettings();
    expect(settings.pixelThreshold).toBe(50);
    expect(settings.blurKernelSize).toBe(7);
    expect(settings.minContourArea).toBe(200);
    expect(settings.eccMaxIter).toBe(200);
    expect(settings.eccEps).toBe(1e-4);
  });

  it('should use default data management settings when no custom settings stored', () => {
    const settings = getDataManagementSettings();
    expect(settings.autoSaveHistory).toBe(true);
    expect(settings.maxHistoryItems).toBe(100);
    expect(settings.enableIndexedDB).toBe(true);
  });

  it('should use custom data management settings from localStorage', async () => {
    localStorage.setItem('geosage_settings', JSON.stringify({
      dataManagement: {
        autoSaveHistory: false,
        maxHistoryItems: 50,
        enableIndexedDB: false,
      }
    }));
    
    const storage = await import('../utils/storage');
    getDataManagementSettings = storage.getDataManagementSettings;
    
    const settings = getDataManagementSettings();
    expect(settings.autoSaveHistory).toBe(false);
    expect(settings.maxHistoryItems).toBe(50);
    expect(settings.enableIndexedDB).toBe(false);
  });

  it('should use default alert settings when no custom settings stored', () => {
    const settings = getAlertSettings();
    expect(settings.lowThreshold).toBe(2);
    expect(settings.mediumThreshold).toBe(10);
    expect(settings.enableAutoAlerts).toBe(true);
    expect(settings.alertRetentionDays).toBe(90);
  });

  it('should use custom alert settings from localStorage', async () => {
    localStorage.setItem('geosage_settings', JSON.stringify({
      alerts: {
        lowThreshold: 5,
        mediumThreshold: 20,
        enableAutoAlerts: false,
        alertRetentionDays: 30,
      }
    }));
    
    const storage = await import('../utils/storage');
    getAlertSettings = storage.getAlertSettings;
    
    const settings = getAlertSettings();
    expect(settings.lowThreshold).toBe(5);
    expect(settings.mediumThreshold).toBe(20);
    expect(settings.enableAutoAlerts).toBe(false);
    expect(settings.alertRetentionDays).toBe(30);
  });
});
