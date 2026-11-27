import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/store/auth';
import { isColdStartError, useWakeStore, WAKE_TIMEOUT_MS } from '@/lib/wake';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

type RetryConfig = InternalAxiosRequestConfig & { _wakeStart?: number; _wakeAttempt?: number };

// Attach the JWT (if present) to every outgoing request.
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const config = response.config as RetryConfig;
    if (config._wakeAttempt) useWakeStore.getState().end();
    return response;
  },
  async (error: AxiosError) => {
    const config = error.config as RetryConfig | undefined;

    // Free-tier cold start: retry with backoff instead of failing, and show the
    // global "waking up" banner while we wait.
    if (config && isColdStartError(error)) {
      const start = config._wakeStart ?? Date.now();
      if (Date.now() - start < WAKE_TIMEOUT_MS) {
        if (!config._wakeAttempt) useWakeStore.getState().begin();
        config._wakeStart = start;
        config._wakeAttempt = (config._wakeAttempt ?? 0) + 1;
        await new Promise((r) => setTimeout(r, Math.min(2000 * config._wakeAttempt!, 5000)));
        return api.request(config);
      }
    }
    if (config?._wakeAttempt) useWakeStore.getState().end();

    // On 401, or a token for a user that no longer exists, clear the session so
    // the UI redirects to login.
    const status = error.response?.status;
    const isMe = config?.url?.includes('/auth/me');
    if (status === 401 || (isMe && status === 404)) {
      useAuthStore.getState().logout();
    }
    return Promise.reject(error);
  }
);

export default api;
