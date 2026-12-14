import { describe, expect, it } from 'vitest';
import { LogLine } from '../../src/domain/log-line';
import { RoomLogEvents } from '../../src/domain/room-log-events';
import { kst } from '../support/builders';

describe('RoomLogEvents', () => {
  describe('from', () => {
    it('같은 초의 생성과 입장은 생성을 먼저 본다', () => {
      // given
      const at = kst('2026-12-03T10:00:00');
      const lines = [
        LogLine.of({
          at,
          order: 1n,
          message:
            '방에 입장했습니다. roomId=room-1, participantId=p-1, participantCount=1',
        }),
        LogLine.of({
          at,
          order: 2n,
          message: '방을 만들었습니다. roomId=room-1',
        }),
      ];

      // when
      const events = RoomLogEvents.from(lines);

      // then
      expect(
        events
          .byRoom()
          .get('room-1')
          ?.map((event) => event.kind),
      ).toEqual(['room_created', 'room_entered']);
    });

    it('같은 시각의 같은 줄은 한 번만 센다', () => {
      // given
      const at = kst('2026-12-03T10:00:00');
      const line = LogLine.of({
        at,
        order: 5n,
        message: '방을 만들었습니다. roomId=room-1',
      });

      // when
      const events = RoomLogEvents.from([line, line]);

      // then
      expect(events.all()).toHaveLength(1);
    });
  });
});
