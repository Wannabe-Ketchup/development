import type { Wearable } from '@pomodoro/shared';
import { TomatoFigure } from '@/components/TomatoFigure';
import { cn } from '@/lib/cn';
import type { TomatoStage } from '../lib/tomato-stage';

// 토마토 몸통과 손·발은 currentColor로 칠해진다
const BODY_COLOR_CLASS_BY_STAGE: Record<TomatoStage, string> = {
  1: 'text-tomato-body-1',
  2: 'text-tomato-body-2',
  3: 'text-tomato-body-3',
  4: 'text-tomato-body-4',
};

// 가장 큰 옷(트리)이 상태 메시지에 닿지 않게 토마토만 내린다. 닉네임·상태 메시지·의자는 그대로다.
// 옷마다 들썩이지 않게 옷을 입지 않아도 같은 만큼 내린다
const TOMATO_SINK_PX = 16;

interface TomatoProps {
  stage: TomatoStage;
  wearable: Wearable | null;
  isPending: boolean;
  className?: string;
}

export function Tomato({ stage, wearable, isPending, className }: TomatoProps) {
  return (
    <div className={cn('flex flex-col items-center', className)}>
      <div
        className={cn('relative', isPending && 'opacity-40 grayscale')}
        style={{ transform: `translateY(${TOMATO_SINK_PX}px)` }}
      >
        <TomatoFigure
          wearable={wearable}
          className={cn('w-25', BODY_COLOR_CLASS_BY_STAGE[stage])}
        />

        {isPending && (
          <div
            data-testid="self-seat-pending"
            className="absolute inset-0 flex items-center justify-center"
          >
            <span className="size-7 animate-spin rounded-full border-3 border-white border-t-transparent" />
          </div>
        )}
      </div>
    </div>
  );
}
