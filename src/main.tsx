import { createRoot } from 'react-dom/client';
import { AppErrorBoundary } from './components/common/AppErrorBoundary.tsx';
import App from './App.tsx';
import './index.css';

const rootEl = document.getElementById('root');

if (rootEl) {
  window.addEventListener('error', (event) => {
    console.error('[LOFI QUEST] Runtime error:', event.error || event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    console.error('[LOFI QUEST] Unhandled promise rejection:', event.reason);
  });

  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
} else {
  console.error('[LOFI QUEST] Missing #root mount element.');
}
