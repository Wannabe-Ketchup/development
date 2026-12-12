import { useCallback, useSyncExternalStore } from 'react';
import {
  readAlarmSettings,
  subscribeAlarmSettings,
  writeAlarmSettings,
  type AlarmSettings,
} from '../lib/alarm-settings';
import type { SessionAlarmId } from '../lib/session-alarms';

// readAlarmSettings는 부를 때마다 새 객체를 돌려주므로, 값이 같으면 이전 객체를 돌려줘 불필요한 재렌더링을 막는다
let cachedSettings = readAlarmSettings();

function getSnapshot(): AlarmSettings {
  const settings = readAlarmSettings();
  const isSame =
    settings.alarmId === cachedSettings.alarmId &&
    settings.volumePercent === cachedSettings.volumePercent;
  if (!isSame) cachedSettings = settings;
  return cachedSettings;
}

// 지금 설정을 돌려주고, 설정이 바뀌면(이 탭·다른 탭) 다시 그린다.
// 설정 창과 세션 알림(useRoomSession 안)은 화면의 서로 다른 곳이라 props로 넘길 수 없어 둘 다 이 Hook을 쓴다
export function useAlarmSettings(): {
  alarmId: SessionAlarmId;
  volumePercent: number;
  selectAlarm: (alarmId: SessionAlarmId) => void;
  changeVolume: (volumePercent: number) => void;
} {
  const { alarmId, volumePercent } = useSyncExternalStore(
    subscribeAlarmSettings,
    getSnapshot,
  );

  const selectAlarm = useCallback((nextAlarmId: SessionAlarmId) => {
    writeAlarmSettings({ ...readAlarmSettings(), alarmId: nextAlarmId });
  }, []);

  const changeVolume = useCallback((nextVolumePercent: number) => {
    writeAlarmSettings({
      ...readAlarmSettings(),
      volumePercent: nextVolumePercent,
    });
  }, []);

  return { alarmId, volumePercent, selectAlarm, changeVolume };
}
