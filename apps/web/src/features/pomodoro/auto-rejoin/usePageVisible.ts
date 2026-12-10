import { useEffect, useState } from 'react';

// 화면(탭)이 지금 보이는지. visibilitychange마다 바뀐다
export function usePageVisible(): boolean {
  const [isVisible, setIsVisible] = useState(
    () => document.visibilityState === 'visible',
  );

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return isVisible;
}
