import { useId, useState } from 'react';
import type { Timer } from '@pomodoro/shared';
import CloseSvg from '@/assets/close.svg?react';
import { IconButton } from '@/components/IconButton';
import { Modal, MODAL_SCROLL_BODY_CLASS_NAME } from '@/components/Modal';
import { AlarmSettingsPanel } from './AlarmSettingsPanel';
import { SettingsTabs } from './SettingsTabs';
import { TimerSettingsPanel } from './TimerSettingsPanel';

type SettingsTabId = 'timer' | 'alarm';

interface SettingsModalProps {
  roomId: string;
  timer: Timer;
  // 대기 상태일 때만 타이머 탭을 바꿀 수 있다. 알림음 탭은 늘 쓸 수 있다
  isEditable: boolean;
  onClose: () => void;
}

export function SettingsModal({
  roomId,
  timer,
  isEditable,
  onClose,
}: SettingsModalProps) {
  const titleId = useId();
  const [activeTab, setActiveTab] = useState<SettingsTabId>('timer');

  return (
    <Modal labelledBy={titleId} onClose={onClose} className="w-125 gap-4">
      <div className="flex w-full items-center justify-between">
        <h2 id={titleId} className="text-title leading-[normal]">
          설정
        </h2>
        <IconButton
          label="닫기"
          icon={CloseSvg}
          onClick={onClose}
          className="flex size-6 items-center justify-center in-[.compact-safe-area]:-m-3 in-[.compact-safe-area]:size-12"
        />
      </div>
      <SettingsTabs
        label="설정 종류"
        activeId={activeTab}
        onChange={setActiveTab}
        panelClassName={MODAL_SCROLL_BODY_CLASS_NAME}
        tabs={[
          {
            id: 'timer',
            label: '타이머',
            panel: (
              <TimerSettingsPanel
                roomId={roomId}
                timer={timer}
                isEditable={isEditable}
                onSaved={onClose}
              />
            ),
          },
          { id: 'alarm', label: '알림음', panel: <AlarmSettingsPanel /> },
        ]}
      />
    </Modal>
  );
}
