import { createContext, useContext, useState, useEffect } from 'react';

const SettingsContext = createContext();

const DEFAULT_SETTINGS = {
  appearance: {
    theme: 'dark',
    animations: true,
    reducedMotion: false,
  },
  gisMap: {
    defaultLayer: 'OpenStreetMap',
    defaultZoom: 13,
    defaultCenter: [12.972, 77.595],
    showScaleControl: true,
    showAttribution: true,
  },
  imageAnalysis: {
    pixelThreshold: 30,
    blurKernelSize: 5,
    minContourArea: 100,
    eccMaxIter: 100,
    eccEps: 1e-5,
  },
  alerts: {
    lowThreshold: 2,
    mediumThreshold: 10,
    enableAutoAlerts: true,
    alertRetentionDays: 90,
  },
  dataManagement: {
    autoSaveHistory: true,
    maxHistoryItems: 100,
    enableIndexedDB: true,
  },
  notifications: {
    enableToasts: true,
    toastDuration: 4000,
    enableSound: false,
    showDesktopNotifications: false,
  },
  about: {
    version: '1.0.0',
    buildDate: '2025-01-15',
    technologies: [
      { name: 'React', version: '18.3.1' },
      { name: 'Vite', version: '5.4.2' },
      { name: 'Leaflet', version: '1.9.4' },
      { name: 'React-Leaflet', version: '4.2.1' },
      { name: 'Turf.js', version: '7.0.0' },
      { name: 'Lucide React', version: '1.16.0' },
      { name: 'jspdf', version: '2.5.2' },
      { name: 'FastAPI', version: '0.109.0' },
      { name: 'OpenCV', version: '4.9.0' },
      { name: 'scikit-learn', version: '1.3.0' },
      { name: 'rasterio', version: '1.3.8' },
    ],
  },
};

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('geosage-settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        return deepMerge(DEFAULT_SETTINGS, parsed);
      }
    } catch (e) {
      console.warn('Failed to load settings:', e);
    }
    return DEFAULT_SETTINGS;
  });

  function deepMerge(target, source) {
    const result = { ...target };
    for (const key of Object.keys(source)) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        result[key] = deepMerge(target[key] || {}, source[key]);
      } else {
        result[key] = source[key];
      }
    }
    return result;
  }

  useEffect(() => {
    try {
      localStorage.setItem('geosage-settings', JSON.stringify(settings));
    } catch (e) {
      console.error('Failed to save settings:', e);
    }
  }, [settings]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.appearance.theme);
  }, [settings.appearance.theme]);

  useEffect(() => {
    if (settings.appearance.reducedMotion) {
      document.documentElement.style.setProperty('--transition-fast', '0ms');
      document.documentElement.style.setProperty('--transition-normal', '0ms');
      document.documentElement.style.setProperty('--transition-slow', '0ms');
      document.documentElement.style.setProperty('--animations-enabled', '0');
    } else {
      document.documentElement.style.setProperty('--transition-fast', '150ms ease');
      document.documentElement.style.setProperty('--transition-normal', '250ms ease');
      document.documentElement.style.setProperty('--transition-slow', '350ms ease');
      document.documentElement.style.setProperty('--animations-enabled', settings.appearance.animations ? '1' : '0');
    }
  }, [settings.appearance.reducedMotion, settings.appearance.animations]);

  useEffect(() => {
    if (settings.notifications.showDesktopNotifications && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission();
      }
    }
  }, [settings.notifications.showDesktopNotifications]);

  const updateSettings = (section, newValues) => {
    setSettings(prev => ({
      ...prev,
      [section]: { ...prev[section], ...newValues },
    }));
  };

  const resetSettings = (section) => {
    setSettings(prev => ({
      ...prev,
      [section]: DEFAULT_SETTINGS[section],
    }));
  };

  const resetAllSettings = () => {
    setSettings(DEFAULT_SETTINGS);
  };

  const exportSettings = () => {
    const dataStr = JSON.stringify(settings, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
    const link = document.createElement('a');
    link.href = dataUri;
    link.download = 'geosage-settings-' + new Date().toISOString().split('T')[0] + '.json';
    link.click();
  };

  const importSettings = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const imported = JSON.parse(e.target.result);
          const merged = deepMerge(DEFAULT_SETTINGS, imported);
          setSettings(merged);
          resolve({ success: true, message: 'Settings imported successfully' });
        } catch (err) {
          reject({ success: false, message: 'Invalid settings file: ' + err.message });
        }
      };
      reader.onerror = () => reject({ success: false, message: 'Failed to read file' });
      reader.readAsText(file);
    });
  };

  const clearDemoData = async () => {
    const { getParcels, saveParcels, getHistory, saveHistory, getAlerts, saveAlerts, getReports, saveReports } = await import('../utils/storage');
    
    const parcels = getParcels();
    const userParcels = parcels.filter(p => !p._demo);
    saveParcels(userParcels);
    saveHistory([]);
    saveAlerts([]);
    saveReports([]);
    return { success: true, message: 'Demo data cleared successfully' };
  };

  function deepMerge(target, source) {
    const result = { ...target };
    for (const key of Object.keys(source)) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        result[key] = deepMerge(target[key] || {}, source[key]);
      } else {
        result[key] = source[key];
      }
    }
    return result;
  }

  return (
    <SettingsContext.Provider value={{
      settings,
      updateSettings,
      resetSettings,
      resetAllSettings,
      exportSettings,
      importSettings,
      clearDemoData,
    }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
