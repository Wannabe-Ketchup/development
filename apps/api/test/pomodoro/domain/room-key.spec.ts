import { RoomKey } from '../../../src/pomodoro/domain/room-key';

describe('RoomKey', () => {
  describe('of', () => {
    it('같은 방은 같은 방 키를 받고 방 키에는 방 ID 원문이 없다', () => {
      // given
      const roomId = '8f14e45f-ceea-467f-a9d0-3b5f6c1d2e4a';

      // when
      const first = RoomKey.of(roomId);
      const second = RoomKey.of(roomId);

      // then
      expect(first).toBe(second);
      expect(first).not.toContain(roomId);
    });
  });
});
