import { describe, expect, it } from 'vitest';
import { LogLine } from '../../src/domain/log-line';
import { parseRoomLogEvent } from '../../src/domain/room-log-event';
import { SummaryFailedError } from '../../src/domain/summary-failed.error';

const at = new Date('2026-12-03T01:00:00Z');
const lineOf = (message: string) => LogLine.of({ at, order: 0n, message });

describe('parseRoomLogEvent', () => {
  it.each([
    {
      문구: '방을 만들었습니다',
      message: '방을 만들었습니다. roomId=room-1',
      kind: 'room_created',
    },
    {
      문구: '방에 입장했습니다',
      message:
        '방에 입장했습니다. roomId=room-1, participantId=p-1, participantCount=2',
      kind: 'room_entered',
    },
    {
      문구: '방에서 퇴장했습니다',
      message:
        '방에서 퇴장했습니다. roomId=room-1, participantId=p-1, participantCount=1',
      kind: 'room_left',
    },
    {
      문구: '빈 방을 삭제했습니다',
      message: '빈 방을 삭제했습니다. roomId=room-1, used=true',
      kind: 'empty_room_deleted',
    },
    {
      문구: '집중을 시작했습니다(시작 버튼)',
      message:
        '집중을 시작했습니다. roomId=room-1, participantId=p-1, cycle=1, focusSec=1500',
      kind: 'focus_started',
    },
    {
      문구: '집중을 시작했습니다(자동)',
      message: '집중을 시작했습니다. roomId=room-1, cycle=2, focusSec=1500',
      kind: 'focus_started',
    },
    {
      문구: '집중을 마쳤습니다',
      message:
        '집중을 마쳤습니다. roomId=room-1, cycle=1, participantIds=p-1,p-2',
      kind: 'focus_finished',
    },
    {
      문구: '휴식을 마쳤습니다',
      message:
        '휴식을 마쳤습니다. roomId=room-1, cycle=4, totalCycle=4, participantIds=p-1',
      kind: 'break_finished',
    },
    {
      문구: '초기화했습니다',
      message:
        '초기화했습니다. roomId=room-1, participantId=p-1, mode=FOCUS, cycle=2',
      kind: 'timer_reset',
    },
    {
      문구: '타이머 시간을 바꿨습니다',
      message:
        '타이머 시간을 바꿨습니다. roomId=room-1, participantId=p-1, focusSec=1500->2100, breakSec=300->300',
      kind: 'timer_duration_changed',
    },
    {
      문구: '서버 시작',
      message: 'Nest application successfully started',
      kind: 'server_started',
    },
  ])('$문구 로그는 $kind 이벤트로 읽는다', ({ message, kind }) => {
    // given
    const line = lineOf(message);

    // when
    const event = parseRoomLogEvent(line);

    // then
    expect(event?.kind).toBe(kind);
  });

  it('시간 변경 로그는 바뀐 뒤 값을 설정으로 읽는다', () => {
    // given
    const line = lineOf(
      '타이머 시간을 바꿨습니다. roomId=room-1, participantId=p-1, focusSec=1500->2100, breakSec=300->600',
    );

    // when
    const event = parseRoomLogEvent(line);

    // then
    expect(event).toMatchObject({ focusSec: 2100, breakSec: 600 });
  });

  it.each([
    {
      요청: 'POST',
      method: 'POST',
      url: '/pomodoro/room/room-1/chat-message',
      counted: true,
    },
    {
      요청: 'GET',
      method: 'GET',
      url: '/pomodoro/room/room-1/chat-message',
      counted: false,
    },
    {
      요청: 'POST(/api 접두사)',
      method: 'POST',
      url: '/api/pomodoro/room/room-1/chat-message',
      counted: true,
    },
    {
      요청: 'POST(쿼리스트링)',
      method: 'POST',
      url: '/pomodoro/room/room-1/chat-message?x=1',
      counted: true,
    },
  ])('채팅 전송은 POST 채팅 주소만 센다: $요청', ({ method, url, counted }) => {
    // given
    const line = lineOf(
      `ip=203.0.113.1 participantId=p-1 method=${method} url=${url} START`,
    );

    // when
    const event = parseRoomLogEvent(line);

    // then
    expect(event?.kind === 'chat_sent').toBe(counted);
  });

  it.each([
    { 요청: '참여자 ID가 있으면', participantId: 'p-1', counted: true },
    { 요청: '세션 없는 요청(none)이면', participantId: 'none', counted: false },
  ])('선물 상자 열기는 $요청 센다', ({ participantId, counted }) => {
    // given
    const line = lineOf(
      `ip=203.0.113.1 participantId=${participantId} method=POST url=/pomodoro/room/room-1/participant/gift-box-open START`,
    );

    // when
    const event = parseRoomLogEvent(line);

    // then
    expect(event?.kind === 'gift_box_opened').toBe(counted);
  });

  it('알려진 문구인데 필드가 빠지면 로그 형식이 바뀌었다고 실패한다', () => {
    // given
    const line = lineOf('방에 입장했습니다. roomId=room-1');

    // when & then
    expect(() => parseRoomLogEvent(line)).toThrow(SummaryFailedError);
  });
});
