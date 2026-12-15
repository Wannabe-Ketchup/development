import { useEffect } from 'react';
import { usePageVisible } from '../auto-rejoin/usePageVisible';

export function useScreenWakeLock(isEnabled: boolean): void {
  const isVisible = usePageVisible();

  useEffect(() => {
    if (!isEnabled || !isVisible || !('wakeLock' in navigator)) return;

    let sentinel: WakeLockSentinel | undefined;
    let isCancelled = false;
    navigator.wakeLock
      .request('screen')
      .then((acquired) => {
        if (isCancelled) {
          acquired.release().catch(() => {});
          return;
        }
        sentinel = acquired;
      })
      .catch(() => {});

    return () => {
      isCancelled = true;
      sentinel?.release().catch(() => {});
    };
  }, [isEnabled, isVisible]);
}
