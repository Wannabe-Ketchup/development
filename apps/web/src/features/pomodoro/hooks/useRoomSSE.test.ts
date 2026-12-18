import { describe, it, expect, vi, type Mock } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  BREAK_DURATION_SECONDS,
  CYCLE_COUNT,
  FOCUS_DURATION_SECONDS,
  ROOM_MODE,
  type ChatMessage,
  type Room,
  type SseEventPayload,
} from '@pomodoro/shared';
import { createRoomSseConnection, type SseCallbacks } from '@/api/sse';
import { useRoomSSE } from './useRoomSSE';

vi.mock('@/api/sse');

const mockCreateRoomSseConnection = createRoomSseConnection as unknown as Mock;

describe('useRoomSSE', () => {
  it.each([
    { type: 'room_state', isReset: false },
    { type: 'pomodoro_reset', isReset: true },
  ] as const)(
    '$type 이벤트를 받으면 방 상태와 함께 리셋 여부 $isReset을 넘긴다',
    ({ type, isReset }) => {
      // given
      const room: Room = {
        roomId: 'room-1',
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: {
          status: 'IDLE',
          focusTimeSec: FOCUS_DURATION_SECONDS,
          breakTimeSec: BREAK_DURATION_SECONDS,
          totalCycle: CYCLE_COUNT,
          timerStartedAt: null,
          remainingTimeSec: FOCUS_DURATION_SECONDS,
        },
        participants: [],
      };
      let callbacks: SseCallbacks | undefined;
      mockCreateRoomSseConnection.mockImplementation(
        (_roomId: string, given: SseCallbacks) => {
          callbacks = given;
          return { close: vi.fn() };
        },
      );
      const onRoomState = vi.fn();
      renderHook(() =>
        useRoomSSE('room-1', true, 0, onRoomState, vi.fn(), vi.fn()),
      );

      // when
      callbacks?.onMessage({ type, data: room });

      // then
      expect(onRoomState).toHaveBeenCalledWith(room, {
        isReset,
        isSnapshot: true,
      });
    },
  );

  const message: ChatMessage = {
    id: 1,
    senderId: 'participant-1',
    nickname: '토마토',
    content: '다들 화이팅',
    sentAt: '2026-01-01T00:00:00.000Z',
  };

  const chatEvents: {
    event: SseEventPayload;
    messageCalls: ChatMessage[][];
    historyCalls: ChatMessage[][][];
  }[] = [
    {
      event: { type: 'chat_message', data: message },
      messageCalls: [[message]],
      historyCalls: [],
    },
    {
      event: { type: 'chat_history', data: { messages: [message] } },
      messageCalls: [],
      historyCalls: [[[message]]],
    },
  ];

  it.each(chatEvents)(
    '$event.type 이벤트를 받으면 방 상태는 그대로 두고 맞는 콜백만 부른다',
    ({ event, messageCalls, historyCalls }) => {
      // given
      let callbacks: SseCallbacks | undefined;
      mockCreateRoomSseConnection.mockImplementation(
        (_roomId: string, given: SseCallbacks) => {
          callbacks = given;
          return { close: vi.fn() };
        },
      );
      const onRoomState = vi.fn();
      const onChatMessage = vi.fn();
      const onChatHistory = vi.fn();
      renderHook(() =>
        useRoomSSE(
          'room-1',
          true,
          0,
          onRoomState,
          onChatMessage,
          onChatHistory,
        ),
      );

      // when
      callbacks?.onMessage(event);

      // then
      expect(onChatMessage.mock.calls).toEqual(messageCalls);
      expect(onChatHistory.mock.calls).toEqual(historyCalls);
      expect(onRoomState).not.toHaveBeenCalled();
    },
  );

  it('reconnectKey가 바뀌면 이전 연결을 닫고 새로 연결한다', () => {
    // given
    const close = vi.fn();
    const [onRoomState, onChatMessage, onChatHistory] = [
      vi.fn(),
      vi.fn(),
      vi.fn(),
    ];
    mockCreateRoomSseConnection.mockReset();
    mockCreateRoomSseConnection.mockReturnValue({ close });
    const { rerender } = renderHook(
      ({ reconnectKey }) =>
        useRoomSSE(
          'room-1',
          true,
          reconnectKey,
          onRoomState,
          onChatMessage,
          onChatHistory,
        ),
      { initialProps: { reconnectKey: 0 } },
    );

    // when
    rerender({ reconnectKey: 1 });

    // then
    expect(close).toHaveBeenCalledTimes(1);
    expect(mockCreateRoomSseConnection).toHaveBeenCalledTimes(2);
  });

  it('연결이 열린 뒤 처음 받은 방 상태에만 isSnapshot을 true로 넘기고, 다시 열리면 다시 true로 넘긴다', () => {
    // given
    const room = { roomId: 'room-1', participants: [] } as unknown as Room;
    const callbacksList: SseCallbacks[] = [];
    mockCreateRoomSseConnection.mockReset();
    mockCreateRoomSseConnection.mockImplementation(
      (_roomId: string, given: SseCallbacks) => {
        callbacksList.push(given);
        return { close: vi.fn() };
      },
    );
    const onRoomState = vi.fn();
    const { rerender } = renderHook(
      ({ reconnectKey }) =>
        useRoomSSE('room-1', true, reconnectKey, onRoomState, vi.fn(), vi.fn()),
      { initialProps: { reconnectKey: 0 } },
    );

    // when
    callbacksList[0].onOpen?.();
    callbacksList[0].onMessage({ type: 'room_state', data: room });
    callbacksList[0].onMessage({ type: 'room_state', data: room });
    callbacksList[0].onMessage({ type: 'pomodoro_reset', data: room });
    // 같은 연결이 끊겼다가 브라우저가 다시 열어도 onOpen을 다시 거친다
    callbacksList[0].onOpen?.();
    callbacksList[0].onMessage({ type: 'room_state', data: room });
    rerender({ reconnectKey: 1 });
    callbacksList[1].onOpen?.();
    callbacksList[1].onMessage({ type: 'room_state', data: room });

    // then
    expect(
      onRoomState.mock.calls.map(([, change]) => change.isSnapshot),
    ).toEqual([true, false, false, true, true]);
  });
});
