import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { Participant } from '@pomodoro/shared';
import {
  isUserAwayFromPage,
  showNotificationIfPermitted,
} from '../lib/browser-notification';
import { useParticipantEnterNotification } from './useParticipantEnterNotification';

vi.mock('../lib/browser-notification');

const ROOM_ID = 'room-1';

const participant = (id: string, nickname: string): Participant => ({
  id,
  nickname,
  statusMessage: '',
  completedCycles: 0,
  wearable: null,
});

const createShownNotification = () =>
  ({ close: vi.fn() }) as unknown as Notification;

describe('useParticipantEnterNotification', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('화면을 보고 있지 않을 때 참여자가 들어오면 닉네임으로 알림을 띄운다', () => {
    // given
    vi.mocked(isUserAwayFromPage).mockReturnValue(true);
    const { result } = renderHook(() => useParticipantEnterNotification());

    // when
    result.current(ROOM_ID, [participant('a', '멋진토마토')]);

    // then
    expect(showNotificationIfPermitted).toHaveBeenCalledWith(
      '멋진토마토님이 들어왔어요',
      expect.objectContaining({ tag: 'pomodoro:room-1:enter:a' }),
    );
  });

  it('화면을 보고 있을 때 참여자가 들어오면 알림을 띄우지 않는다', () => {
    // given
    vi.mocked(isUserAwayFromPage).mockReturnValue(false);
    const { result } = renderHook(() => useParticipantEnterNotification());

    // when
    result.current(ROOM_ID, [participant('a', '멋진토마토')]);

    // then
    expect(showNotificationIfPermitted).not.toHaveBeenCalled();
  });

  it('새 입장 알림을 띄우면 직전에 띄운 입장 알림을 닫는다', () => {
    // given
    vi.mocked(isUserAwayFromPage).mockReturnValue(true);
    const previous = createShownNotification();
    vi.mocked(showNotificationIfPermitted).mockReturnValueOnce(previous);
    const { result } = renderHook(() => useParticipantEnterNotification());
    result.current(ROOM_ID, [participant('a', '멋진토마토')]);

    // when
    result.current(ROOM_ID, [participant('b', '느긋한토마토')]);

    // then
    expect(previous.close).toHaveBeenCalledTimes(1);
  });

  it('방 화면으로 돌아오면 띄운 입장 알림을 닫는다', () => {
    // given
    vi.mocked(isUserAwayFromPage).mockReturnValue(true);
    const shown = createShownNotification();
    vi.mocked(showNotificationIfPermitted).mockReturnValueOnce(shown);
    const { result } = renderHook(() => useParticipantEnterNotification());
    result.current(ROOM_ID, [participant('a', '멋진토마토')]);

    // when
    vi.mocked(isUserAwayFromPage).mockReturnValue(false);
    window.dispatchEvent(new Event('focus'));

    // then
    expect(shown.close).toHaveBeenCalledTimes(1);
  });
});
