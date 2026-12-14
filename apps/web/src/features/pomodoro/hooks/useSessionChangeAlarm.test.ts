import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { ROOM_MODE, type RoomMode } from '@pomodoro/shared';
import { alarmPlayer } from '../lib/alarm-player';
import { writeAlarmSettings } from '../lib/alarm-settings';
import { useSessionChangeAlarm } from './useSessionChangeAlarm';

vi.mock('../lib/alarm-player', () => ({
  alarmPlayer: {
    preload: vi.fn(),
    play: vi.fn(() => Promise.resolve()),
    stopPreview: vi.fn(),
    unlock: vi.fn(),
  },
}));

interface SessionProps {
  mode: RoomMode | undefined;
  currentCycle: number | undefined;
  isReset?: boolean;
}

const renderAlarm = (initialProps: SessionProps) =>
  renderHook(
    ({ mode, currentCycle, isReset = false }: SessionProps) =>
      useSessionChangeAlarm(mode, currentCycle, isReset),
    { initialProps },
  );

describe('useSessionChangeAlarm', () => {
  afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('세션이 바뀌면 고른 알림음을 고른 음량으로 재생한다', () => {
    // given
    writeAlarmSettings({ alarmId: 'alarm-4', volumePercent: 80 });
    const { rerender } = renderAlarm({
      mode: ROOM_MODE.FOCUS,
      currentCycle: 1,
    });

    // when
    rerender({ mode: ROOM_MODE.BREAK, currentCycle: 1 });

    // then
    expect(alarmPlayer.play).toHaveBeenCalledTimes(1);
    expect(alarmPlayer.play).toHaveBeenCalledWith('alarm-4', 80, 'session');
  });

  it('설정을 바꾸면 새로고침 없이 바뀐 소리로 재생한다', () => {
    // given
    const { rerender } = renderAlarm({
      mode: ROOM_MODE.FOCUS,
      currentCycle: 1,
    });

    // when
    act(() => writeAlarmSettings({ alarmId: 'alarm-3', volumePercent: 30 }));
    rerender({ mode: ROOM_MODE.BREAK, currentCycle: 1 });

    // then
    expect(alarmPlayer.play).toHaveBeenCalledWith('alarm-3', 30, 'session');
  });

  it('리셋으로 바뀐 세션과 처음 받은 세션에는 울리지 않는다', () => {
    // given: 처음 받은 세션
    const { rerender } = renderAlarm({
      mode: ROOM_MODE.FOCUS,
      currentCycle: 1,
    });
    expect(alarmPlayer.play).not.toHaveBeenCalled();

    // when: 리셋으로 바뀐 세션
    rerender({ mode: ROOM_MODE.IDLE, currentCycle: 1, isReset: true });

    // then
    expect(alarmPlayer.play).not.toHaveBeenCalled();
  });

  it('고른 알림음을 미리 받아 두고 사용자 입력이 있을 때마다 잠금을 푼다', () => {
    // given
    writeAlarmSettings({ alarmId: 'alarm-2', volumePercent: 50 });
    renderAlarm({ mode: ROOM_MODE.FOCUS, currentCycle: 1 });

    // when
    window.dispatchEvent(new Event('pointerdown'));
    window.dispatchEvent(new Event('pointerdown'));

    // then
    expect(alarmPlayer.preload).toHaveBeenCalledWith('alarm-2');
    const expectedUnlockCount = 2;
    expect(alarmPlayer.unlock).toHaveBeenCalledTimes(expectedUnlockCount);
  });
});
