import type { ReactNode } from 'react';
import { useViewportSize } from '@/hooks/useViewportSize';
import { getRoomViewportMode, isAndroidApp } from '@/lib/viewport-mode';

interface RoomViewportStageProps {
  children: ReactNode;
  compact: ReactNode;
}

export function RoomViewportStage({
  children,
  compact,
}: RoomViewportStageProps) {
  const { width } = useViewportSize();
  if (getRoomViewportMode(width, isAndroidApp()) === 'mobile') return compact;

  return (
    <div
      data-testid="desktop-room"
      data-room-page
      className="fixed inset-0 overflow-hidden"
    >
      {children}
    </div>
  );
}
