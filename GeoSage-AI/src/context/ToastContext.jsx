import { createContext, useContext, useState } from 'react';
import { useSettings } from './SettingsContext';

const ToastContext = createContext();

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const { settings } = useSettings();

  // Default notification settings if not yet available
  const notificationSettings = settings?.notifications || {
    enableToasts: true,
    toastDuration: 4000,
    enableSound: false,
    showDesktopNotifications: false,
  };

  const playNotificationSound = () => {
    if (!notificationSettings.enableSound) return;
    // Create a subtle notification sound using Web Audio API
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      oscillator.frequency.value = 800;
      oscillator.type = 'sine';
      gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);
      oscillator.start(audioCtx.currentTime);
      oscillator.stop(audioCtx.currentTime + 0.2);
    } catch (e) {
      console.warn('Could not play notification sound:', e);
    }
  };

  const showDesktopNotification = (title, message) => {
    if (!notificationSettings.showDesktopNotifications) return;
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    new Notification(title, {
      body: message,
      icon: '/favicon.ico',
      tag: 'geosage-notification',
      requireInteraction: false,
    });
  };

  const showToast = (message, type = 'info', duration = notificationSettings.toastDuration) => {
    // Respect enableToasts setting
    if (!notificationSettings.enableToasts) return null;

    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);

    // Play sound
    playNotificationSound();

    // Show desktop notification
    showDesktopNotification('GeoSage AI', message);

    if (duration) {
      setTimeout(() => dismissToast(id), duration);
    }
    return id;
  };

  const dismissToast = (id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const success = (msg, dur) => showToast(msg, 'success', dur);
  const error = (msg, dur) => showToast(msg, 'error', dur);
  const info = (msg, dur) => showToast(msg, 'info', dur);
  const warning = (msg, dur) => showToast(msg, 'warning', dur);

  return (
    <ToastContext.Provider value={{ toasts, showToast, dismissToast, success, error, info, warning }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
