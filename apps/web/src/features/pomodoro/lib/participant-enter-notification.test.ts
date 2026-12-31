import { describe, it, expect } from 'vitest';
import type { Participant } from '@pomodoro/shared';
import { buildParticipantEnterNotification } from './participant-enter-notification';

const ROOM_ID = 'room-1';

const participant = (id: string, nickname: string): Participant => ({
  id,
  nickname,
  statusMessage: '',
  completedCycles: 0,
  wearable: null,
});

describe('buildParticipantEnterNotification', () => {
  it('한 명이 들어오면 그 사람의 닉네임으로 알린다', () => {
    // given
    const entered = [participant('a', '멋진토마토')] as const;

    // when
    const { title } = buildParticipantEnterNotification(ROOM_ID, entered);

    // then
    expect(title).toBe('멋진토마토님이 들어왔어요');
  });

  it('여러 명이 한 번에 들어오면 첫 사람의 닉네임과 나머지 인원으로 알린다', () => {
    // given
    const entered = [
      participant('a', '멋진토마토'),
      participant('b', '느긋한토마토'),
      participant('c', '배고픈토마토'),
    ] as const;

    // when
    const { title } = buildParticipantEnterNotification(ROOM_ID, entered);

    // then
    expect(title).toBe('멋진토마토님 외 2명이 들어왔어요');
  });

  it('알림은 소리 없이 띄우고, 방과 들어온 참여자로 tag를 정해 여러 탭의 같은 입장을 하나로 합친다', () => {
    // given
    const entered = [
      participant('a', '멋진토마토'),
      participant('b', '느긋한토마토'),
    ] as const;

    // when
    const { options } = buildParticipantEnterNotification(ROOM_ID, entered);

    // then
    expect(options).toEqual({ tag: 'pomodoro:room-1:enter:a,b', silent: true });
  });
});
