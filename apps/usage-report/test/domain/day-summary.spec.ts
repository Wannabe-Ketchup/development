import { describe, expect, it } from 'vitest';
import { DaySummary } from '../../src/domain/day-summary';
import { KstDay } from '../../src/domain/kst-day';
import { RoomLogEvents } from '../../src/domain/room-log-events';
import { breakFinished, created, DEFAULTS, entered } from '../support/builders';

describe('DaySummary', () => {
  describe('of', () => {
    it('지난주 그날은 다음 날 9시 이후의 완주를 세지 않는다', () => {
      // given
      const day = KstDay.of('2026-12-03');
      const events = RoomLogEvents.restore([
        created('2026-12-03T20:00:00'),
        entered('2026-12-03T20:00:00', 'p-1'),
        breakFinished('2026-12-04T09:30:00', 4),
      ]);

      // when
      const summary = DaySummary.of({
        events,
        day,
        asOf: day.morningAfter(),
        defaults: DEFAULTS,
      });

      // then
      expect(summary.funnel().completed()).toBe(0);
    });
  });
});
