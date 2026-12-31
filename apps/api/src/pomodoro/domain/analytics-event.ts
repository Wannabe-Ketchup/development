import type {
  AnalyticsEventProperties,
  EntryPath,
  LeaveCause,
  RoomMode,
  ServerAnalyticsEventName,
} from '@pomodoro/shared';
import { RoomKey } from './room-key';
import type { EnterResult, LeaveResult, Room, TimerUse } from './room.entity';
import type { TimerRunSummary } from './timer-run';

// 서버가 Amplitude로 보내는 이벤트. 속성은 shared의 이벤트 표에 있는 값만 담는다
export interface ServerAnalyticsEvent<
  N extends ServerAnalyticsEventName = ServerAnalyticsEventName,
> {
  name: N;
  // null이면 어댑터가 보내지 않는다
  deviceId: string | null;
  time: Date;
  // 재시도 중복을 막는다
  insertId: string;
  properties: AnalyticsEventProperties[N];
}

function event<N extends ServerAnalyticsEventName>(
  name: N,
  props: {
    deviceId: string | null;
    participantId: string;
    time: Date;
    properties: AnalyticsEventProperties[N];
  },
): ServerAnalyticsEvent<N> {
  return {
    name,
    deviceId: props.deviceId,
    time: props.time,
    insertId: `${name}:${props.participantId}:${props.time.getTime()}`,
    properties: props.properties,
  };
}

function featureBase(room: Room, participantId: string) {
  return {
    room_key: RoomKey.of(room.roomId),
    participant_id: participantId,
    participant_count: room.participantCount(),
  };
}

function deviceIdOf(room: Room, participantId: string): string | null {
  return room.participants.get(participantId)?.stay.deviceId ?? null;
}

// 조립 함수는 Room·결과 객체에서 속성을 뽑기만 한다
export const AnalyticsEvents = {
  roomJoined(
    room: Room,
    result: EnterResult,
    entryPath: EntryPath,
    now: Date,
  ): ServerAnalyticsEvent<'room_joined'> {
    const { participant } = result;
    return event('room_joined', {
      deviceId: participant.stay.deviceId,
      participantId: participant.id,
      time: now,
      properties: {
        room_key: RoomKey.of(room.roomId),
        participant_id: participant.id,
        entry_path: entryPath,
        timer_status: room.analyticsTimerStatus(),
        participant_count: room.participantCount(),
        is_restored: result.isRestored,
        seconds_since_left: result.secondsSinceLeft,
      },
    });
  },

  roomLeft(
    room: Room,
    result: LeaveResult,
    cause: LeaveCause,
    now: Date,
  ): ServerAnalyticsEvent<'room_left'> {
    const { participant } = result;
    const summary = participant.stay.summarize(now);
    return event('room_left', {
      deviceId: participant.stay.deviceId,
      participantId: participant.id,
      time: now,
      properties: {
        room_key: RoomKey.of(room.roomId),
        participant_id: participant.id,
        leave_cause: cause,
        room_mode: result.mode,
        cycle: result.cycle,
        timer_status: result.timerStatus,
        completed_laps: participant.completedCycles,
        stay_seconds: summary.staySeconds,
        timer_running_seconds: summary.timerRunningSeconds,
        max_participant_count_while_running:
          summary.maxParticipantCountWhileRunning,
      },
    });
  },

  timerUseStarted(
    room: Room,
    use: TimerUse,
    now: Date,
  ): ServerAnalyticsEvent<'timer_use_started'> {
    return event('timer_use_started', {
      deviceId: use.participant.stay.deviceId,
      participantId: use.participant.id,
      time: now,
      properties: {
        ...featureBase(room, use.participant.id),
        trigger: use.trigger,
      },
    });
  },

  // 시작한 사람(없으면 진행 중 본 다른 참여자)의 기기 ID로 보낸다
  timerRunEnded(
    room: Room,
    summary: TimerRunSummary,
  ): ServerAnalyticsEvent<'timer_run_ended'> {
    return event('timer_run_ended', {
      deviceId: summary.reporterDeviceId,
      participantId: summary.reporterId,
      time: summary.endedAt,
      properties: {
        room_key: RoomKey.of(room.roomId),
        participant_id: summary.reporterId,
        end_reason: summary.reason,
        reached_cycle: summary.reachedCycle,
        run_seconds: summary.runSeconds,
        participant_count_at_start: summary.participantCountAtStart,
        max_participant_count: summary.maxParticipantCount,
        participant_count_at_end: summary.participantCountAtEnd,
        together: summary.together,
        focus_minutes: summary.focusMinutes,
        break_minutes: summary.breakMinutes,
      },
    });
  },

  chatMessageSent(
    room: Room,
    participantId: string,
    now: Date,
  ): ServerAnalyticsEvent<'chat_message_sent'> {
    return event('chat_message_sent', {
      deviceId: deviceIdOf(room, participantId),
      participantId,
      time: now,
      properties: featureBase(room, participantId),
    });
  },

  statusMessageSaved(
    room: Room,
    participantId: string,
    now: Date,
    statusMessage: string,
  ): ServerAnalyticsEvent<'status_message_saved'> {
    return event('status_message_saved', {
      deviceId: deviceIdOf(room, participantId),
      participantId,
      time: now,
      properties: {
        ...featureBase(room, participantId),
        is_cleared: statusMessage === '',
      },
    });
  },

  nicknameChanged(
    room: Room,
    participantId: string,
    now: Date,
  ): ServerAnalyticsEvent<'nickname_changed'> {
    return event('nickname_changed', {
      deviceId: deviceIdOf(room, participantId),
      participantId,
      time: now,
      properties: featureBase(room, participantId),
    });
  },

  timerSettingsSaved(
    room: Room,
    participantId: string,
    now: Date,
    minutes: { focusMinutes: number; breakMinutes: number },
  ): ServerAnalyticsEvent<'timer_settings_saved'> {
    return event('timer_settings_saved', {
      deviceId: deviceIdOf(room, participantId),
      participantId,
      time: now,
      properties: {
        ...featureBase(room, participantId),
        focus_minutes: minutes.focusMinutes,
        break_minutes: minutes.breakMinutes,
      },
    });
  },

  timerPaused(
    room: Room,
    participantId: string,
    now: Date,
  ): ServerAnalyticsEvent<'timer_paused'> {
    return event('timer_paused', {
      deviceId: deviceIdOf(room, participantId),
      participantId,
      time: now,
      properties: {
        ...featureBase(room, participantId),
        cycle: room.currentCycle,
        room_mode: room.mode,
      },
    });
  },

  // 리셋하면 모드·회차가 지워지므로 리셋 직전 값을 받는다
  timerReset(
    room: Room,
    participantId: string,
    now: Date,
    before: { cycle: number; mode: RoomMode },
  ): ServerAnalyticsEvent<'timer_reset'> {
    return event('timer_reset', {
      deviceId: deviceIdOf(room, participantId),
      participantId,
      time: now,
      properties: {
        ...featureBase(room, participantId),
        cycle: before.cycle,
        room_mode: before.mode,
      },
    });
  },
};
