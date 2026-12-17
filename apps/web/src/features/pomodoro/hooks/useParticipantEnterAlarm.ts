import { useCallback, useEffect, useRef } from 'react';
import { alarmPlayer } from '../lib/alarm-player';
import { useAlarmSettings } from './useAlarmSettings';

// 입장 알림음을 미리 받아 두고, 부르면 알림음 설정의 지금 음량으로 한 번 울리는 함수를 돌려준다.
// 돌려주는 함수는 바뀌지 않는다. SSE effect의 의존성이라 바뀌면 연결이 다시 열린다
export function useParticipantEnterAlarm(): () => void {
  const { volumePercent } = useAlarmSettings();
  const volumePercentRef = useRef(volumePercent);
  volumePercentRef.current = volumePercent;

  useEffect(() => {
    alarmPlayer.preloadParticipantEnter();
  }, []);

  return useCallback(() => {
    // 자동 재생이 막히면 소리 없이 넘어간다
    void alarmPlayer.playParticipantEnter(volumePercentRef.current);
  }, []);
}
