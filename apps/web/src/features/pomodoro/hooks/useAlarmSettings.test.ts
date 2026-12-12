import { describe, it, expect, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useAlarmSettings } from './useAlarmSettings';

describe('useAlarmSettings', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('저장값이 없으면 기본 알림음과 음량 50%를 돌려준다', () => {
    // when
    const { result } = renderHook(() => useAlarmSettings());

    // then
    expect(result.current.alarmId).toBe('alarm-1');
    expect(result.current.volumePercent).toBe(50);
  });

  it('알림음과 음량을 바꾸면 다시 그리고 저장한다', () => {
    // given
    const { result } = renderHook(() => useAlarmSettings());

    // when
    act(() => result.current.selectAlarm('alarm-4'));
    act(() => result.current.changeVolume(80));

    // then
    expect(result.current.alarmId).toBe('alarm-4');
    expect(result.current.volumePercent).toBe(80);
    expect(localStorage.getItem('sessionAlarmId')).toBe('alarm-4');
    expect(localStorage.getItem('sessionAlarmVolume')).toBe('80');
  });

  it('다른 곳에서 설정을 바꿔도 이 Hook을 쓰는 모든 곳에 반영된다', () => {
    // given
    const first = renderHook(() => useAlarmSettings());
    const second = renderHook(() => useAlarmSettings());

    // when
    act(() => first.result.current.selectAlarm('alarm-3'));

    // then
    expect(second.result.current.alarmId).toBe('alarm-3');
  });
});
