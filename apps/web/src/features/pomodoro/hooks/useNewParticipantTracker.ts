import { useCallback, useRef } from 'react';
import type { Participant } from '@pomodoro/shared';
import { findNewOtherParticipants } from '../lib/participant-enter';

export type TrackNewParticipants = (
  participants: readonly Participant[],
  selfId: string,
  isSnapshot: boolean,
) => Participant[];

// 참여자 목록을 받을 때마다 부를 함수를 돌려준다. 받은 목록을 다음 비교의 기준으로 기억하고,
// 직전 목록에 없던 다른 참여자를 돌려준다.
// 연결이 열린 뒤 처음 받은 목록(isSnapshot)은 기준으로만 삼고 빈 목록을 돌려준다(내 입장·재연결·자동 재입장).
// 돌려주는 함수는 바뀌지 않는다. SSE effect의 의존성이라 바뀌면 연결이 다시 열린다
export function useNewParticipantTracker(): TrackNewParticipants {
  const prevIdsRef = useRef<ReadonlySet<string> | null>(null);

  return useCallback((participants, selfId, isSnapshot) => {
    const prevIds = prevIdsRef.current;
    prevIdsRef.current = new Set(participants.map(({ id }) => id));
    if (isSnapshot || prevIds === null) return [];
    return findNewOtherParticipants(prevIds, participants, selfId);
  }, []);
}
