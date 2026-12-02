import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { ChatMessage } from '@pomodoro/shared';
import { useHasNewMessageBelow } from './useHasNewMessageBelow';

const SELF_ID = 'participant-self';
const OTHER_ID = 'participant-other';

function createMessage(id: number, senderId: string): ChatMessage {
  return {
    id,
    senderId,
    nickname: '토마토',
    content: `메시지 ${id}`,
    sentAt: '2026-01-01T00:00:00.000Z',
  };
}

function renderNewMessageBelow(messages: ChatMessage[], isStuck: boolean) {
  return renderHook(
    (props: { messages: ChatMessage[]; isStuck: boolean }) =>
      useHasNewMessageBelow({ ...props, selfParticipantId: SELF_ID }),
    { initialProps: { messages, isStuck } },
  );
}

describe('useHasNewMessageBelow', () => {
  it('맨 아래를 보고 있으면 새 메시지가 와도 알리지 않는다', () => {
    // given
    const { result, rerender } = renderNewMessageBelow(
      [createMessage(1, OTHER_ID)],
      true,
    );

    // when
    rerender({
      messages: [createMessage(1, OTHER_ID), createMessage(2, OTHER_ID)],
      isStuck: true,
    });

    // then
    expect(result.current).toBe(false);
  });

  it('위로 올려 보고 있는 동안 다른 사람의 메시지가 오면 알린다', () => {
    // given
    const first = [createMessage(1, OTHER_ID)];
    const { result, rerender } = renderNewMessageBelow(first, true);
    rerender({ messages: first, isStuck: false });

    // when
    rerender({
      messages: [...first, createMessage(2, OTHER_ID)],
      isStuck: false,
    });

    // then
    expect(result.current).toBe(true);
  });

  it('위로 올리기만 하고 새 메시지가 없으면 알리지 않는다', () => {
    // given
    const messages = [createMessage(1, OTHER_ID)];
    const { result, rerender } = renderNewMessageBelow(messages, true);

    // when
    rerender({ messages, isStuck: false });

    // then
    expect(result.current).toBe(false);
  });

  it('위로 올려 보고 있어도 내 메시지는 새 메시지로 알리지 않는다', () => {
    // given
    const first = [createMessage(1, OTHER_ID)];
    const { result, rerender } = renderNewMessageBelow(first, false);

    // when
    rerender({
      messages: [...first, createMessage(2, SELF_ID)],
      isStuck: false,
    });

    // then
    expect(result.current).toBe(false);
  });

  it('맨 아래로 돌아오면 알림이 사라지고, 다시 올려도 이미 본 메시지는 알리지 않는다', () => {
    // given
    const first = [createMessage(1, OTHER_ID)];
    const withNew = [...first, createMessage(2, OTHER_ID)];
    const { result, rerender } = renderNewMessageBelow(first, false);
    rerender({ messages: withNew, isStuck: false });

    // when
    rerender({ messages: withNew, isStuck: true });

    // then
    expect(result.current).toBe(false);
    rerender({ messages: withNew, isStuck: false });
    expect(result.current).toBe(false);
  });
});
