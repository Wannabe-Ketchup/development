import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  ALARM_VOLUME_PERCENT,
  parseAlarmSettings,
  readAlarmSettings,
  subscribeAlarmSettings,
  writeAlarmSettings,
} from './alarm-settings';

describe('alarm-settings', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    // 저장소가 막힌 테스트가 남긴 이번 방문 값까지 지우려면, 저장에 한 번 성공시킨 뒤 비운다
    writeAlarmSettings({
      alarmId: 'alarm-1',
      volumePercent: ALARM_VOLUME_PERCENT.DEFAULT,
    });
    localStorage.clear();
  });

  it('저장값이 없으면 기본 알림음과 음량 50%를 돌려준다', () => {
    // given
    const raw = { alarmId: null, volume: null };

    // when
    const settings = parseAlarmSettings(raw);

    // then
    expect(settings).toEqual({
      alarmId: 'alarm-1',
      volumePercent: ALARM_VOLUME_PERCENT.DEFAULT,
    });
    expect(readAlarmSettings()).toEqual(settings);
  });

  it('목록에 없는 알림음이 저장돼 있으면 기본 알림음을 돌려준다', () => {
    // given
    const raw = { alarmId: 'removed-alarm', volume: '70' };

    // when
    const settings = parseAlarmSettings(raw);

    // then
    expect(settings).toEqual({ alarmId: 'alarm-1', volumePercent: 70 });
  });

  it('음량이 0~100의 5 단위 정수가 아니면 음량만 기본값으로 돌려준다', () => {
    // given
    const invalidVolumes = ['abc', '-5', '105', '42', '7.5', '', '1e1'];

    for (const volume of invalidVolumes) {
      // when
      const settings = parseAlarmSettings({ alarmId: 'alarm-4', volume });

      // then
      expect(settings).toEqual({
        alarmId: 'alarm-4',
        volumePercent: ALARM_VOLUME_PERCENT.DEFAULT,
      });
    }
  });

  it('0과 100도 올바른 음량으로 돌려준다', () => {
    // given
    const raw = (volume: string) => ({ alarmId: 'alarm-2', volume });

    // then
    expect(parseAlarmSettings(raw('0')).volumePercent).toBe(0);
    expect(parseAlarmSettings(raw('100')).volumePercent).toBe(100);
  });

  it('저장소 접근이 막혀도 기본값을 돌려주고 바꾼 값은 이번 방문 동안 유지한다', () => {
    // given
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(readAlarmSettings()).toEqual({
      alarmId: 'alarm-1',
      volumePercent: 50,
    });

    // when
    writeAlarmSettings({ alarmId: 'alarm-3', volumePercent: 80 });

    // then
    expect(readAlarmSettings()).toEqual({
      alarmId: 'alarm-3',
      volumePercent: 80,
    });
  });

  it('설정을 바꾸면 바뀌었다는 신호를 받기로 한 쪽에 알린다', () => {
    // given
    const handleChange = vi.fn();
    const unsubscribe = subscribeAlarmSettings(handleChange);

    // when
    writeAlarmSettings({ alarmId: 'alarm-4', volumePercent: 30 });

    // then
    expect(handleChange).toHaveBeenCalledTimes(1);
    expect(readAlarmSettings()).toEqual({
      alarmId: 'alarm-4',
      volumePercent: 30,
    });

    // when: 구독을 끊으면 더 알리지 않는다
    unsubscribe();
    writeAlarmSettings({ alarmId: 'alarm-2', volumePercent: 30 });

    // then
    expect(handleChange).toHaveBeenCalledTimes(1);
  });

  it('다른 브라우저 탭에서 설정이 바뀌어도 알린다', () => {
    // given
    const handleChange = vi.fn();
    const unsubscribe = subscribeAlarmSettings(handleChange);

    // when
    localStorage.setItem('sessionAlarmId', 'alarm-2');
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'sessionAlarmId',
        newValue: 'alarm-2',
      }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: 'otherKey' }));

    // then
    expect(handleChange).toHaveBeenCalledTimes(1);
    expect(readAlarmSettings().alarmId).toBe('alarm-2');
    unsubscribe();
  });
});
