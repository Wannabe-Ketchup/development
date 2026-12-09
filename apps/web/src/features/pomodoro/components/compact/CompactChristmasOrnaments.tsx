import { HangingOrnament, type OrnamentName } from '../HangingOrnament';

type Side = 'left' | 'right';

interface PlacedOrnament {
  name: OrnamentName;
  // 왼쪽 장식은 왼쪽 끝, 오른쪽 장식은 오른쪽 끝(노치 등 안전 영역 안쪽)에서 고리까지의 가로 거리
  side: Side;
  edgePx: number;
  // 타이머 윗선에서 장식 윗면까지의 거리
  belowTimerPx: number;
}

// 위 버튼처럼 화면 양끝 기준이라 같은 시안 안에서는 너비가 바뀌어도 그대로다
function getLoopLeft(side: Side, edgePx: number) {
  return side === 'left'
    ? `calc(var(--safe-left) + ${edgePx}px)`
    : `calc(100% - var(--safe-right) - ${edgePx}px)`;
}

// 중간 화면: 가장 좁은 870에서도 안쪽 장식이 타이머와 떨어지고, 오른쪽 장식은 위 버튼 줄보다 아래에 달린다
const TABLET_ORNAMENTS: PlacedOrnament[] = [
  { name: 'gingerbread', side: 'left', edgePx: 40, belowTimerPx: 80 },
  { name: 'bell', side: 'left', edgePx: 105, belowTimerPx: 20 },
  { name: 'red-ball', side: 'left', edgePx: 170, belowTimerPx: 60 },
  { name: 'candy-cane', side: 'right', edgePx: 170, belowTimerPx: 60 },
  { name: 'green-ball', side: 'right', edgePx: 105, belowTimerPx: 20 },
  { name: 'stocking', side: 'right', edgePx: 40, belowTimerPx: 80 },
];

// compact-page의 중간 화면 타이머 위치(top-[calc(var(--safe-top)+52px)])와 같다. 타이머를 옮기면 함께 고친다
const TABLET_TIMER_TOP = 'var(--safe-top) + 52px';

// 중간 화면(tablet) 벽에 매단 크리스마스 장식. 꾸밈이라 누를 수 없고 읽어 주지 않는다
export function TabletChristmasOrnaments() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {TABLET_ORNAMENTS.map(({ name, side, edgePx, belowTimerPx }) => (
        <HangingOrnament
          key={name}
          name={name}
          top={`calc(${TABLET_TIMER_TOP} + ${belowTimerPx}px)`}
          loopLeft={getLoopLeft(side, edgePx)}
        />
      ))}
    </div>
  );
}

// 폰: 넘길 때마다 바뀌는 장식 짝(왼쪽, 오른쪽)
const MOBILE_ORNAMENT_PAIRS: [OrnamentName, OrnamentName][] = [
  ['red-ball', 'green-ball'],
  ['candy-cane', 'stocking'],
  ['bell', 'gingerbread'],
];
const MOBILE_EDGE_PX = 38;
// 타이머 아랫선에서 장식 윗면까지. 오른쪽을 조금 낮게 달아 높이를 엇갈린다
const MOBILE_LEFT_BELOW_TIMER_PX = 34;
const MOBILE_RIGHT_BELOW_TIMER_PX = 48;

// 폰 타이머 아랫선. compact-page의 폰 타이머(위 여백 + 84, 375 이하 text-timer-sm 72px · 넘으면 text-timer-mobile 80px,
// 줄 높이 1.15)와 같다. 타이머를 옮기면 함께 고친다
const MOBILE_TIMER_BOTTOM_CLASS_NAME =
  '[--timer-bottom:calc(var(--safe-top)+84px+1.15*72px)] min-[376px]:[--timer-bottom:calc(var(--safe-top)+84px+1.15*80px)]';

interface MobileChristmasOrnamentsProps {
  // 지금 보는 참여자의 순서. 넘길 때마다 다른 장식 짝을 보여 준다
  viewedIndex: number;
}

// 폰 화면(mobile) 벽에 매단 크리스마스 장식. 줄은 다른 시안처럼 화면 위끝부터 내려오고 타이머 숫자 뒤로 지나간다.
// 꾸밈이라 누를 수 없고 읽어 주지 않는다
export function MobileChristmasOrnaments({
  viewedIndex,
}: MobileChristmasOrnamentsProps) {
  const pairIndex = Math.max(viewedIndex, 0) % MOBILE_ORNAMENT_PAIRS.length;
  const [leftName, rightName] = MOBILE_ORNAMENT_PAIRS[pairIndex];

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${MOBILE_TIMER_BOTTOM_CLASS_NAME}`}
    >
      <HangingOrnament
        key={leftName}
        name={leftName}
        top={`calc(var(--timer-bottom) + ${MOBILE_LEFT_BELOW_TIMER_PX}px)`}
        loopLeft={getLoopLeft('left', MOBILE_EDGE_PX)}
      />
      <HangingOrnament
        key={rightName}
        name={rightName}
        top={`calc(var(--timer-bottom) + ${MOBILE_RIGHT_BELOW_TIMER_PX}px)`}
        loopLeft={getLoopLeft('right', MOBILE_EDGE_PX)}
      />
    </div>
  );
}
