import { useEffect } from 'react';
import { alarmPlayer } from '../lib/alarm-player';
import { ALARM_VOLUME_PERCENT } from '../lib/alarm-settings';
import { SESSION_ALARMS, type SessionAlarmId } from '../lib/session-alarms';
import { useAlarmSettings } from '../hooks/useAlarmSettings';
import { AlarmOptionList } from './AlarmOptionList';
import { AlarmVolumeSlider } from './AlarmVolumeSlider';

// 나에게만 적용되는 설정이라 저장 버튼 없이 고르는 즉시 바뀐다
export function AlarmSettingsPanel() {
  const { alarmId, volumePercent, selectAlarm, changeVolume } =
    useAlarmSettings();
  const isMuted = volumePercent === ALARM_VOLUME_PERCENT.MIN;

  // 모달이 닫혀 이 패널이 화면에서 사라지면 재생 중인 미리 듣기를 멈춘다
  useEffect(() => () => alarmPlayer.stopPreview(), []);

  const handleSelect = (id: SessionAlarmId) => {
    selectAlarm(id);
    void alarmPlayer.play(id, volumePercent, 'preview');
  };

  const handleVolumeChange = (value: number) => {
    changeVolume(value);
    // 소리 없음으로 내리면 듣고 있던 미리 듣기도 바로 멈춘다
    if (value === ALARM_VOLUME_PERCENT.MIN) alarmPlayer.stopPreview();
  };

  return (
    <>
      <p className="text-caption leading-[normal] text-black/70">
        나에게만 적용돼요. 고르면 바로 저장돼요.
      </p>
      <AlarmOptionList
        alarms={SESSION_ALARMS}
        selectedId={alarmId}
        isDimmed={isMuted}
        onSelect={handleSelect}
        onPreview={(id) => void alarmPlayer.play(id, volumePercent, 'preview')}
      />
      <AlarmVolumeSlider
        value={volumePercent}
        onChange={handleVolumeChange}
        onCommit={(value) => void alarmPlayer.play(alarmId, value, 'preview')}
      />
    </>
  );
}
