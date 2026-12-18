import type { RoomMode } from '../types/room.js';

export const ENTRY_PATH = {
  CREATE: 'create',
  INVITE_CODE: 'invite_code',
  LINK: 'link',
} as const;
export type EntryPath = (typeof ENTRY_PATH)[keyof typeof ENTRY_PATH];
// web이 입장 요청으로 보낼 수 있는 값. 초대코드 입장은 api가 엔드포인트로 안다
export type ClientEntryPath = Exclude<EntryPath, 'invite_code'>;

export const TIMER_USE_TRIGGER = {
  STARTED_SELF: 'started_self',
  STARTED_BY_OTHER: 'started_by_other',
  RESUMED: 'resumed',
  JOINED_RUNNING: 'joined_running',
} as const;
export type TimerUseTrigger =
  (typeof TIMER_USE_TRIGGER)[keyof typeof TIMER_USE_TRIGGER];

export const RUN_END_REASON = {
  COMPLETED: 'completed',
  RESET: 'reset',
  ROOM_EMPTIED: 'room_emptied',
} as const;
export type RunEndReason = (typeof RUN_END_REASON)[keyof typeof RUN_END_REASON];

export const LEAVE_CAUSE = {
  GRACE_EXPIRED: 'grace_expired',
  MOVED_ROOM: 'moved_room',
} as const;
export type LeaveCause = (typeof LEAVE_CAUSE)[keyof typeof LEAVE_CAUSE];

export const ANALYTICS_TIMER_STATUS = {
  IDLE: 'idle',
  RUNNING: 'running',
  PAUSED: 'paused',
} as const;
export type AnalyticsTimerStatus =
  (typeof ANALYTICS_TIMER_STATUS)[keyof typeof ANALYTICS_TIMER_STATUS];

type NoProperties = Record<string, never>;

interface RoomEventBase {
  room_key: string;
  participant_id: string;
}

interface FeatureEventBase extends RoomEventBase {
  participant_count: number;
}

// 이벤트 이름 → 속성. api·web 모두 이 표에 있는 속성만 보낸다(docs/analytics/tracking-plan.md)
export interface AnalyticsEventProperties {
  home_viewed: NoProperties;
  intro_book_opened: NoProperties;
  room_tour_opened: NoProperties;
  lp_played: NoProperties;
  lamp_toggled: { is_on: boolean };
  room_joined: RoomEventBase & {
    entry_path: EntryPath;
    timer_status: AnalyticsTimerStatus;
    participant_count: number;
    is_restored: boolean;
    seconds_since_left?: number;
  };
  room_left: RoomEventBase & {
    leave_cause: LeaveCause;
    room_mode: RoomMode;
    cycle: number;
    timer_status: AnalyticsTimerStatus;
    completed_laps: number;
    stay_seconds: number;
    timer_running_seconds: number;
    max_participant_count_while_running: number;
  };
  timer_use_started: RoomEventBase & {
    trigger: TimerUseTrigger;
    participant_count: number;
  };
  timer_run_ended: RoomEventBase & {
    end_reason: RunEndReason;
    reached_cycle: number;
    run_seconds: number;
    participant_count_at_start: number;
    max_participant_count: number;
    participant_count_at_end: number;
    together: boolean;
    focus_minutes: number;
    break_minutes: number;
  };
  chat_message_sent: FeatureEventBase;
  status_message_saved: FeatureEventBase & { is_cleared: boolean };
  nickname_changed: FeatureEventBase;
  timer_settings_saved: FeatureEventBase & {
    focus_minutes: number;
    break_minutes: number;
  };
  timer_paused: FeatureEventBase & { cycle: number; room_mode: RoomMode };
  timer_reset: FeatureEventBase & { cycle: number; room_mode: RoomMode };
}

export type AnalyticsEventName = keyof AnalyticsEventProperties;
export type WebAnalyticsEventName =
  | 'home_viewed'
  | 'intro_book_opened'
  | 'room_tour_opened'
  | 'lp_played'
  | 'lamp_toggled';
export type ServerAnalyticsEventName = Exclude<
  AnalyticsEventName,
  WebAnalyticsEventName
>;
