import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { alarmPlayer } from '../lib/alarm-player';
import { writeAlarmSettings } from '../lib/alarm-settings';
import { useParticipantEnterAlarm } from './useParticipantEnterAlarm';

vi.mock('../lib/alarm-player', () => ({
  alarmPlayer: {
    preload: vi.fn(),
    play: vi.fn(() => Promise.resolve()),
    preloadParticipantEnter: vi.fn(),
    playParticipantEnter: vi.fn(() => Promise.resolve()),
    stopPreview: vi.fn(),
    unlock: vi.fn(),
  },
}));

describe('useParticipantEnterAlarm', () => {
  afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('부르면 알림음 설정의 음량으로 입장 알림음을 한 번 울린다', () => {
    // given
    writeAlarmSettings({ alarmId: 'alarm-4', volumePercent: 80 });
    const { result } = renderHook(() => useParticipantEnterAlarm());

    // when
    result.current();

    // then
    expect(alarmPlayer.playParticipantEnter).toHaveBeenCalledTimes(1);
    expect(alarmPlayer.playParticipantEnter).toHaveBeenCalledWith(80);
  });

  it('음량을 바꿔도 돌려주는 함수는 그대로이고 바뀐 음량으로 울린다', () => {
    // given
    writeAlarmSettings({ alarmId: 'alarm-1', volumePercent: 50 });
    const { result } = renderHook(() => useParticipantEnterAlarm());
    const playBefore = result.current;

    // when
    act(() => writeAlarmSettings({ alarmId: 'alarm-1', volumePercent: 30 }));
    result.current();

    // then
    expect(result.current).toBe(playBefore);
    expect(alarmPlayer.playParticipantEnter).toHaveBeenCalledWith(30);
  });
});
