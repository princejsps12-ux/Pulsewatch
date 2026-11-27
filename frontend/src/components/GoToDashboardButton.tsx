'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui';
import { wakeBackend, WAKE_MESSAGE } from '@/lib/wake';
import { useAuthStore } from '@/store/auth';

/**
 * Wakes the (possibly sleeping) backend before navigating, so the dashboard
 * never opens onto a dead API. Signed-out users go to the login page.
 */
export function GoToDashboardButton({ label = 'Go to dashboard' }: { label?: string }) {
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [waking, setWaking] = useState(false);

  async function handleClick() {
    const target = isAuthenticated ? '/dashboard' : '/login';
    router.prefetch(target);
    setWaking(true);
    const ok = await wakeBackend();
    setWaking(false);
    if (!ok) {
      toast.error('The server is taking longer than usual. Please try again in a moment.');
      return;
    }
    router.push(target);
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <Button size="lg" onClick={handleClick} isLoading={waking} disabled={waking}>
        {label}
      </Button>
      {waking && <p className="text-xs text-secondary">{WAKE_MESSAGE}</p>}
    </div>
  );
}
