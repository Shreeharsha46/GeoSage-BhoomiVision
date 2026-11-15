
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { SettingsProvider } from './context/SettingsContext';
import Layout from './components/Layout';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  return (
    <ThemeProvider>
      <SettingsProvider>
        <ToastProvider>
          <ErrorBoundary>
            <Layout />
          </ErrorBoundary>
        </ToastProvider>
      </SettingsProvider>
    </ThemeProvider>
  );
}
