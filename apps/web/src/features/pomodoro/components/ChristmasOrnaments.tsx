import { cn } from '@/lib/cn';
import { HangingOrnament, type OrnamentName } from './HangingOrnament';

interface PlacedOrnament {
  name: OrnamentName;
  // 왼쪽 장식은 왼쪽 끝, 오른쪽 장식은 오른쪽 끝에서 고리까지의 가로 거리
  side: 'left' | 'right';
  edgePx: number;
  // 타이머 윗선에서 장식 윗면까지의 거리
  belowTimerTopPx: number;
}

// 위 버튼처럼 화면 양끝 기준 고정 위치라 데스크톱 안에서는 너비가 바뀌어도 그대로다.
// 가장 좁은 1080에서도 안쪽 장식이 타이머(가운데 ±235)와 30px 넘게 떨어지고, 오른쪽 장식은 위 버튼 줄 아래에 달린다
const ORNAMENTS: PlacedOrnament[] = [
  { name: 'gingerbread', side: 'left', edgePx: 95, belowTimerTopPx: 70 },
  { name: 'bell', side: 'left', edgePx: 170, belowTimerTopPx: 30 },
  { name: 'red-ball', side: 'left', edgePx: 245, belowTimerTopPx: 50 },
  { name: 'candy-cane', side: 'right', edgePx: 245, belowTimerTopPx: 50 },
  { name: 'green-ball', side: 'right', edgePx: 170, belowTimerTopPx: 30 },
  { name: 'stocking', side: 'right', edgePx: 95, belowTimerTopPx: 70 },
];

// RoomTimer의 데스크톱 위치(top-[max(84px,calc(60%-368px))])와 같다. 타이머를 옮기면 함께 고친다
const TIMER_TOP = 'max(84px, 60% - 368px)';

interface ChristmasOrnamentsProps {
  className?: string;
}

// 데스크톱 벽 위에서 줄에 매달린 크리스마스 장식. 꾸밈이라 누를 수 없고 읽어 주지 않는다
export function ChristmasOrnaments({ className }: ChristmasOrnamentsProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0', className)}
    >
      {ORNAMENTS.map(({ name, side, edgePx, belowTimerTopPx }) => (
        <HangingOrnament
          key={name}
          name={name}
          top={`calc(${TIMER_TOP} + ${belowTimerTopPx}px)`}
          loopLeft={
            side === 'left' ? `${edgePx}px` : `calc(100% - ${edgePx}px)`
          }
        />
      ))}
    </div>
  );
}
