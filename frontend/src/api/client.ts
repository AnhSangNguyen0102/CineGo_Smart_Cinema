import axios, { AxiosError } from 'axios';
import { readRawStoredAccessToken, useAuthStore } from '../store/authStore';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

function extractBearerToken(headers: unknown): string | null {
  if (!headers || typeof headers !== 'object') return null;
  const headerObj = headers as Record<string, unknown> & { get?: (name: string) => unknown };
  const raw =
    typeof headerObj.get === 'function'
      ? headerObj.get('Authorization')
      : headerObj.Authorization ?? headerObj.authorization;
  if (typeof raw === 'string' && raw.startsWith('Bearer ')) {
    return raw.slice(7);
  }
  return null;
}

// Attach Bearer token synchronously from this tab's active auth store so requests
// cannot pick up a newer session's token between invocation and dispatch.
apiClient.interceptors.request.use(
  (config) => {
    if (!extractBearerToken(config.headers)) {
      const token = useAuthStore.getState().access_token;
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error),
  { synchronous: true }
);

// Response interceptor to normalize FastAPI error responses
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ detail?: string | Array<{ loc: string[]; msg: string; type: string }> }>) => {
    if (error.response?.status === 401) {
      const sentToken = extractBearerToken(error.config?.headers);
      try {
        const currentToken = useAuthStore.getState().access_token;
        if (sentToken && sentToken === currentToken) {
          if (readRawStoredAccessToken() !== sentToken) {
            // Another tab already cleared or replaced the session; sync without writing back.
            void useAuthStore.persist?.rehydrate?.();
          } else {
            // The token expired or was revoked on the server. Clear the session and flag it as
            // expired so ProtectedRoute sends the user to /login with an explanation.
            useAuthStore.getState().expireSession();
            localStorage.removeItem('access_token');
          }
        }
      } catch {
        // Safe fallback if called before store init
      }
    }

    let errorMessage = 'An unexpected error occurred';
    if (error.response?.data?.detail) {
      const detail = error.response.data.detail;
      if (typeof detail === 'string') {
        errorMessage = detail;
      } else if (Array.isArray(detail)) {
        errorMessage = detail.map((err) => `${err.loc.join('.')}: ${err.msg}`).join(', ');
      }
    } else if (error.message) {
      errorMessage = error.message;
    }

    const wrappedError = new Error(errorMessage) as Error & {
      status?: number;
      response?: AxiosError['response'];
    };
    wrappedError.status = error.response?.status;
    wrappedError.response = error.response;

    return Promise.reject(wrappedError);
  }
);

export function extractApiErrorMessage(err: unknown, fallback: string): string {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object' && 'msg' in item) {
          const loc = Array.isArray((item as { loc?: unknown[] }).loc)
            ? (item as { loc: unknown[] }).loc.filter((part) => part !== 'body').join('.')
            : '';
          const msg = String((item as { msg: unknown }).msg);
          return loc ? `${loc}: ${msg}` : msg;
        }
        return null;
      })
      .filter((msg): msg is string => Boolean(msg));
    if (messages.length > 0) {
      return messages.join('; ');
    }
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) {
      return msg;
    }
  }
  return fallback;
}

export default apiClient;
