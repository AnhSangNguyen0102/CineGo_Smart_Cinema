import axios, { AxiosError } from 'axios';
import { readStoredAccessToken, useAuthStore } from '../store/authStore';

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

// Attach Bearer token from this tab's active auth store so requests stay bound
// to the same session identity as React Query keys.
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
  (error) => Promise.reject(error)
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
          const storedToken = readStoredAccessToken();
          if (storedToken && storedToken !== sentToken) {
            // Another tab already signed in with a newer session; adopt it without overwriting it.
            void useAuthStore.persist?.rehydrate?.();
          } else {
            useAuthStore.getState().logout();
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

    // Keep the HTTP status and response so callers can react to specific codes (404, 409, 422...)
    return Promise.reject(
      Object.assign(new Error(errorMessage), { status: error.response?.status, response: error.response })
    );
  }
);

export default apiClient;
