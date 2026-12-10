import type { ComponentType, SVGProps } from 'react';
import type { Wearable } from '@pomodoro/shared';
import TomatoBodySvg from '@/assets/tomato_body.svg?react';
import TomatoLimbsSvg from '@/assets/tomato_limbs.svg?react';
import WearableTreeSvg from '@/assets/wearable_tree.svg?react';
import WearableSnowmanSvg from '@/assets/wearable_snowman.svg?react';
import WearableSantaSvg from '@/assets/wearable_santa.svg?react';
import WearableRudolphSvg from '@/assets/wearable_rudolph.svg?react';
import { cn } from '@/lib/cn';

// 피그마 Tomato 심볼(112×124) 좌표. 너비를 몇 px로 그려도 %라 비율이 맞는다
const TOMATO_WIDTH = 112;
const TOMATO_HEIGHT = 124;
// 옷 심볼(200×200)은 토마토 기준 (-43, -81)에 놓인다
const WEARABLE_SIZE = 200;
const WEARABLE_X = -43;
const WEARABLE_Y = -81;

const WEARABLE_STYLE = {
  left: `${(WEARABLE_X / TOMATO_WIDTH) * 100}%`,
  top: `${(WEARABLE_Y / TOMATO_HEIGHT) * 100}%`,
  width: `${(WEARABLE_SIZE / TOMATO_WIDTH) * 100}%`,
};

const WEARABLE_SVG: Record<Wearable, ComponentType<SVGProps<SVGSVGElement>>> = {
  TREE: WearableTreeSvg,
  SNOWMAN: WearableSnowmanSvg,
  SANTA: WearableSantaSvg,
  RUDOLPH: WearableRudolphSvg,
};

interface TomatoFigureProps {
  // 너비와 몸통 색(text-tomato-body-*)을 준다. 높이는 112:124 비율로 정해진다
  className?: string;
  wearable?: Wearable | null;
}

// 쌓는 순서: 몸통 → 옷 → 손·발. 손·발이 옷 위에 있어야 옷을 입은 것처럼 보인다.
// 홈 프리렌더에서도 그리므로 상태와 훅을 쓰지 않는다
export function TomatoFigure({
  className,
  wearable = null,
}: TomatoFigureProps) {
  const WearableSvg = wearable ? WEARABLE_SVG[wearable] : null;

  return (
    <div aria-hidden="true" className={cn('relative', className)}>
      <TomatoBodySvg className="block h-auto w-full" />
      {WearableSvg && (
        <WearableSvg
          data-wearable={wearable}
          className="absolute h-auto max-w-none"
          style={WEARABLE_STYLE}
        />
      )}
      <TomatoLimbsSvg className="absolute inset-0 h-full w-full" />
    </div>
  );
}
