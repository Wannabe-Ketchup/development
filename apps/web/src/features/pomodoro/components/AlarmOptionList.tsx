import { useId } from 'react';
import { WobblyBox } from '@squiggle-line/react';
import TriangleSvg from '@/assets/triangle.svg?react';
import { IconButton } from '@/components/IconButton';
import { cn } from '@/lib/cn';
import type { SessionAlarm, SessionAlarmId } from '../lib/session-alarms';

const ROW_WOBBLY = {
  wiggle: 4,
  frequency: 360,
  smoothen: 10,
  strokeWidth: 3,
  borderRadius: 16,
  pathClassName: 'fill-none stroke-black',
};

const CIRCLE_WOBBLY = {
  wiggle: 4,
  frequency: 360,
  smoothen: 10,
  strokeWidth: 3,
  borderRadius: 999,
  pathClassName: 'fill-none stroke-black',
};

interface AlarmOptionListProps {
  alarms: readonly SessionAlarm[];
  selectedId: SessionAlarmId;
  // 음량 0%. 흐리게만 하고 막지 않는다
  isDimmed: boolean;
  onSelect: (id: SessionAlarmId) => void;
  onPreview: (id: SessionAlarmId) => void;
}

export function AlarmOptionList({
  alarms,
  selectedId,
  isDimmed,
  onSelect,
  onPreview,
}: AlarmOptionListProps) {
  const groupName = useId();

  return (
    <ul
      role="radiogroup"
      aria-label="알림음"
      className={cn('flex w-full flex-col gap-2.5', isDimmed && 'opacity-45')}
    >
      {alarms.map((alarm) => (
        <AlarmOption
          key={alarm.id}
          alarm={alarm}
          groupName={groupName}
          isSelected={alarm.id === selectedId}
          onSelect={onSelect}
          onPreview={onPreview}
        />
      ))}
    </ul>
  );
}

interface AlarmOptionProps {
  alarm: SessionAlarm;
  groupName: string;
  isSelected: boolean;
  onSelect: (id: SessionAlarmId) => void;
  onPreview: (id: SessionAlarmId) => void;
}

function AlarmOption({
  alarm,
  groupName,
  isSelected,
  onSelect,
  onPreview,
}: AlarmOptionProps) {
  return (
    // radiogroup의 자식은 radio여야 해서 목록 항목 역할은 지운다
    <li role="none">
      <WobblyBox {...ROW_WOBBLY} className="w-full">
        <div
          className={cn(
            'flex items-center gap-3 rounded-2xl py-2 pr-3 pl-3.5 in-[.compact-safe-area]:py-1.5 in-[.compact-safe-area]:pr-2',
            isSelected ? 'bg-tomato-pale' : 'bg-white',
          )}
        >
          {/* 미리 듣기 버튼은 label 밖에 둔다 */}
          <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3">
            <input
              type="radio"
              name={groupName}
              checked={isSelected}
              onChange={() => onSelect(alarm.id)}
              className="peer sr-only"
            />
            <WobblyBox
              {...CIRCLE_WOBBLY}
              className="shrink-0 rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-black"
            >
              <span className="flex size-5.5 items-center justify-center rounded-full bg-white">
                {isSelected && (
                  <span className="size-2.5 rounded-full bg-tomato-body-4" />
                )}
              </span>
            </WobblyBox>
            <span className="text-body-lg">{alarm.label}</span>
          </label>
          <WobblyBox
            {...CIRCLE_WOBBLY}
            className="shrink-0 rounded-full in-[.compact-safe-area]:size-11"
          >
            <IconButton
              label={`${alarm.label} 미리 듣기`}
              icon={TriangleSvg}
              iconClassName="ml-0.5 size-3.5"
              onClick={() => onPreview(alarm.id)}
              className="flex size-9 items-center justify-center rounded-full bg-white in-[.compact-safe-area]:size-11"
            />
          </WobblyBox>
        </div>
      </WobblyBox>
    </li>
  );
}
