import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { JoinRoomResponse } from '@pomodoro/shared';
import { EnterRoomError, enterRoom } from '@/api/room';
import type { SSEStatus } from '../hooks/useRoomSSE';
import {
  readLastEnteredRoomId,
  saveLastEnteredRoomId,
} from './last-entered-room';
import { usePageVisible } from '../hooks/usePageVisible';

// 임시(#274). 화면이 보이는 중 실시간 연결이 error면 방 참여 API를 다시 부른다.
// 웹은 끊긴 이유(퇴장 404·네트워크·서버 장애)를 알 수 없어 모두 같게 시도한다. 참여 중인 사람이 다시 불러도 서버에서 바뀌는 것은 없다
export const MAX_REJOIN_ATTEMPTS = 3;
export const REJOIN_RETRY_DELAY_MS = 2_000;

type RejoinPhase =
  | { kind: 'idle' } // 연결돼 있거나 error를 기다리는 중
  | { kind: 'rejoining' } // 방 참여 API 응답을 기다리는 중
  | { kind: 'waiting-retry' } // 네트워크·서버 오류 뒤 다음 시도를 기다리는 중
  | { kind: 'reconnecting' } // 다시 들어갔고, 새 SSE가 error가 아닌 상태가 되기를 기다리는 중(같은 error로 또 부르지 않게)
  | { kind: 'gave-up' }; // 연속 시도 상한에 닿아 멈춤. 화면에 다시 돌아오면 idle로 풀린다

interface UseAutoRejoinParams {
  roomId: string | null;
  sseStatus: SSEStatus; // useRoomSSE가 준 실제 상태
  isEnabled: boolean; // 입장 전·입장 실패·다른 방 이동 뒤에는 false
  onRejoined: (response: JoinRoomResponse) => void;
  onMovedAway: () => void; // 마지막으로 들어간 방이 다른 방
  onRejected: () => void; // 400(가득 참)·404(삭제)
}

interface AutoRejoin {
  // 시도 중이거나 다음 시도를 기다리는 중. 이 동안 화면에 "실시간 연결에 실패했습니다."를 띄우지 않는다
  isRejoining: boolean;
}

export function useAutoRejoin({
  roomId,
  sseStatus,
  isEnabled,
  onRejoined,
  onMovedAway,
  onRejected,
}: UseAutoRejoinParams): AutoRejoin {
  const [phase, setPhase] = useState<RejoinPhase>({ kind: 'idle' });
  const isPageVisible = usePageVisible();
  // 렌더 중 "곧 시작할 시도"를 계산하는 데도 쓰므로 state로 둔다
  const [attemptCount, setAttemptCount] = useState(0);
  const isMountedRef = useRef(true);
  const callbacksRef = useRef({ onRejoined, onMovedAway, onRejected });

  useEffect(() => {
    callbacksRef.current = { onRejoined, onMovedAway, onRejected };
  });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // 연결이 이어지면 횟수를 처음부터 세고, 새 연결이 error를 벗어나면 다음 끊김을 기다린다
  useEffect(() => {
    if (sseStatus === 'connected') setAttemptCount(0);
    if (sseStatus !== 'error') {
      setPhase((current) =>
        current.kind === 'reconnecting' ? { kind: 'idle' } : current,
      );
    }
  }, [sseStatus]);

  // 화면에 돌아오면 횟수를 처음부터 세고, 멈춘 상태도 푼다
  useEffect(() => {
    if (!isPageVisible) return;
    setAttemptCount(0);
    setPhase((current) =>
      current.kind === 'gave-up' ? { kind: 'idle' } : current,
    );
  }, [isPageVisible]);

  useEffect(() => {
    if (phase.kind !== 'waiting-retry') return;
    const timer = setTimeout(
      () => setPhase({ kind: 'idle' }),
      REJOIN_RETRY_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [phase.kind]);

  // error가 된 첫 렌더부터 true여야 화면에 실패 안내가 뜨거나 투어가 닫히지 않는다(phase는 effect 뒤에야 바뀐다)
  const isAboutToRejoin =
    phase.kind === 'idle' &&
    sseStatus === 'error' &&
    isPageVisible &&
    isEnabled &&
    roomId !== null;

  // 화면에 error가 한 번도 그려지지 않도록 그리기 전에 시작한다("실시간 연결에 실패했습니다." 깜빡임 방지)
  useLayoutEffect(() => {
    if (!isAboutToRejoin) return;

    if (attemptCount >= MAX_REJOIN_ATTEMPTS) {
      setPhase({ kind: 'gave-up' });
      return;
    }

    const lastEnteredRoomId = readLastEnteredRoomId();
    if (lastEnteredRoomId !== null && lastEnteredRoomId !== roomId) {
      callbacksRef.current.onMovedAway();
      return;
    }

    setAttemptCount((count) => count + 1);
    setPhase({ kind: 'rejoining' });
    enterRoom(roomId)
      .then((response) => {
        if (!isMountedRef.current) return;
        saveLastEnteredRoomId(roomId);
        callbacksRef.current.onRejoined(response);
        setPhase({ kind: 'reconnecting' });
      })
      .catch((error: unknown) => {
        if (!isMountedRef.current) return;
        const isRejected =
          error instanceof EnterRoomError &&
          (error.reason === 'rejected' || error.reason === 'not-found');
        if (isRejected) {
          callbacksRef.current.onRejected();
          setPhase({ kind: 'idle' });
          return;
        }
        setPhase({ kind: 'waiting-retry' });
      });
  }, [isAboutToRejoin, attemptCount, roomId]);

  // 다시 들어간 직후 error가 한 렌더 남아 있어도 실패 안내가 깜빡이지 않게 reconnecting도 포함한다
  const isRejoining =
    (isAboutToRejoin && attemptCount < MAX_REJOIN_ATTEMPTS) ||
    (isEnabled &&
      (phase.kind === 'rejoining' ||
        phase.kind === 'waiting-retry' ||
        phase.kind === 'reconnecting'));

  return { isRejoining };
}
