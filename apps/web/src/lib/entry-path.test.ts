import { markCreatedRoom, takeEntryPath } from './entry-path';

describe('takeEntryPath', () => {
  afterEach(() => {
    sessionStorage.clear();
  });

  it('방 만들기 표시는 그 방의 첫 입장에서 한 번만 꺼내고 이후는 방 링크로 본다', () => {
    // given
    markCreatedRoom('room-1');

    // when
    const first = takeEntryPath('room-1');
    const second = takeEntryPath('room-1');

    // then
    expect(first).toBe('create');
    expect(second).toBe('link');
  });

  it('다른 방의 입장에는 방 만들기 표시를 쓰지 않는다', () => {
    // given
    markCreatedRoom('room-1');

    // when
    const result = takeEntryPath('room-2');

    // then
    expect(result).toBe('link');
  });
});
