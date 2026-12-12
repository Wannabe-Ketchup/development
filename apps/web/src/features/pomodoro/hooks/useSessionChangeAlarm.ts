import { useEffect } from 'react';
import type { RoomMode } from '@pomodoro/shared';
import { alarmPlayer } from '../lib/alarm-player';
import { useAlarmSettings } from './useAlarmSettings';
import { useSessionChange } from './useSessionChange';

const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'keydown'] as const;

// 세션(mode 또는 회차)이 바뀔 때마다 내가 고른 알림음을 고른 음량으로 재생한다.
// 리셋으로 바뀐 세션과 처음 받은 세션에는 울리지 않는다. 방 정보를 받기 전에는 undefined를 넘긴다.
export function useSessionChangeAlarm(
  mode: RoomMode | undefined,
  currentCycle: number | undefined,
  isReset: boolean,
) {
  const { alarmId, volumePercent } = useAlarmSettings();

  // 고른 소리 하나만 받아 둔다
  useEffect(() => {
    alarmPlayer.preload(alarmId);
  }, [alarmId]);

  // 사용자 입력이 있을 때마다 자동재생 잠금을 푼다. 한 번만 풀면 iOS에서 다른 앱에 다녀온 뒤
  // 다시 멈춘 소리를 깨우지 못한다. iOS는 touchend를 소리를 허락하는 입력으로 보므로 함께 듣는다
  useEffect(() => {
    const unlock = () => alarmPlayer.unlock();
    UNLOCK_EVENTS.forEach((type) => window.addEventListener(type, unlock));
    return () => {
      UNLOCK_EVENTS.forEach((type) => window.removeEventListener(type, unlock));
    };
  }, []);

  useSessionChange(mode, currentCycle, isReset, () => {
    // 자동재생이 막히면 화면 표시로만 알린다
    void alarmPlayer.play(alarmId, volumePercent, 'session');
  });
}
