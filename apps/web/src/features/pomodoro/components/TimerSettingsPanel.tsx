import { WobblyBox } from '@squiggle-line/react';
import { TIMER_DURATION_RULE, type Timer } from '@pomodoro/shared';
import {
  useTimerDurationForm,
  type SaveStatus,
} from '../hooks/useTimerDurationForm';
import { DurationStepper } from './DurationStepper';

const SAVE_BUTTON_WOBBLY = {
  wiggle: 8,
  frequency: 360,
  smoothen: 10,
  strokeWidth: 4,
  borderRadius: 30,
  pathClassName: 'fill-none stroke-black',
};

// 범위는 shared 규칙에서 가져와 규칙이 바뀌면 문구도 함께 바뀌게 한다
const FOCUS_RULE = TIMER_DURATION_RULE.focus;
const BREAK_RULE = TIMER_DURATION_RULE.break;
const DURATION_RANGE_DESCRIPTION = `집중은 ${FOCUS_RULE.minMinutes}~${FOCUS_RULE.maxMinutes}분, 휴식은 ${BREAK_RULE.minMinutes}~${BREAK_RULE.maxMinutes}분으로 맞출 수 있어요.`;
const LOCKED_DESCRIPTION = '뽀모도로 진행 중에는 설정을 바꿀 수 없어요.';

const SAVE_ERROR_MESSAGES: Partial<Record<SaveStatus, string>> = {
  'running-error': '진행 중에는 바꿀 수 없어요',
  failed: '저장하지 못했어요',
};

interface TimerSettingsPanelProps {
  roomId: string;
  timer: Timer;
  // 대기 상태일 때만 바꿀 수 있다. 아니면 현재 값만 보여 준다
  isEditable: boolean;
  // 저장에 성공하면 부른다. 모달이 닫힌다
  onSaved: () => void;
}

export function TimerSettingsPanel({
  roomId,
  timer,
  isEditable,
  onSaved,
}: TimerSettingsPanelProps) {
  const { focusMinutes, breakMinutes, canStep, step, saveStatus, save } =
    useTimerDurationForm({ roomId, timer, isEditable });

  const isSaveDisabled = !isEditable || saveStatus === 'saving';
  const errorMessage = SAVE_ERROR_MESSAGES[saveStatus];

  const handleSave = async () => {
    if (await save()) onSaved();
  };

  return (
    <>
      <p className="text-caption leading-[normal] text-black/70">
        <span className="block">방에 있는 모두에게 적용돼요.</span>
        <span className="block">
          {isEditable ? DURATION_RANGE_DESCRIPTION : LOCKED_DESCRIPTION}
        </span>
      </p>
      <DurationStepper
        label="집중"
        minutes={focusMinutes}
        canDecrease={canStep('focus', 'decrease')}
        canIncrease={canStep('focus', 'increase')}
        isLocked={!isEditable}
        onDecrease={() => step('focus', 'decrease')}
        onIncrease={() => step('focus', 'increase')}
      />
      <DurationStepper
        label="휴식"
        minutes={breakMinutes}
        canDecrease={canStep('break', 'decrease')}
        canIncrease={canStep('break', 'increase')}
        isLocked={!isEditable}
        onDecrease={() => step('break', 'decrease')}
        onIncrease={() => step('break', 'increase')}
      />
      {errorMessage && (
        <p role="alert" className="text-body-sm leading-[normal] text-error">
          {errorMessage}
        </p>
      )}
      <WobblyBox {...SAVE_BUTTON_WOBBLY} className="w-full">
        <button
          type="button"
          aria-disabled={isSaveDisabled}
          onClick={() => {
            if (!isSaveDisabled) void handleSave();
          }}
          className="flex h-15 w-full items-center justify-center rounded-[30px] bg-tomato-body-4 text-title text-white aria-disabled:cursor-default aria-disabled:opacity-50"
        >
          저장하기
        </button>
      </WobblyBox>
    </>
  );
}
