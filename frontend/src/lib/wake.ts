import { create } from 'zustand';
import { API_BASE_URL } from '@/lib/config';

/**
 * The backend runs on a free tier that sleeps when idle, so the first request
 * after a quiet period can take ~30s or fail with 502/503/504 while it boots.
 * This store tracks whether we're currently waiting for it, so the UI can show
 * a clear "waking up" message instead of looking dead.
 */
interface WakeState {
  waking: number; // number of in-flight requests currently waiting on a cold start
  begin: () => void;
  end: () => void;
}

export const useWakeStore = create<WakeState>((set) => ({
  waking: 0,
  begin: () => set((s) => ({ waking: s.waking + 1 })),
  end: () => set((s) => ({ waking: Math.max(0, s.waking - 1) })),
}));

export const WAKE_MESSAGE = 'Waking up the server, this can take about 30 seconds…';

/** Total time we keep retrying before giving up (covers a slow cold start). */
export const WAKE_TIMEOUT_MS = 90_000;

/** True for errors that look like "server is asleep / still booting". */
export function isColdStartError(error: unknown): boolean {
  const e = error as { response?: { status?: number }; code?: string };
  if (e?.code === 'ERR_CANCELED') return false;
  if (!e?.response) return true; // network error, CORS on a 503 page, timeout
  return [502, 503, 504].includes(e.response.status ?? 0);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Poll the health endpoint until the backend answers (or we time out).
 * Shows the global waking banner only if the first attempt doesn't succeed fast.
 */
export async function wakeBackend(): Promise<boolean> {
  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  let announced = false;
  const { begin, end } = useWakeStore.getState();
  try {
    for (let attempt = 0; Date.now() < deadline; attempt++) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 15_000);
        const res = await fetch(`${API_BASE_URL}/health`, { cache: 'no-store', signal: ctrl.signal });
        clearTimeout(t);
        if (res.ok) return true;
      } catch {
        // asleep or booting — fall through to retry
      }
      if (!announced) {
        announced = true;
        begin();
      }
      await sleep(Math.min(2000 * (attempt + 1), 5000));
    }
    return false;
  } finally {
    if (announced) end();
  }
}
