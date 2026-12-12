// 출처: Pixabay "New Notification 3" (Dragon Studio)
import alarm1Url from '@/assets/session-alarm-1.mp3';
// 출처: Pixabay "New Notification 050" (Universfield)
import alarm2Url from '@/assets/session-alarm-2.mp3';
// 출처: Pixabay "New Notification 010" (Universfield)
import alarm3Url from '@/assets/session-alarm-3.mp3';
// 출처: Pixabay "Gentle Reminder Chime" (Chisper, AI generated)
import alarm4Url from '@/assets/session-alarm-4.mp3';

export const SESSION_ALARM_ID = {
  ALARM_1: 'alarm-1',
  ALARM_2: 'alarm-2',
  ALARM_3: 'alarm-3',
  ALARM_4: 'alarm-4',
} as const;
export type SessionAlarmId =
  (typeof SESSION_ALARM_ID)[keyof typeof SESSION_ALARM_ID];

export interface SessionAlarm {
  id: SessionAlarmId;
  // 화면 이름. 소리 특징 대신 번호로 붙이고 기본에만 "(기본)"을 붙인다
  label: string;
  url: string;
}

// 저장값은 id라 화면 이름을 바꿔도 사용자 설정이 유지된다. 권리 문제로 빼면 그 id를 고른 사람은 기본음으로 돌아간다
export const SESSION_ALARMS: readonly SessionAlarm[] = [
  { id: SESSION_ALARM_ID.ALARM_1, label: '알림음 1 (기본)', url: alarm1Url },
  { id: SESSION_ALARM_ID.ALARM_2, label: '알림음 2', url: alarm2Url },
  { id: SESSION_ALARM_ID.ALARM_3, label: '알림음 3', url: alarm3Url },
  { id: SESSION_ALARM_ID.ALARM_4, label: '알림음 4', url: alarm4Url },
];

export const DEFAULT_SESSION_ALARM_ID = SESSION_ALARM_ID.ALARM_1;

export function isSessionAlarmId(value: unknown): value is SessionAlarmId {
  return SESSION_ALARMS.some((alarm) => alarm.id === value);
}

export function findSessionAlarm(id: SessionAlarmId): SessionAlarm {
  const found = SESSION_ALARMS.find((alarm) => alarm.id === id);
  // id 타입이 목록과 같아 도달하지 않는다
  return found ?? SESSION_ALARMS[0];
}
