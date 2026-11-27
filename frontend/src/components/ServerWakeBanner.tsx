'use client';

import { Loader2 } from 'lucide-react';
import { useWakeStore, WAKE_MESSAGE } from '@/lib/wake';

/** Global, non-blocking banner shown while the backend is cold-starting. */
export function ServerWakeBanner() {
  const waking = useWakeStore((s) => s.waking > 0);
  if (!waking) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-4 z-[60] mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-2 rounded-full border border-[var(--border)] bg-surface px-4 py-2 text-sm text-primary shadow-lg"
    >
      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
      {WAKE_MESSAGE}
    </div>
  );
}
