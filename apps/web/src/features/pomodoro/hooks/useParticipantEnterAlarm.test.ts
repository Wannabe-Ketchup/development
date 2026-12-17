import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { Participant } from '@pomodoro/shared';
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

const SELF_ID = 'self';

const participant = (id: string): Participant => ({
  id,
  nickname: id,
  statusMessage: '',
  completedCycles: 0,
  wearable: null,
});

describe('useParticipantEnterAlarm', () => {
  afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('연결 뒤 처음 받은 목록에는 울리지 않고, 그 뒤 다른 참여자가 새로 생기면 알림음 설정의 음량으로 한 번 울린다(여러 명이어도 한 번)', () => {
    // given
    writeAlarmSettings({ alarmId: 'alarm-4', volumePercent: 80 });
    const { result } = renderHook(() => useParticipantEnterAlarm());

    // when: 내가 들어가 처음 받은 목록
    result.current([participant(SELF_ID), participant('a')], SELF_ID, true);

    // then
    expect(alarmPlayer.playParticipantEnter).not.toHaveBeenCalled();

    // when: 두 명이 한 번에 새로 생김
    result.current(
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
    expect(alarmPlayer.playParticipantEnter).toHaveBeenCalledTimes(1);
    expect(alarmPlayer.playParticipantEnter).toHaveBeenCalledWith(80);
  });

  it('다시 연결해 처음 받은 목록에는 끊긴 사이 들어온 참여자가 있어도 울리지 않는다', () => {
    // given
    const { result } = renderHook(() => useParticipantEnterAlarm());
    result.current([participant(SELF_ID)], SELF_ID, true);

    // when: 끊겼다가 다시 연결되어 처음 받은 목록에 새 참여자가 있다
    result.current([participant(SELF_ID), participant('a')], SELF_ID, true);

    // then
    expect(alarmPlayer.playParticipantEnter).not.toHaveBeenCalled();

    // when: 그 목록이 기준이 되어, 이미 있던 참여자는 다시 울리지 않는다
    result.current([participant(SELF_ID), participant('a')], SELF_ID, false);

    // then
    expect(alarmPlayer.playParticipantEnter).not.toHaveBeenCalled();
  });

  it('음량을 바꿔도 돌려주는 함수는 그대로이고 바뀐 음량으로 울린다', () => {
    // given
    writeAlarmSettings({ alarmId: 'alarm-1', volumePercent: 50 });
    const { result } = renderHook(() => useParticipantEnterAlarm());
    const notifyBefore = result.current;
    notifyBefore([participant(SELF_ID)], SELF_ID, true);

    // when
    act(() => writeAlarmSettings({ alarmId: 'alarm-1', volumePercent: 30 }));
    result.current([participant(SELF_ID), participant('a')], SELF_ID, false);

    // then
    expect(result.current).toBe(notifyBefore);
    expect(alarmPlayer.playParticipantEnter).toHaveBeenCalledWith(30);
  });
});
