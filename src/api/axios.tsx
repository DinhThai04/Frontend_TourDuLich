import { sessionService } from '@/services/sessionServices';
import { createTokenRefresh } from '@/utils/tokenRefresh';
import type { LoginResponse } from '@/types/Auth';
import axios, { type InternalAxiosRequestConfig } from 'axios';

type SessionRequest = InternalAxiosRequestConfig & {
  _retry?: boolean;
  _sessionToken?: string | null;
  _sessionUserId?: string;
};
type SessionHooks = { refreshed: (result: LoginResponse['result']) => void; expired: () => void };
let persistorRef: { purge(): Promise<unknown> } | null = null;
let hooks: SessionHooks | null = null;
export const injectPersistor = (persistor: { purge(): Promise<unknown> }) => { persistorRef = persistor; };
export const injectSessionHooks = (callbacks: SessionHooks) => { hooks = callbacks; };
export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';
const publicAuth = /\/auth\/users\/(login|google|register|refresh|introspect|logout)(?:[?#]|$)/;
const userId = () => String(sessionService.getUser()?.id ?? '');

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  // Always send HttpOnly sgu_refresh_token cookie on auth refresh/logout requests.
  withCredentials: true,
  timeout: 60000,
});

/** Where an expired session sends the visitor, keeping a `?return=` target already on the page. */
export const loginTarget = (location: { pathname: string; search: string }) => {
  const page = `${location.pathname}${location.search}`;
  const carried = location.pathname === '/login' ? new URLSearchParams(location.search).get('return') : null;
  const safe = (path: string | null): path is string =>
    !!path && path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\') && !path.startsWith('/login');
  const target = safe(carried) ? carried : safe(page) ? page : null;
  return target ? `/login?return=${encodeURIComponent(target)}` : '/login';
};

/** Clear session state without navigating (used for silent boot restore failures). */
const clearLocalSession = async () => {
  sessionService.clearSession();
  hooks?.expired();
  try { await persistorRef?.purge(); } catch { /* Session is already cleared. */ }
};

/** Clear both storage layers and send the visitor to login; shared by every active expiry path. */
const endSession = async () => {
  await clearLocalSession();
  if (!sessionService.getToken()) {
    window.location.assign(loginTarget(window.location));
  }
};

const executeRefresh = async (expectedVersion: number, silent: boolean): Promise<LoginResponse> => {
  try {
    const response = await axios.post<LoginResponse>(
      `${API_BASE_URL}/auth/users/refresh`,
      {},
      { withCredentials: true, timeout: 15000 },
    );
    const result = response.data?.result;
    if (response.data?.code !== 1000 || !result?.token || !result.user?.id) {
      throw new Error('Phản hồi làm mới phiên không hợp lệ');
    }
    // A response for an old account must not restore a session after logout/login.
    if (sessionService.getVersion() !== expectedVersion) {
      throw new Error('Phiên đăng nhập đã thay đổi');
    }
    sessionService.setSession(result.token, result.user);
    hooks?.refreshed(result);
    return response.data;
  } catch (error) {
    const rejected = !axios.isAxiosError(error) || [400, 401, 403].includes(error.response?.status ?? 0);
    if (rejected && sessionService.getVersion() === expectedVersion) {
      if (silent) await clearLocalSession();
      else await endSession();
    }
    throw error;
  }
};

export const refreshSession = createTokenRefresh(async (): Promise<LoginResponse> => {
  const expectedVersion = sessionService.getVersion();
  return executeRefresh(expectedVersion, false);
});

let pendingBootRestore: Promise<boolean> | null = null;

/** Silently restore an in-memory access token from the HttpOnly refresh cookie on app boot. */
export const restoreSession = (): Promise<boolean> => {
  if (sessionService.getToken()) return Promise.resolve(true);
  if (pendingBootRestore) return pendingBootRestore;
  const attempt = async () => {
    if (sessionService.getToken()) return true;
    const expectedVersion = sessionService.getVersion();
    try {
      await executeRefresh(expectedVersion, true);
      return true;
    } catch {
      return false;
    }
  };
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  pendingBootRestore = (locks ? locks.request('sgu-auth-refresh', attempt) : attempt()).finally(() => {
    pendingBootRestore = null;
  });
  return pendingBootRestore;
};

axiosClient.interceptors.request.use((config: SessionRequest) => {
  if (!publicAuth.test(config.url ?? '')) {
    const token = sessionService.getToken();
    config._sessionToken = token;
    config._sessionUserId = userId();
    if (token) config.headers.set('Authorization', `Bearer ${token}`);
    else config.headers.delete('Authorization');
  }
  return config;
});

axiosClient.interceptors.response.use(response => response.data, async error => {
  const request = error.config as SessionRequest | undefined;
  if (error.response?.status !== 401 || !request || request._retry || publicAuth.test(request.url ?? '')) throw error;
  request._retry = true;
  const usedToken = request._sessionToken;
  const currentToken = sessionService.getToken();
  if (!usedToken || !currentToken || request._sessionUserId !== userId()) {
    throw error;
  }
  // Late 401s can arrive after another request has already refreshed the same session.
  async function tokenForRetry() {
    const latest = sessionService.getToken();
    if (!latest || request?._sessionUserId !== userId()) throw error;
    if (latest !== usedToken) return latest;
    return (await refreshSession(usedToken)).result.token;
  }
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  const token = currentToken !== usedToken ? currentToken : locks
    ? await locks.request('sgu-auth-refresh', tokenForRetry) : await tokenForRetry();
  if (sessionService.getToken() !== token || request._sessionUserId !== userId() || request.signal?.aborted) throw error;
  request.headers.set('Authorization', `Bearer ${token}`);
  return axiosClient(request);
});
export default axiosClient;
