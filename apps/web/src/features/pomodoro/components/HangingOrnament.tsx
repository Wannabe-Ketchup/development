import type { ComponentType, CSSProperties, SVGProps } from 'react';
import BellSvg from '@/assets/ornament_bell.svg?react';
import CandyCaneSvg from '@/assets/ornament_candy_cane.svg?react';
import GingerbreadSvg from '@/assets/ornament_gingerbread.svg?react';
import GreenBallSvg from '@/assets/ornament_green_ball.svg?react';
import RedBallSvg from '@/assets/ornament_red_ball.svg?react';
import StockingSvg from '@/assets/ornament_stocking.svg?react';
import { cn } from '@/lib/cn';

export type OrnamentName =
  | 'gingerbread'
  | 'bell'
  | 'red-ball'
  | 'candy-cane'
  | 'green-ball'
  | 'stocking';

interface OrnamentArt {
  svg: ComponentType<SVGProps<SVGSVGElement>>;
  // 그림 왼쪽에서 고리 꼭대기까지의 거리. 줄을 여기에 단다
  loopXPx: number;
}

// 그림은 Figma ChristmasOrnament(4023:2797) 그대로이고, 고리 위치는 그 그림에서 잰 값이다
const ORNAMENT_ART: Record<OrnamentName, OrnamentArt> = {
  gingerbread: { svg: GingerbreadSvg, loopXPx: 23.4 },
  bell: { svg: BellSvg, loopXPx: 29.6 },
  'red-ball': { svg: RedBallSvg, loopXPx: 9.8 },
  'candy-cane': { svg: CandyCaneSvg, loopXPx: 19 },
  'green-ball': { svg: GreenBallSvg, loopXPx: 23.5 },
  stocking: { svg: StockingSvg, loopXPx: 32.3 },
};

const STRING_WIDTH_PX = 1.5;

interface HangingOrnamentProps {
  name: OrnamentName;
  // 장식 윗면의 세로 위치(CSS 길이)
  top: string;
  // 고리(줄)의 가로 위치(CSS 길이)
  loopLeft: string;
  className?: string;
}

// 화면 위끝에서 내려온 줄에 매달린 장식 하나. 부모의 넘치는 부분 자르기로 줄 윗부분을 자른다
export function HangingOrnament({
  name,
  top,
  loopLeft,
  className,
}: HangingOrnamentProps) {
  const { svg: Svg, loopXPx } = ORNAMENT_ART[name];
  const style: CSSProperties = {
    top,
    left: loopLeft,
    transform: `translateX(-${loopXPx}px)`,
  };

  return (
    <div className={cn('absolute', className)} style={style}>
      {/* 고리 선과 2px 겹쳐 끊겨 보이지 않게 한다 */}
      <span
        className="absolute bottom-[calc(100%-2px)] h-dvh bg-black/70"
        style={{ left: loopXPx - STRING_WIDTH_PX / 2, width: STRING_WIDTH_PX }}
      />
      <Svg className="block h-auto" />
    </div>
  );
}
