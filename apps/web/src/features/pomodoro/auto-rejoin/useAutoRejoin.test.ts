import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest';
import { useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import type { JoinRoomResponse } from '@pomodoro/shared';
import { EnterRoomError, enterRoom } from '@/api/room';
import type { SSEStatus } from '../hooks/useRoomSSE';
import { saveLastEnteredRoomId } from './last-entered-room';
import {
  MAX_REJOIN_ATTEMPTS,
  REJOIN_RETRY_DELAY_MS,
  useAutoRejoin,
} from './useAutoRejoin';

vi.mock('@/api/room', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/room')>()),
  enterRoom: vi.fn(),
}));

const mockEnterRoom = enterRoom as unknown as Mock;

const joinResponse = {
  participant: { id: 'p-1', nickname: '토마토' },
  isRestored: true,
  isNicknameChanged: false,
} as JoinRoomResponse;

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

// 실제 세션처럼 거절·다른 방 이동이면 isEnabled가 false가 된다
function renderAutoRejoin(initialStatus: SSEStatus) {
  const callbacks = {
    onRejoined: vi.fn(),
    onMovedAway: vi.fn(),
    onRejected: vi.fn(),
  };
  const view = renderHook(
    ({ sseStatus }) => {
      const [isEnabled, setIsEnabled] = useState(true);
      return useAutoRejoin({
        roomId: 'room-1',
        sseStatus,
        isEnabled,
        onRejoined: callbacks.onRejoined,
        onMovedAway: () => {
          callbacks.onMovedAway();
          setIsEnabled(false);
        },
        onRejected: () => {
          callbacks.onRejected();
          setIsEnabled(false);
        },
      });
    },
    { initialProps: { sseStatus: initialStatus } },
  );
  return { ...view, callbacks };
}

describe('useAutoRejoin', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockEnterRoom.mockReset();
    localStorage.clear();
    setVisibility('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('화면이 보이는 중 SSE가 error가 되면 방 참여 API를 다시 부르고 응답을 onRejoined로 넘긴다', async () => {
    // given
    mockEnterRoom.mockResolvedValue(joinResponse);
    const { rerender, callbacks } = renderAutoRejoin('connected');

    // when
    rerender({ sseStatus: 'error' });
    await act(async () => {});

    // then
    expect(mockEnterRoom).toHaveBeenCalledWith('room-1');
    expect(callbacks.onRejoined).toHaveBeenCalledWith(joinResponse);
  });

  it('화면이 숨은 동안에는 부르지 않고 화면이 보이면 부른다', async () => {
    // given
    mockEnterRoom.mockResolvedValue(joinResponse);
    setVisibility('hidden');
    const { rerender } = renderAutoRejoin('connected');

    // when
    rerender({ sseStatus: 'error' });
    await act(async () => {});
    const callsWhileHidden = mockEnterRoom.mock.calls.length;
    setVisibility('visible');
    await act(async () => {});

    // then
    expect(callsWhileHidden).toBe(0);
    expect(mockEnterRoom).toHaveBeenCalledTimes(1);
  });

  it('마지막으로 들어간 방이 다른 방이면 부르지 않고 onMovedAway를 부른다', async () => {
    // given
    saveLastEnteredRoomId('room-2');
    const { rerender, callbacks } = renderAutoRejoin('connected');

    // when
    rerender({ sseStatus: 'error' });
    await act(async () => {});

    // then
    expect(mockEnterRoom).not.toHaveBeenCalled();
    expect(callbacks.onMovedAway).toHaveBeenCalledTimes(1);
  });

  it.each(['rejected', 'not-found'] as const)(
    '방 입장이 %s로 실패하면 onRejected를 부르고 다시 시도하지 않는다',
    async (reason) => {
      // given
      mockEnterRoom.mockRejectedValue(new EnterRoomError(reason, '실패'));
      const { rerender, callbacks } = renderAutoRejoin('connected');

      // when
      rerender({ sseStatus: 'error' });
      await act(async () => {});
      await act(async () => {
        vi.advanceTimersByTime(REJOIN_RETRY_DELAY_MS * 2);
      });

      // then
      expect(callbacks.onRejected).toHaveBeenCalledTimes(1);
      expect(mockEnterRoom).toHaveBeenCalledTimes(1);
    },
  );

  async function failUntilGiveUp() {
    mockEnterRoom.mockRejectedValue(new EnterRoomError('unknown', '실패'));
    const view = renderAutoRejoin('connected');
    view.rerender({ sseStatus: 'error' });
    await act(async () => {});
    for (let attempt = 1; attempt < MAX_REJOIN_ATTEMPTS + 1; attempt += 1) {
      await act(async () => {
        vi.advanceTimersByTime(REJOIN_RETRY_DELAY_MS);
      });
    }
    return view;
  }

  it('실패가 이어지면 3번까지만 부르고 멈춘다', async () => {
    // given
    await failUntilGiveUp();

    // when
    await act(async () => {
      vi.advanceTimersByTime(REJOIN_RETRY_DELAY_MS * 5);
    });

    // then
    expect(mockEnterRoom).toHaveBeenCalledTimes(MAX_REJOIN_ATTEMPTS);
  });

  it('멈춘 뒤 화면이 숨었다가 다시 보이면 한 번 더 부른다', async () => {
    // given
    await failUntilGiveUp();

    // when
    setVisibility('hidden');
    setVisibility('visible');
    await act(async () => {});

    // then
    expect(mockEnterRoom).toHaveBeenCalledTimes(MAX_REJOIN_ATTEMPTS + 1);
  });

  it('다시 들어간 직후 남아 있는 error로는 또 부르지 않는다', async () => {
    // given
    mockEnterRoom.mockResolvedValue(joinResponse);
    const { rerender } = renderAutoRejoin('connected');
    rerender({ sseStatus: 'error' });
    await act(async () => {});

    // when
    rerender({ sseStatus: 'error' });
    await act(async () => {
      vi.advanceTimersByTime(REJOIN_RETRY_DELAY_MS * 2);
    });

    // then
    expect(mockEnterRoom).toHaveBeenCalledTimes(1);
  });

  it('부르는 동안과 다음 시도를 기다리는 동안 isRejoining이 true다', async () => {
    // given
    let rejectEnter: (error: Error) => void = () => {};
    mockEnterRoom.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectEnter = reject;
      }),
    );
    const { rerender, result } = renderAutoRejoin('connected');

    // when
    rerender({ sseStatus: 'error' });
    const isRejoiningWhileCalling = result.current.isRejoining;
    await act(async () => rejectEnter(new EnterRoomError('unknown', '실패')));

    // then
    expect(isRejoiningWhileCalling).toBe(true);
    expect(result.current.isRejoining).toBe(true);
  });

  it('SSE가 error가 된 렌더에서 바로 isRejoining이 true다', () => {
    // given
    mockEnterRoom.mockReturnValue(new Promise(() => {}));
    const { result } = renderAutoRejoin('error');

    // when
    const isRejoiningOnFirstRender = result.current.isRejoining;

    // then
    expect(isRejoiningOnFirstRender).toBe(true);
  });
});
