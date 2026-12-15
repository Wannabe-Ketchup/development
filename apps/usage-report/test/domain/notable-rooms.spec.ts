import { describe, expect, it } from 'vitest';
import { KstDay } from '../../src/domain/kst-day';
import { NotableRooms } from '../../src/domain/notable-rooms';
import { RoomLogEvent } from '../../src/domain/room-log-event';
import {
  breakFinished,
  chat,
  created,
  deleted,
  entered,
  left,
  restoredTimeline,
} from '../support/builders';

const day = KstDay.of('2026-12-03');

// 사람 수·채팅·완주 횟수와 머문 분을 정해 방 하나를 만든다. 사람은 모두 만든 시각에 들어와 머문 시간만큼 있다가 나간다
function roomOf(props: {
  hour: number;
  roomId: string;
  people?: number;
  chats?: number;
  completions?: number;
  stayedMin?: number;
}) {
  const hh = String(props.hour).padStart(2, '0');
  const roomId = props.roomId;
  const stayed = props.stayedMin ?? 30;
  const leaveAt = `2026-12-03T${hh}:${String(stayed % 60).padStart(2, '0')}:00`;
  const events: RoomLogEvent[] = [
    created(`2026-12-03T${hh}:00:00`, roomId),
    ...Array.from({ length: props.people ?? 1 }, (_, index) =>
      entered(`2026-12-03T${hh}:00:00`, `${roomId}-p${index}`, roomId),
    ),
    ...Array.from({ length: props.chats ?? 0 }, () =>
      chat(`2026-12-03T${hh}:00:30`, roomId),
    ),
    ...Array.from({ length: props.completions ?? 0 }, () =>
      breakFinished(`2026-12-03T${hh}:00:40`, 4, roomId),
    ),
    ...Array.from({ length: props.people ?? 1 }, (_, index) =>
      left(leaveAt, `${roomId}-p${index}`, roomId),
    ),
    deleted(leaveAt, roomId),
  ];
  return restoredTimeline(events);
}

describe('NotableRooms', () => {
  describe('of', () => {
    it('기준에 여러 개 걸린 방을 먼저 고르고 최대 3개만 보여 준다', () => {
      // given
      const rooms = [
        roomOf({ hour: 10, roomId: 'a', people: 3, stayedMin: 30 }),
        roomOf({
          hour: 11,
          roomId: 'b',
          people: 3,
          completions: 2,
          stayedMin: 20,
        }),
        roomOf({ hour: 12, roomId: 'c', chats: 50, stayedMin: 50 }),
        roomOf({ hour: 13, roomId: 'd', people: 3, stayedMin: 55 }),
      ];

      // when
      const notable = NotableRooms.of(rooms, day);

      // then
      expect(notable.items().map((item) => item.createdHour)).toEqual([
        11, 13, 12,
      ]);
    });

    it.each([
      { 기준: '3명', props: { people: 3 } },
      { 기준: '채팅 50건', props: { chats: 50 } },
      { 기준: '완주 2회', props: { completions: 2 } },
    ])('$기준이 경계값이면 눈에 띄는 방이다', ({ props }) => {
      // given
      const rooms = [roomOf({ hour: 10, roomId: 'a', ...props })];

      // when
      const notable = NotableRooms.of(rooms, day);

      // then
      expect(notable.items()).toHaveLength(1);
    });
  });
});
