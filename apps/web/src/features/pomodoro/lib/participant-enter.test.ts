import { describe, it, expect } from 'vitest';
import type { Participant } from '@pomodoro/shared';
import { findNewOtherParticipants } from './participant-enter';

const SELF_ID = 'self';

const participant = (id: string, nickname = id): Participant => ({
  id,
  nickname,
  statusMessage: '',
  completedCycles: 0,
  wearable: null,
});

describe('findNewOtherParticipants', () => {
  it('직전 목록에 없던 다른 참여자를 목록 순서대로 돌려준다', () => {
    // given
    const prevIds = new Set([SELF_ID, 'a']);
    const next = [
      participant(SELF_ID),
      participant('a'),
      participant('b'),
      participant('c'),
    ];

    // when
    const result = findNewOtherParticipants(prevIds, next, SELF_ID);

    // then
    expect(result.map(({ id }) => id)).toEqual(['b', 'c']);
  });

  it('새로 생긴 참여자가 나뿐이면 빈 목록을 돌려준다', () => {
    // given
    const prevIds = new Set(['other']);
    const next = [participant('other'), participant(SELF_ID)];

    // when
    const result = findNewOtherParticipants(prevIds, next, SELF_ID);

    // then
    expect(result).toEqual([]);
  });

  it.each([
    {
      name: '퇴장',
      next: [participant(SELF_ID)],
    },
    {
      name: '같은 목록',
      next: [participant(SELF_ID), participant('other')],
    },
    {
      name: '닉네임만 바뀜',
      next: [participant(SELF_ID), participant('other', '바뀐 이름')],
    },
  ])(
    '참여자가 나가기만 했거나 그대로면 빈 목록을 돌려준다 ($name)',
    ({ next }) => {
      // given
      const prevIds = new Set([SELF_ID, 'other']);

      // when
      const result = findNewOtherParticipants(prevIds, next, SELF_ID);

      // then
      expect(result).toEqual([]);
    },
  );
});
