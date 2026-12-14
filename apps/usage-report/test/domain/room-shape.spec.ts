import { describe, expect, it } from 'vitest';
import { RoomShape } from '../../src/domain/room-shape';
import {
  created,
  DEFAULTS,
  deleted,
  entered,
  focusFinished,
  giftBoxOpened,
  chat,
  left,
  restoredTimeline,
} from '../support/builders';

describe('RoomShape', () => {
  describe('of', () => {
    it('다른 사람과 함께 있던 시간이 합쳐서 60초 이상이면 함께 쓴 사람이다', () => {
      // given
      const room = restoredTimeline([
        created('2026-12-03T10:00:00'),
        entered('2026-12-03T10:00:00', 'p-1'),
        entered('2026-12-03T10:00:30', 'p-2'),
        left('2026-12-03T10:01:00', 'p-1'),
        left('2026-12-03T10:01:00', 'p-2'),
        entered('2026-12-03T10:05:00', 'p-1'),
        entered('2026-12-03T10:05:00', 'p-2'),
        left('2026-12-03T10:06:00', 'p-1'),
        left('2026-12-03T10:05:30', 'p-2'),
      ]);

      // when
      const shape = RoomShape.of([room], DEFAULTS);

      // then
      expect([shape.alonePeople(), shape.togetherPeople()]).toEqual([0, 2]);
    });

    it('짝수 개의 중앙값은 가운데 두 값의 평균이다', () => {
      // given
      const once = restoredTimeline([
        created('2026-12-03T10:00:00', 'room-a'),
        focusFinished('2026-12-03T10:30:00', 1, 'room-a'),
      ]);
      const twice = restoredTimeline([
        created('2026-12-03T10:00:00', 'room-b'),
        focusFinished('2026-12-03T10:30:00', 1, 'room-b'),
        focusFinished('2026-12-03T11:00:00', 2, 'room-b'),
      ]);

      // when
      const shape = RoomShape.of([once, twice], DEFAULTS);

      // then
      expect(shape.medianFocusFinished()).toBe(1.5);
    });

    it('진행 중인 방은 머문 시간 중앙값에서 뺀다', () => {
      // given
      const finished = restoredTimeline([
        created('2026-12-03T10:00:00', 'room-a'),
        entered('2026-12-03T10:00:00', 'p-1', 'room-a'),
        left('2026-12-03T10:30:00', 'p-1', 'room-a'),
        deleted('2026-12-03T11:00:00', 'room-a'),
      ]);
      const inProgress = restoredTimeline([
        created('2026-12-03T10:00:00', 'room-b'),
        entered('2026-12-03T10:00:00', 'p-2', 'room-b'),
        left('2026-12-03T12:00:00', 'p-2', 'room-b'),
      ]);

      // when
      const shape = RoomShape.of([finished, inProgress], DEFAULTS);

      // then
      expect(shape.medianStayedMinutes()).toBe(30);
    });

    it('채팅은 1건 이상 보낸 방만 방 수에 넣고 건수는 모두 더한다', () => {
      // given
      const chatted = restoredTimeline([
        created('2026-12-03T10:00:00', 'room-a'),
        chat('2026-12-03T10:01:00', 'room-a'),
        chat('2026-12-03T10:02:00', 'room-a'),
      ]);
      const quiet = restoredTimeline([
        created('2026-12-03T10:00:00', 'room-b'),
      ]);

      // when
      const shape = RoomShape.of([chatted, quiet], DEFAULTS);

      // then
      expect([shape.chatRooms(), shape.chats()]).toEqual([1, 2]);
    });

    it('여러 방에서 선물 상자를 연 사람도 한 명으로 센다', () => {
      // given
      const first = restoredTimeline([
        created('2026-12-03T10:00:00', 'room-a'),
        giftBoxOpened('2026-12-03T10:01:00', 'p-1', 'room-a'),
        giftBoxOpened('2026-12-03T10:02:00', 'p-1', 'room-a'),
      ]);
      const second = restoredTimeline([
        created('2026-12-03T11:00:00', 'room-b'),
        giftBoxOpened('2026-12-03T11:01:00', 'p-1', 'room-b'),
        giftBoxOpened('2026-12-03T11:02:00', 'p-2', 'room-b'),
      ]);

      // when
      const shape = RoomShape.of([first, second], DEFAULTS);

      // then
      expect([shape.giftBoxPeople(), shape.giftBoxOpens()]).toEqual([2, 4]);
    });
  });
});
