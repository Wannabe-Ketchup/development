import { LogLine } from './log-line';
import { SummaryFailedError } from './summary-failed.error';

export const ROOM_LOG_KIND = {
  SERVER_STARTED: 'server_started',
  ROOM_CREATED: 'room_created',
  ROOM_ENTERED: 'room_entered',
  TIMER_DURATION_CHANGED: 'timer_duration_changed',
  FOCUS_STARTED: 'focus_started',
  FOCUS_FINISHED: 'focus_finished',
  BREAK_FINISHED: 'break_finished',
  TIMER_RESET: 'timer_reset',
  CHAT_SENT: 'chat_sent',
  GIFT_BOX_OPENED: 'gift_box_opened',
  ROOM_LEFT: 'room_left',
  EMPTY_ROOM_DELETED: 'empty_room_deleted',
} as const;
export type RoomLogKind = (typeof ROOM_LOG_KIND)[keyof typeof ROOM_LOG_KIND];

// 같은 초에 찍힌 이벤트를 보는 순서. 서버 시작은 같은 초의 모든 방 이벤트보다 앞이다
export const SAME_SECOND_ORDER: Record<RoomLogKind, number> = {
  server_started: 0,
  room_created: 1,
  room_entered: 2,
  chat_sent: 3,
  gift_box_opened: 3,
  timer_duration_changed: 4,
  focus_started: 5,
  focus_finished: 6,
  break_finished: 7,
  timer_reset: 8,
  room_left: 9,
  empty_room_deleted: 10,
};

export type RoomLogEvent =
  | { kind: 'server_started'; at: Date }
  | { kind: 'room_created'; at: Date; roomId: string }
  | { kind: 'room_entered'; at: Date; roomId: string; participantId: string }
  | { kind: 'room_left'; at: Date; roomId: string; participantId: string }
  | {
      kind: 'timer_duration_changed';
      at: Date;
      roomId: string;
      focusSec: number;
      breakSec: number;
    }
  | {
      kind: 'focus_started';
      at: Date;
      roomId: string;
      cycle: number;
      focusSec: number;
      byParticipant: boolean;
    }
  | { kind: 'focus_finished'; at: Date; roomId: string; cycle: number }
  | {
      kind: 'break_finished';
      at: Date;
      roomId: string;
      cycle: number;
      totalCycle: number;
    }
  | { kind: 'timer_reset'; at: Date; roomId: string }
  | { kind: 'chat_sent'; at: Date; roomId: string }
  | {
      kind: 'gift_box_opened';
      at: Date;
      roomId: string;
      participantId: string;
    }
  | { kind: 'empty_room_deleted'; at: Date; roomId: string };

// 로그 문구는 apps/api/src/pomodoro/service/*의 logger.log와 1:1이다.
// 문구가 바뀌면 여기와 docs/analytics/room-daily-summary.md를 함께 고친다.
export const ROOM_LOG_PATTERNS: ReadonlyArray<{
  kind: RoomLogKind;
  pattern: RegExp;
}> = [
  { kind: 'server_started', pattern: /Nest application successfully started/ },
  { kind: 'room_created', pattern: /^방을 만들었습니다\./ },
  { kind: 'room_entered', pattern: /^방에 입장했습니다\./ },
  { kind: 'room_left', pattern: /^방에서 퇴장했습니다\./ },
  { kind: 'empty_room_deleted', pattern: /^빈 방을 삭제했습니다\./ },
  { kind: 'focus_started', pattern: /^집중을 시작했습니다\./ },
  { kind: 'focus_finished', pattern: /^집중을 마쳤습니다\./ },
  { kind: 'break_finished', pattern: /^휴식을 마쳤습니다\./ },
  { kind: 'timer_reset', pattern: /^초기화했습니다\./ },
  { kind: 'timer_duration_changed', pattern: /^타이머 시간을 바꿨습니다\./ },
  // 요청 로그의 START 줄. ip는 읽지 않으므로 정규식에 넣지 않는다. 주소로 채팅과 선물 상자를 나눈다
  {
    kind: 'gift_box_opened',
    pattern: / method=POST url=\S+\/gift-box-open START$/,
  },
  { kind: 'chat_sent', pattern: / method=POST url=\S+ START$/ },
];

const CHAT_URL =
  /^\/(?:api\/)?pomodoro\/room\/([^/?\s]+)\/chat-message(?:\?.*)?$/;
const GIFT_BOX_URL =
  /^\/(?:api\/)?pomodoro\/room\/([^/?\s]+)\/participant\/gift-box-open$/;
// 세션 없이 온 요청의 참여자 ID 자리 값(http-logger.middleware.ts)
const NO_PARTICIPANT = 'none';

function textField(message: string, name: string): string | undefined {
  return new RegExp(`(?:^|[ ,.])${name}=([^,\\s]+)`).exec(message)?.[1];
}

function numberField(message: string, name: string): number | undefined {
  const value = textField(message, name);
  return value === undefined || !/^\d+$/.test(value)
    ? undefined
    : Number(value);
}

// 'focusSec=1500->2100'에서 바뀐 뒤 값(2100)
function changedField(message: string, name: string): number | undefined {
  const matched = new RegExp(`(?:^|[ ,.])${name}=\\d+->(\\d+)`).exec(message);
  return matched ? Number(matched[1]) : undefined;
}

function required<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new SummaryFailedError('로그 형식이 바뀌었어요');
  }
  return value;
}

// 알려진 문구가 아니면 undefined. 알려진 문구인데 필수 필드가 없으면 문구가 바뀐 것으로 보고 실패한다
export function parseRoomLogEvent(line: LogLine): RoomLogEvent | undefined {
  const message = line.message;
  const matched = ROOM_LOG_PATTERNS.find(({ pattern }) =>
    pattern.test(message),
  );
  if (!matched) return undefined;
  const at = line.at;

  if (matched.kind === 'server_started') return { kind: 'server_started', at };

  if (matched.kind === 'chat_sent') {
    const url = / url=(\S+) START$/.exec(message)?.[1] ?? '';
    const roomId = CHAT_URL.exec(url)?.[1];
    return roomId === undefined ? undefined : { kind: 'chat_sent', at, roomId };
  }

  // 세션 없는 요청은 거절되므로 연 것으로 세지 않는다
  if (matched.kind === 'gift_box_opened') {
    const url = / url=(\S+) START$/.exec(message)?.[1] ?? '';
    const roomId = GIFT_BOX_URL.exec(url)?.[1];
    const participantId = textField(message, 'participantId');
    if (roomId === undefined || !participantId) return undefined;
    if (participantId === NO_PARTICIPANT) return undefined;
    return { kind: 'gift_box_opened', at, roomId, participantId };
  }

  const roomId = required(textField(message, 'roomId'));
  switch (matched.kind) {
    case 'room_created':
      return { kind: 'room_created', at, roomId };
    case 'room_entered':
      return {
        kind: 'room_entered',
        at,
        roomId,
        participantId: required(textField(message, 'participantId')),
      };
    case 'room_left':
      return {
        kind: 'room_left',
        at,
        roomId,
        participantId: required(textField(message, 'participantId')),
      };
    case 'empty_room_deleted':
      return { kind: 'empty_room_deleted', at, roomId };
    case 'timer_reset':
      return { kind: 'timer_reset', at, roomId };
    case 'timer_duration_changed':
      return {
        kind: 'timer_duration_changed',
        at,
        roomId,
        focusSec: required(changedField(message, 'focusSec')),
        breakSec: required(changedField(message, 'breakSec')),
      };
    case 'focus_started':
      return {
        kind: 'focus_started',
        at,
        roomId,
        cycle: required(numberField(message, 'cycle')),
        focusSec: required(numberField(message, 'focusSec')),
        byParticipant: textField(message, 'participantId') !== undefined,
      };
    case 'focus_finished':
      return {
        kind: 'focus_finished',
        at,
        roomId,
        cycle: required(numberField(message, 'cycle')),
      };
    case 'break_finished':
      return {
        kind: 'break_finished',
        at,
        roomId,
        cycle: required(numberField(message, 'cycle')),
        totalCycle: required(numberField(message, 'totalCycle')),
      };
    default:
      return undefined;
  }
}
