import { describe, expect, it } from 'vitest';
import { KstDay } from '../../src/domain/kst-day';

describe('KstDay', () => {
  describe('yesterdayOf', () => {
    it.each([
      {
        utc: '2026-12-03T14:59:00Z',
        kstDate: '12/3 23:59',
        yesterday: '2026-12-02',
      },
      {
        utc: '2026-12-03T15:00:00Z',
        kstDate: '12/4 00:00',
        yesterday: '2026-12-03',
      },
    ])(
      '$utc는 KST로 $kstDate이라 어제는 $yesterday다',
      ({ utc, yesterday }) => {
        // given
        const now = new Date(utc);

        // when
        const day = KstDay.yesterdayOf(now);

        // then
        expect(day.toString()).toBe(yesterday);
      },
    );
  });

  describe('label', () => {
    it("날짜 라벨은 요일을 날짜로 계산해 '12/3(목)'처럼 쓴다", () => {
      // given
      const day = KstDay.of('2026-12-03');

      // when
      const label = day.label();

      // then
      expect(label).toBe('12/3(목)');
    });
  });
});
