import React from 'react';
import ReactDOM from 'react-dom/client';
import App, { AppConfiguration } from './App';
import ErrorBoundary from '@/components/Share/ErrorBoundary';
import { store, persistor } from '@/store/index';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { ConfigProvider } from 'antd';
import '@ant-design/v5-patch-for-react-19';
import 'antd/dist/reset.css';
import './index.css';
import './pages/Admin/admin.css';
import { injectPersistor, injectSessionHooks, restoreSession } from '@/api/axios';
import { sessionService } from '@/services/sessionServices';
import { sessionRefreshed, sessionExpired } from '@/store/slices/authSlice';

ConfigProvider.config({
  holderRender: (children) => <AppConfiguration>{children}</AppConfiguration>,
});

injectPersistor(persistor);
injectSessionHooks({
  refreshed: result => { store.dispatch(sessionRefreshed(result)); },
  expired: () => { store.dispatch(sessionExpired()); },
});

window.addEventListener('storage', event => {
  if (event.storageArea !== localStorage || (event.key !== 'user' && event.key !== null)) return;
  const user = sessionService.getUser();
  if (!user) {
    sessionService.clearSession();
    store.dispatch(sessionExpired());
    return;
  }
  const currentUserId = store.getState().auth.user?.id;
  if (String(currentUserId ?? '') !== String(user.id) || !sessionService.getToken()) {
    void restoreSession();
  }
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </PersistGate>
    </Provider>
  </React.StrictMode>
);
