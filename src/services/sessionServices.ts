import type { User } from '@/types/User.d';

const LEGACY_TOKEN_KEY = 'token';
const LEGACY_REFRESH_TOKEN_KEY = 'refreshToken';
const USER_KEY = 'user';

let memoryToken: string | null = null;
let sessionVersion = 0;

function clearLegacyTokens() {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    localStorage.removeItem(LEGACY_REFRESH_TOKEN_KEY);
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
}

// Purge any legacy tokens previously persisted in localStorage.
clearLegacyTokens();

export const sessionService = {
  setSession(token: string, user: User) {
    memoryToken = token;
    sessionVersion += 1;
    clearLegacyTokens();
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    }
  },

  getToken(): string | null {
    return memoryToken;
  },

  getVersion(): number {
    return sessionVersion;
  },

  getUser(): User | null {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          && (parsed as { id?: unknown }).id != null) return parsed as User;
    } catch {
      // Fall through to clearing the corrupt entry.
    }
    localStorage.removeItem(USER_KEY);
    return null;
  },

  updateCurrentUser(id: string | number | undefined, changes: Partial<User>): boolean {
    const current = this.getUser();
    if (!current || id == null || String(current.id) !== String(id)) return false;
    localStorage.setItem(USER_KEY, JSON.stringify({ ...current, ...changes, id: current.id }));
    return true;
  },

  clearSession() {
    memoryToken = null;
    sessionVersion += 1;
    clearLegacyTokens();
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(USER_KEY);
    }
  },
};
