import { describe, expect, it } from 'vitest';
import { KstDay } from '../../src/domain/kst-day';
import { RoomLogEvents } from '../../src/domain/room-log-events';
import { RoomTimelines } from '../../src/domain/room-timelines';
import { created, deleted, entered, kst, left } from '../support/builders';

describe('RoomTimelines', () => {
  describe('createdOn', () => {
    it('자정을 넘겨 이어진 방은 만든 날에만 한 번 센다', () => {
      // given
      const events = RoomLogEvents.restore([
        created('2026-12-03T23:30:00'),
        entered('2026-12-03T23:30:00', 'p-1'),
        left('2026-12-04T00:20:00', 'p-1'),
        deleted('2026-12-04T00:50:00'),
      ]);
      const timelines = RoomTimelines.from(events, kst('2026-12-04T09:00:00'));

      // when
      const onCreatedDay = timelines.createdOn(KstDay.of('2026-12-03'));
      const onNextDay = timelines.createdOn(KstDay.of('2026-12-04'));

      // then
      expect([onCreatedDay.length, onNextDay.length]).toEqual([1, 0]);
    });
  });
});
