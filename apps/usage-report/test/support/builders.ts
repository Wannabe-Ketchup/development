import { Crowd } from '../../src/domain/crowd';
import { DaySummary } from '../../src/domain/day-summary';
import { KstDay } from '../../src/domain/kst-day';
import { LogLine } from '../../src/domain/log-line';
import { NotableRooms } from '../../src/domain/notable-rooms';
import { RoomFunnel, RoomFunnelValues } from '../../src/domain/room-funnel';
import { RoomLogEvent } from '../../src/domain/room-log-event';
import { RoomShape } from '../../src/domain/room-shape';
import { RoomTimeline } from '../../src/domain/room-timeline';

export const DEFAULTS = { focusSec: 1500, breakSec: 300 };

// '2026-12-03T10:00:00'처럼 KST 시각을 적는다
export const kst = (text: string): Date => new Date(`${text}+09:00`);

export const created = (at: string, roomId = 'room-1'): RoomLogEvent => ({
  kind: 'room_created',
  at: kst(at),
  roomId,
});

export const entered = (
  at: string,
  participantId: string,
  roomId = 'room-1',
): RoomLogEvent => ({
  kind: 'room_entered',
  at: kst(at),
  roomId,
  participantId,
});

export const left = (
  at: string,
  participantId: string,
  roomId = 'room-1',
): RoomLogEvent => ({
  kind: 'room_left',
  at: kst(at),
  roomId,
  participantId,
});

export const deleted = (at: string, roomId = 'room-1'): RoomLogEvent => ({
  kind: 'empty_room_deleted',
  at: kst(at),
  roomId,
});

export const durationChanged = (
  at: string,
  focusSec: number,
  breakSec: number,
  roomId = 'room-1',
): RoomLogEvent => ({
  kind: 'timer_duration_changed',
  at: kst(at),
  roomId,
  focusSec,
  breakSec,
});

export const focusStarted = (
  at: string,
  focusSec: number,
  options: { cycle?: number; byParticipant?: boolean; roomId?: string } = {},
): RoomLogEvent => ({
  kind: 'focus_started',
  at: kst(at),
  roomId: options.roomId ?? 'room-1',
  cycle: options.cycle ?? 1,
  focusSec,
  byParticipant: options.byParticipant ?? true,
});

export const focusFinished = (
  at: string,
  cycle = 1,
  roomId = 'room-1',
): RoomLogEvent => ({ kind: 'focus_finished', at: kst(at), roomId, cycle });

export const breakFinished = (
  at: string,
  cycle: number,
  roomId = 'room-1',
): RoomLogEvent => ({
  kind: 'break_finished',
  at: kst(at),
  roomId,
  cycle,
  totalCycle: 4,
});

export const reset = (at: string, roomId = 'room-1'): RoomLogEvent => ({
  kind: 'timer_reset',
  at: kst(at),
  roomId,
});

export const chat = (at: string, roomId = 'room-1'): RoomLogEvent => ({
  kind: 'chat_sent',
  at: kst(at),
  roomId,
});

export const giftBoxOpened = (
  at: string,
  participantId: string,
  roomId = 'room-1',
): RoomLogEvent => ({
  kind: 'gift_box_opened',
  at: kst(at),
  roomId,
  participantId,
});

export const serverStarted = (at: string): RoomLogEvent => ({
  kind: 'server_started',
  at: kst(at),
});

export const logLine = (at: string, message: string, order = 0n): LogLine =>
  LogLine.of({ at: kst(at), order, message });

// 집계 시점을 넉넉히 늦게 잡은 방 타임라인
export function timelineOf(
  events: RoomLogEvent[],
  options: { serverStarts?: Date[]; asOf?: string } = {},
): RoomTimeline {
  const createdEvent = events.find((event) => event.kind === 'room_created')!;
  return RoomTimeline.of({
    createdAt: createdEvent.at,
    events,
    serverStarts: options.serverStarts ?? [],
    asOf: kst(options.asOf ?? '2026-12-04T09:00:00'),
  });
}

// 집계 시점을 넉넉히 늦게 잡고, 빈 방 삭제 로그가 있으면 그때 끝난 방으로 되살린다
export function restoredTimeline(
  events: RoomLogEvent[],
  options: { asOf?: string } = {},
): RoomTimeline {
  return RoomTimeline.restore({
    createdAt: events.find((event) => event.kind === 'room_created')!.at,
    events,
    endedAt: events.find((event) => event.kind === 'empty_room_deleted')?.at,
    asOf: kst(options.asOf ?? '2026-12-04T09:00:00'),
  });
}

export function funnelValues(
  values: Partial<RoomFunnelValues> = {},
): RoomFunnelValues {
  return {
    created: 0,
    entered: 0,
    timerStarted: 0,
    focusFinished: 0,
    completed: 0,
    completionDistribution: [],
    inProgress: 0,
    ...values,
  };
}

// 퍼널만 의미 있는 하루 요약
export function summaryWithFunnel(
  ymd: string,
  values: Partial<RoomFunnelValues>,
): DaySummary {
  return DaySummary.restore({
    day: KstDay.of(ymd),
    funnel: RoomFunnel.restore(funnelValues(values)),
    shape: RoomShape.restore({
      aloneRooms: 0,
      togetherBySize: [],
      alonePeople: 0,
      togetherPeople: 0,
      medianFocusFinished: undefined,
      medianStayedMinutes: undefined,
      customDurationRooms: 0,
      resetRooms: 0,
      resetForCustomRooms: 0,
      chatRooms: 0,
      chats: 0,
      giftBoxPeople: 0,
      giftBoxOpens: 0,
    }),
    crowd: Crowd.restore({
      busiestHour: undefined,
      visitors: 0,
      peakConcurrent: 0,
    }),
    notable: NotableRooms.restore([]),
    serverRestarts: [],
  });
}
