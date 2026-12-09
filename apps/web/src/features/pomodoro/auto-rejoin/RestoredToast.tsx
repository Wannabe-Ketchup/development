import { useEffect } from 'react';
import type { RestoredNotice } from './useRestoredNotice';

export const RESTORED_TOAST_DURATION_MS = 6_000;

interface RestoredToastProps {
  notice: RestoredNotice | null;
  onDismiss: () => void;
}

// 임시(#274). 돌아온 본인에게만 보인다. 포커스를 가져가지 않는다.
// role="status" 영역은 늘 DOM에 두고 내용만 바꾼다(처음부터 있어야 스크린 리더가 바뀐 내용을 읽는다)
export function RestoredToast({ notice, onDismiss }: RestoredToastProps) {
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(onDismiss, RESTORED_TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [notice, onDismiss]);

  return (
    // 데스크톱·좁은 화면 모두 화면 맨 위 가운데. 방 화면(RoomViewportStage) 밖에 두어 배율·레이아웃과 상관없이 고정한다
    <div
      role="status"
      className="pointer-events-none fixed top-4 left-1/2 z-50 -translate-x-1/2"
    >
      {notice && (
        <div className="rounded-xl bg-black/80 px-5 py-3 text-center text-body-sm text-white">
          <p>잠시 연결이 끊겼다가 다시 들어왔어요</p>
          {notice.isNicknameChanged && (
            <p>닉네임이 겹쳐 새 닉네임을 받았어요: {notice.nickname}</p>
          )}
        </div>
      )}
    </div>
  );
}
