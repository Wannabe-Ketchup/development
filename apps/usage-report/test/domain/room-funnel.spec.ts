import { describe, expect, it } from 'vitest';
import { RoomFunnel } from '../../src/domain/room-funnel';
import {
  breakFinished,
  created,
  focusStarted,
  funnelValues,
  restoredTimeline,
} from '../support/builders';

describe('RoomFunnel', () => {
  describe('of', () => {
    it('휴식 뒤 자동으로 시작된 회차는 타이머를 켠 것으로 세지 않는다', () => {
      // given
      const room = restoredTimeline([
        created('2026-12-03T10:00:00'),
        focusStarted('2026-12-03T10:30:00', 1500, {
          cycle: 2,
          byParticipant: false,
        }),
      ]);

      // when
      const funnel = RoomFunnel.of([room]);

      // then
      expect(funnel.timerStarted()).toBe(0);
    });

    it('같은 방에서 여러 번 완주해도 퍼널의 완주는 1개다', () => {
      // given
      const room = restoredTimeline([
        created('2026-12-03T10:00:00'),
        breakFinished('2026-12-03T11:00:00', 4),
        breakFinished('2026-12-03T12:00:00', 4),
      ]);

      // when
      const funnel = RoomFunnel.of([room]);

      // then
      expect(funnel.completed()).toBe(1);
    });

    it('두 번 이상 완주한 방만 횟수별로 많은 순서로 센다', () => {
      // given
      const twice = restoredTimeline([
        created('2026-12-03T10:00:00', 'room-a'),
        breakFinished('2026-12-03T11:00:00', 4, 'room-a'),
        breakFinished('2026-12-03T12:00:00', 4, 'room-a'),
      ]);
      const thrice = restoredTimeline([
        created('2026-12-03T10:00:00', 'room-b'),
        breakFinished('2026-12-03T11:00:00', 4, 'room-b'),
        breakFinished('2026-12-03T12:00:00', 4, 'room-b'),
        breakFinished('2026-12-03T13:00:00', 4, 'room-b'),
      ]);
      const once = restoredTimeline([
        created('2026-12-03T10:00:00', 'room-c'),
        breakFinished('2026-12-03T11:00:00', 4, 'room-c'),
      ]);

      // when
      const funnel = RoomFunnel.of([twice, once, thrice]);

      // then
      expect(funnel.completionDistribution()).toEqual([
        { times: 3, rooms: 1 },
        { times: 2, rooms: 1 },
      ]);
    });
  });

  describe('stepRate', () => {
    it('바로 위 단계가 0이면 비율이 없다', () => {
      // given
      const funnel = RoomFunnel.restore(
        funnelValues({ created: 3, entered: 0 }),
      );

      // when
      const rate = funnel.stepRate('timerStarted');

      // then
      expect(rate).toBeUndefined();
    });
  });
});
