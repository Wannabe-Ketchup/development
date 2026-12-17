import { useCallback, useEffect, useRef } from 'react';
import type { Participant } from '@pomodoro/shared';
import { alarmPlayer } from '../lib/alarm-player';
import { hasNewOtherParticipant } from '../lib/participant-enter';
import { useAlarmSettings } from './useAlarmSettings';

export type NotifyParticipants = (
  participants: readonly Participant[],
  selfId: string,
  isSnapshot: boolean,
) => void;

// 참여자 목록을 받을 때마다 부를 함수를 돌려준다. 다른 참여자가 새로 생기면 알림음 설정의 음량으로 입장음을 울린다.
// 연결이 열린 뒤 처음 받은 목록(isSnapshot)은 기준으로만 삼고 울리지 않는다(내 입장·재연결·자동 재입장).
// 돌려주는 함수는 바뀌지 않는다. SSE effect의 의존성이라 바뀌면 연결이 다시 열린다
export function useParticipantEnterAlarm(): NotifyParticipants {
  const { volumePercent } = useAlarmSettings();
  const volumePercentRef = useRef(volumePercent);
  volumePercentRef.current = volumePercent;
  const prevIdsRef = useRef<ReadonlySet<string> | null>(null);

  useEffect(() => {
    alarmPlayer.preloadParticipantEnter();
  }, []);

  return useCallback((participants, selfId, isSnapshot) => {
    const prevIds = prevIdsRef.current;
    prevIdsRef.current = new Set(participants.map(({ id }) => id));
    if (isSnapshot || prevIds === null) return;
    if (!hasNewOtherParticipant(prevIds, participants, selfId)) return;
    // 자동 재생이 막히면 소리 없이 넘어간다
    void alarmPlayer.playParticipantEnter(volumePercentRef.current);
  }, []);
}
