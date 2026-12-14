import { describe, expect, it } from 'vitest';
import { WeekComparison } from '../../src/domain/week-comparison';
import { summaryWithFunnel } from '../support/builders';

describe('WeekComparison', () => {
  describe('of', () => {
    it('지난주 그날이 방 로그 시작 전이면 비교하지 않는다', () => {
      // given
      const thisWeek = summaryWithFunnel('2026-12-08', { created: 10 });
      const lastWeek = summaryWithFunnel('2026-12-01', { created: 10 });

      // when
      const comparison = WeekComparison.of({
        thisWeek,
        lastWeek,
        lastWeekHasLogs: true,
      });

      // then
      expect(comparison).toBeUndefined();
    });

    it('지난주 그날 방 로그가 없으면 비교하지 않는다', () => {
      // given
      const thisWeek = summaryWithFunnel('2026-12-10', { created: 10 });
      const lastWeek = summaryWithFunnel('2026-12-03', { created: 0 });

      // when
      const comparison = WeekComparison.of({
        thisWeek,
        lastWeek,
        lastWeekHasLogs: false,
      });

      // then
      expect(comparison).toBeUndefined();
    });
  });

  describe('highlight', () => {
    // 완주 단계의 바로 위 단계(집중 끝냄)와 완주 개수만 바꿔 본다. 앞 단계 비율은 두 주가 같다
    it.each([
      {
        경우: '정확히 10%p 다르면',
        now: [10, 5],
        before: [10, 4],
        expected: 'completed',
      },
      {
        경우: '9%p 다르면',
        now: [100, 59],
        before: [100, 50],
        expected: undefined,
      },
      {
        경우: '바로 위 단계가 한 주라도 10개 미만이면',
        now: [9, 9],
        before: [10, 1],
        expected: undefined,
      },
    ])(
      '바로 위 단계가 두 주 모두 10개 이상이고 10%p 이상 다르면 한 줄을 붙인다: $경우',
      ({ now, before, expected }) => {
        // given
        const base = { created: 100, entered: 100, timerStarted: 100 };
        const thisWeek = summaryWithFunnel('2026-12-10', {
          ...base,
          focusFinished: now[0],
          completed: now[1],
        });
        const lastWeek = summaryWithFunnel('2026-12-03', {
          ...base,
          focusFinished: before[0],
          completed: before[1],
        });
        const comparison = WeekComparison.restore({ thisWeek, lastWeek });

        // when
        const highlight = comparison.highlight();

        // then
        expect(highlight?.step).toBe(expected);
      },
    );
  });
});
