import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { Participant } from '@pomodoro/shared';
import { useNewParticipantTracker } from './useNewParticipantTracker';

const SELF_ID = 'self';

const participant = (id: string): Participant => ({
  id,
  nickname: id,
  statusMessage: '',
  completedCycles: 0,
  wearable: null,
});

const ids = (participants: readonly Participant[]) =>
  participants.map(({ id }) => id);

describe('useNewParticipantTracker', () => {
  it('연결 뒤 처음 받은 목록에서는 새 참여자로 보지 않고, 그 뒤 다른 참여자가 새로 생기면 돌려준다', () => {
    // given
    const { result } = renderHook(() => useNewParticipantTracker());

    // when: 내가 들어가 처음 받은 목록
    const first = result.current(
      [participant(SELF_ID), participant('a')],
      SELF_ID,
      true,
    );

    // then
    expect(first).toEqual([]);

    // when: 두 명이 한 번에 새로 생김
    const next = result.current(
      [
        participant(SELF_ID),
        participant('a'),
        participant('b'),
        participant('c'),
      ],
      SELF_ID,
      false,
    );

    // then
    expect(ids(next)).toEqual(['b', 'c']);
  });

  it('다시 연결해 처음 받은 목록에서는 끊긴 사이 들어온 참여자도 새 참여자로 보지 않는다', () => {
    // given
    const { result } = renderHook(() => useNewParticipantTracker());
    result.current([participant(SELF_ID)], SELF_ID, true);

    // when: 끊겼다가 다시 연결되어 처음 받은 목록에 새 참여자가 있다
    const reconnected = result.current(
      [participant(SELF_ID), participant('a')],
      SELF_ID,
      true,
    );

    // then
    expect(reconnected).toEqual([]);

    // when: 그 목록이 기준이 되어, 이미 있던 참여자는 다시 새 참여자가 아니다
    const next = result.current(
      [participant(SELF_ID), participant('a')],
      SELF_ID,
      false,
    );

    // then
    expect(next).toEqual([]);
  });

  it('다시 렌더링해도 돌려주는 함수는 그대로다', () => {
    // given
    const { result, rerender } = renderHook(() => useNewParticipantTracker());
    const trackBefore = result.current;

    // when
    rerender();

    // then
    expect(result.current).toBe(trackBefore);
  });
});
