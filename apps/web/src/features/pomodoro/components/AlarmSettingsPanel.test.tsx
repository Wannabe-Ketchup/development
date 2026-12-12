import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { alarmPlayer } from '../lib/alarm-player';
import { writeAlarmSettings } from '../lib/alarm-settings';
import { AlarmSettingsPanel } from './AlarmSettingsPanel';

vi.mock('../lib/alarm-player', () => ({
  alarmPlayer: {
    preload: vi.fn(),
    play: vi.fn(() => Promise.resolve()),
    stopPreview: vi.fn(),
    unlock: vi.fn(),
  },
}));

const isChecked = (name: string) =>
  (screen.getByRole('radio', { name }) as HTMLInputElement).checked;

describe('AlarmSettingsPanel', () => {
  afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('알림음을 고르면 바로 저장되고 그 소리를 한 번 들려준다', () => {
    // given
    render(<AlarmSettingsPanel />);

    // when
    fireEvent.click(screen.getByRole('radio', { name: '알림음 2' }));

    // then
    expect(isChecked('알림음 2')).toBe(true);
    expect(localStorage.getItem('sessionAlarmId')).toBe('alarm-2');
    expect(alarmPlayer.play).toHaveBeenCalledTimes(1);
    expect(alarmPlayer.play).toHaveBeenCalledWith('alarm-2', 50, 'preview');
  });

  it('미리 듣기를 누르면 고른 알림음은 그대로이고 그 소리만 들려준다', () => {
    // given
    render(<AlarmSettingsPanel />);

    // when
    fireEvent.click(screen.getByRole('button', { name: '알림음 4 미리 듣기' }));

    // then
    expect(isChecked('알림음 1 (기본)')).toBe(true);
    expect(localStorage.getItem('sessionAlarmId')).toBeNull();
    expect(alarmPlayer.play).toHaveBeenCalledWith('alarm-4', 50, 'preview');
  });

  it('음량 막대를 움직이는 동안은 소리가 나지 않고 놓으면 한 번 들려준다', () => {
    // given
    writeAlarmSettings({ alarmId: 'alarm-3', volumePercent: 50 });
    render(<AlarmSettingsPanel />);
    const slider = screen.getByRole('slider', { name: '음량' });

    // when: 움직이는 동안
    fireEvent.pointerDown(slider);
    fireEvent.change(slider, { target: { value: '70' } });
    fireEvent.change(slider, { target: { value: '80' } });

    // then
    expect(alarmPlayer.play).not.toHaveBeenCalled();
    expect(localStorage.getItem('sessionAlarmVolume')).toBe('80');

    // when: 놓을 때
    fireEvent.pointerUp(slider);

    // then
    expect(alarmPlayer.play).toHaveBeenCalledTimes(1);
    expect(alarmPlayer.play).toHaveBeenCalledWith('alarm-3', 80, 'preview');
  });

  it('음량 손잡이를 누르기만 하고 놓으면 소리를 내지 않는다', () => {
    // given
    render(<AlarmSettingsPanel />);
    const slider = screen.getByRole('slider', { name: '음량' });

    // when
    fireEvent.pointerDown(slider);
    fireEvent.pointerUp(slider);

    // then
    expect(alarmPlayer.play).not.toHaveBeenCalled();
  });

  it('음량을 0으로 내리면 듣고 있던 미리 듣기를 멈춘다', () => {
    // given
    render(<AlarmSettingsPanel />);
    const slider = screen.getByRole('slider', { name: '음량' });
    // 앞 테스트의 패널이 정리되며 부른 멈춤은 세지 않는다
    vi.mocked(alarmPlayer.stopPreview).mockClear();

    // when
    fireEvent.change(slider, { target: { value: '0' } });

    // then
    expect(alarmPlayer.stopPreview).toHaveBeenCalledTimes(1);
  });

  it('값을 바꾸지 않는 키를 놓을 때는 소리를 내지 않는다', () => {
    // given
    render(<AlarmSettingsPanel />);
    const slider = screen.getByRole('slider', { name: '음량' });

    // when
    fireEvent.keyUp(slider, { key: 'Tab' });

    // then
    expect(alarmPlayer.play).not.toHaveBeenCalled();
  });

  it('음량이 0이면 "소리 없음"을 보여 주고 슬라이더 값 설명도 "소리 없음"이다', () => {
    // given
    writeAlarmSettings({ alarmId: 'alarm-1', volumePercent: 0 });

    // when
    render(<AlarmSettingsPanel />);

    // then
    expect(screen.getByText('소리 없음')).toBeTruthy();
    expect(
      screen
        .getByRole('slider', { name: '음량' })
        .getAttribute('aria-valuetext'),
    ).toBe('소리 없음');
  });

  it('패널이 사라지면 재생 중인 미리 듣기를 멈춘다', () => {
    // given
    const { unmount } = render(<AlarmSettingsPanel />);
    vi.mocked(alarmPlayer.stopPreview).mockClear();

    // when
    unmount();

    // then
    expect(alarmPlayer.stopPreview).toHaveBeenCalledTimes(1);
  });
});
