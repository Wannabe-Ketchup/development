import { describe, expect, it } from 'vitest';
import { Crowd } from '../../src/domain/crowd';
import { KstDay } from '../../src/domain/kst-day';
import { RoomLogEvents } from '../../src/domain/room-log-events';
import { created, entered, serverStarted } from '../support/builders';

describe('Crowd', () => {
  const day = KstDay.of('2026-12-03');

  describe('peakConcurrent', () => {
    it('자정에 이미 방에 있던 사람을 시작 인원으로 더한다', () => {
      // given
      const events = RoomLogEvents.restore([
        entered('2026-12-02T23:00:00', 'p-1', 'room-a'),
        entered('2026-12-02T23:30:00', 'p-2', 'room-a'),
        entered('2026-12-03T01:00:00', 'p-3', 'room-a'),
      ]);

      // when
      const crowd = Crowd.of({ events, day });

      // then
      expect(crowd.peakConcurrent()).toBe(3);
    });

    it('서버가 다시 시작되면 동시 인원을 0으로 돌린다', () => {
      // given
      const events = RoomLogEvents.restore([
        entered('2026-12-02T23:00:00', 'p-1', 'room-a'),
        serverStarted('2026-12-02T23:50:00'),
        entered('2026-12-03T01:00:00', 'p-2', 'room-b'),
      ]);

      // when
      const crowd = Crowd.of({ events, day });

      // then
      expect(crowd.peakConcurrent()).toBe(1);
    });
  });

  describe('busiestHour', () => {
    it('방 생성이 같은 시간대가 여럿이면 이른 시간을 붐빈 시간으로 쓴다', () => {
      // given
      const events = RoomLogEvents.restore([
        created('2026-12-03T10:10:00', 'room-a'),
        created('2026-12-03T10:40:00', 'room-b'),
        created('2026-12-03T21:10:00', 'room-c'),
        created('2026-12-03T21:20:00', 'room-d'),
      ]);

      // when
      const crowd = Crowd.of({ events, day });

      // then
      expect(crowd.busiestHour()).toBe(10);
    });
  });
});
