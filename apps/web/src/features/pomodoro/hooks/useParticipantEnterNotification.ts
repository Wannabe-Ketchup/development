import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { Participant } from '@pomodoro/shared';
import {
  isUserAwayFromPage,
  showNotificationIfPermitted,
} from '../lib/browser-notification';
import { buildParticipantEnterNotification } from '../lib/participant-enter-notification';

function closeShownNotification(ref: RefObject<Notification | null>): void {
  ref.current?.close();
  ref.current = null;
}

// 새로 들어온 참여자를 받으면, 사용자가 화면을 보고 있지 않을 때만 브라우저 알림을 띄우는 함수를 돌려준다.
// 알림이 쌓이지 않게, 새 알림을 띄울 때와 사용자가 방 화면으로 돌아왔을 때 이 탭이 띄운 직전 입장 알림을 닫는다.
// 돌려주는 함수는 바뀌지 않는다. SSE effect의 의존성이라 바뀌면 연결이 다시 열린다
export function useParticipantEnterNotification(): (
  roomId: string,
  enteredParticipants: readonly Participant[],
) => void {
  const shownNotificationRef = useRef<Notification | null>(null);

  useEffect(() => {
    const closeWhenUserIsBack = () => {
      if (isUserAwayFromPage()) return;
      closeShownNotification(shownNotificationRef);
    };
    window.addEventListener('focus', closeWhenUserIsBack);
    document.addEventListener('visibilitychange', closeWhenUserIsBack);
    return () => {
      window.removeEventListener('focus', closeWhenUserIsBack);
      document.removeEventListener('visibilitychange', closeWhenUserIsBack);
    };
  }, []);

  return useCallback((roomId, [first, ...rest]) => {
    if (first === undefined) return;
    if (!isUserAwayFromPage()) return;
    const { title, options } = buildParticipantEnterNotification(roomId, [
      first,
      ...rest,
    ]);
    closeShownNotification(shownNotificationRef);
    shownNotificationRef.current = showNotificationIfPermitted(title, options);
  }, []);
}
