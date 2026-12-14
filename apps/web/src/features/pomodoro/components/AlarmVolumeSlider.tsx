import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';
import { ALARM_VOLUME_PERCENT } from '../lib/alarm-settings';

// 값을 바꾸는 키만 "놓을 때"로 본다. Tab으로 막대에 들어올 때의 keyup에는 소리를 내지 않는다
const VALUE_CHANGE_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

interface AlarmVolumeSliderProps {
  // 0~100
  value: number;
  // 움직이는 동안: 값 반영과 저장
  onChange: (value: number) => void;
  // 놓을 때(pointerup·keyup) 값이 바뀌었으면: 한 번 들려주기
  onCommit: (value: number) => void;
}

export function AlarmVolumeSlider({
  value,
  onChange,
  onCommit,
}: AlarmVolumeSliderProps) {
  // 누르기 시작할 때의 값. 손잡이를 누르기만 하고 놓으면 소리를 내지 않으려고 비교한다
  const valueAtPressRef = useRef(value);
  const isMuted = value === ALARM_VOLUME_PERCENT.MIN;
  const valueText = isMuted ? '소리 없음' : `${value}%`;

  const commitIfChanged = (nextValue: number) => {
    if (nextValue !== valueAtPressRef.current) onCommit(nextValue);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // 키를 누르고 있어 반복되는 keydown은 처음 값을 덮지 않는다
    if (!VALUE_CHANGE_KEYS.has(event.key) || event.repeat) return;
    valueAtPressRef.current = Number(event.currentTarget.value);
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!VALUE_CHANGE_KEYS.has(event.key)) return;
    commitIfChanged(Number(event.currentTarget.value));
  };

  return (
    <div className="flex w-full items-center gap-3.5">
      <span className="shrink-0 text-body-lg">음량</span>
      <input
        type="range"
        min={ALARM_VOLUME_PERCENT.MIN}
        max={ALARM_VOLUME_PERCENT.MAX}
        step={ALARM_VOLUME_PERCENT.STEP}
        value={value}
        aria-label="음량"
        aria-valuetext={valueText}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerDown={(event) => {
          valueAtPressRef.current = Number(event.currentTarget.value);
        }}
        onPointerUp={(event) =>
          commitIfChanged(Number(event.currentTarget.value))
        }
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        // 채운 막대 길이를 CSS 변수로 넘긴다. CSSProperties에 사용자 정의 속성 타입이 없어 단언한다
        style={{ '--filled': `${value}%` } as CSSProperties}
        className={cn(
          'h-7 min-w-0 flex-1 cursor-pointer appearance-none bg-transparent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black',
          // 막대(track). 네이티브 range의 pseudo 요소라 손그림 테두리 대신 CSS 테두리를 쓴다
          '[&::-webkit-slider-runnable-track]:h-2 [&::-webkit-slider-runnable-track]:rounded-lg [&::-webkit-slider-runnable-track]:border-[2.5px] [&::-webkit-slider-runnable-track]:border-black [&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,var(--color-tomato-body-4)_var(--filled),var(--color-white)_var(--filled))]',
          '[&::-moz-range-progress]:h-2 [&::-moz-range-progress]:rounded-lg [&::-moz-range-progress]:bg-tomato-body-4 [&::-moz-range-track]:h-2 [&::-moz-range-track]:rounded-lg [&::-moz-range-track]:border-[2.5px] [&::-moz-range-track]:border-black [&::-moz-range-track]:bg-white',
          // 손잡이(thumb)
          '[&::-webkit-slider-thumb]:-mt-2.5 [&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-black [&::-webkit-slider-thumb]:bg-white',
          '[&::-moz-range-thumb]:size-5.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-[3px] [&::-moz-range-thumb]:border-black [&::-moz-range-thumb]:bg-white',
        )}
      />
      {/* 값 설명(aria-valuetext)과 겹쳐 읽히지 않게 화면에서만 보인다 */}
      <span
        aria-hidden="true"
        className="w-19 shrink-0 text-right text-body-sm"
      >
        {valueText}
      </span>
    </div>
  );
}
