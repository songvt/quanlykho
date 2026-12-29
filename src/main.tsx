import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import { Provider } from 'react-redux';
import { store } from './store';
import { ThemeModeProvider } from './contexts/ThemeModeContext';
import { BrowserRouter } from 'react-router-dom';
import './index.css';

import ErrorBoundary from './components/ErrorBoundary';
import { installApiSessionFetch } from './services/apiSessionFetch';

installApiSessionFetch();

// Gỡ bỏ Service Worker trong môi trường phát triển; ở production tự tải lại 1 lần khi SW mới kích hoạt
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        registration.unregister();
      }
    });
  } else {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let hasReloadedForUpdate = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || hasReloadedForUpdate) return;
      hasReloadedForUpdate = true;
      window.location.reload();
    });
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <Provider store={store}>
        <ThemeModeProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ThemeModeProvider>
      </Provider>
    </ErrorBoundary>
  </React.StrictMode>,
);
