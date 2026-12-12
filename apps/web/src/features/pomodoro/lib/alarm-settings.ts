import {
  DEFAULT_SESSION_ALARM_ID,
  isSessionAlarmId,
  type SessionAlarmId,
} from './session-alarms';

// 50%가 원래 파일 크기다. 기본값을 가운데에 두어 더 크게 듣고 싶은 사람이 올릴 수 있게 한다
export const ALARM_VOLUME_PERCENT = {
  MIN: 0,
  MAX: 100,
  STEP: 5,
  DEFAULT: 50,
} as const;

export interface AlarmSettings {
  alarmId: SessionAlarmId;
  volumePercent: number;
}

const ALARM_ID_KEY = 'sessionAlarmId';
const ALARM_VOLUME_KEY = 'sessionAlarmVolume';

const DEFAULT_ALARM_SETTINGS: AlarmSettings = {
  alarmId: DEFAULT_SESSION_ALARM_ID,
  volumePercent: ALARM_VOLUME_PERCENT.DEFAULT,
};

// 저장소가 막혀 저장하지 못했을 때 이번 방문 동안 쓰는 값
let unsavedSettings: AlarmSettings | null = null;
const listeners = new Set<() => void>();

// 저장소에 있던 글자를 설정 값으로 바꾼다. 값이 이상하면 그 값만 기본값으로 바꾼다
export function parseAlarmSettings(raw: {
  alarmId: string | null;
  volume: string | null;
}): AlarmSettings {
  return {
    alarmId: isSessionAlarmId(raw.alarmId)
      ? raw.alarmId
      : DEFAULT_ALARM_SETTINGS.alarmId,
    volumePercent: parseVolumePercent(raw.volume),
  };
}

function parseVolumePercent(raw: string | null): number {
  if (raw === null || !/^\d+$/.test(raw)) return ALARM_VOLUME_PERCENT.DEFAULT;
  const volumePercent = Number(raw);
  const isInRange =
    ALARM_VOLUME_PERCENT.MIN <= volumePercent &&
    volumePercent <= ALARM_VOLUME_PERCENT.MAX;
  const isStepAligned = volumePercent % ALARM_VOLUME_PERCENT.STEP === 0;
  return isInRange && isStepAligned
    ? volumePercent
    : ALARM_VOLUME_PERCENT.DEFAULT;
}

// 저장소를 막은 브라우저는 이름에 접근만 해도 예외가 나므로 접근까지 try 안에서 한다
export function readAlarmSettings(): AlarmSettings {
  if (unsavedSettings) return unsavedSettings;
  try {
    return parseAlarmSettings({
      alarmId: localStorage.getItem(ALARM_ID_KEY),
      volume: localStorage.getItem(ALARM_VOLUME_KEY),
    });
  } catch {
    return DEFAULT_ALARM_SETTINGS;
  }
}

// 저장하지 못해도 이번 방문 동안은 바꾼 값으로 동작한다
export function writeAlarmSettings(settings: AlarmSettings): void {
  try {
    localStorage.setItem(ALARM_ID_KEY, settings.alarmId);
    localStorage.setItem(ALARM_VOLUME_KEY, String(settings.volumePercent));
    unsavedSettings = null;
  } catch {
    unsavedSettings = settings;
  }
  notifyListeners();
}

// 이 탭에서 바꾼 경우와 다른 브라우저 탭에서 바꾼 경우 모두 onChange를 부른다
export function subscribeAlarmSettings(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener('storage', handleStorage);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0)
      window.removeEventListener('storage', handleStorage);
  };
}

function handleStorage(event: StorageEvent) {
  const isAlarmKey =
    event.key === ALARM_ID_KEY || event.key === ALARM_VOLUME_KEY;
  // key가 null이면 저장소를 통째로 비운 것이다
  if (event.key !== null && !isAlarmKey) return;
  // 다른 탭이 저장소에 쓴 값이 더 최신이다
  unsavedSettings = null;
  notifyListeners();
}

function notifyListeners() {
  listeners.forEach((listener) => listener());
}
