import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readLastEnteredRoomId,
  saveLastEnteredRoomId,
} from './last-entered-room';

describe('last-entered-room', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('저장한 방 ID를 읽는다', () => {
    // given
    saveLastEnteredRoomId('room-1');

    // when
    const result = readLastEnteredRoomId();

    // then
    expect(result).toBe('room-1');
  });

  it('저장소를 쓸 수 없으면 null을 돌려준다', () => {
    // given
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('차단됨');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('차단됨');
    });

    // when
    saveLastEnteredRoomId('room-1');
    const result = readLastEnteredRoomId();

    // then
    expect(result).toBeNull();
  });
});
