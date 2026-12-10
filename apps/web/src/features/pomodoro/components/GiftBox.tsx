import type { Wearable } from '@pomodoro/shared';
import GiftSvg from '@/assets/gift.svg?react';
import { IconButton } from '@/components/IconButton';
import { useOpenGiftBox, type GiftBoxResult } from '../hooks/useOpenGiftBox';

const WEARABLE_LABEL: Record<Wearable, string> = {
  TREE: '트리',
  SNOWMAN: '눈사람',
  SANTA: '산타',
  RUDOLPH: '루돌프',
};

function getAnnouncement(result: GiftBoxResult): string {
  if (!result.ok) return '선물을 열지 못했어요. 다시 눌러 주세요.';
  return `${WEARABLE_LABEL[result.wearable]} 옷을 입었어요`;
}

interface GiftBoxProps {
  roomId: string;
  // 위치와 너비(w-*)를 준다. 높이는 피그마 비율로 정해진다
  className?: string;
}

// 누를 때마다 무작위 옷을 받아 입던 옷을 바꾼다. 상자는 사라지지 않는다
export function GiftBox({ roomId, className }: GiftBoxProps) {
  const { isOpening, result, open } = useOpenGiftBox(roomId);

  return (
    <div className={className}>
      <IconButton
        label="선물 상자 열기"
        icon={GiftSvg}
        // LP·램프처럼 그림 위에서만 눌리고, 호버하면 흰 여백과 회색 외곽선(.gift-outline)이 보인다.
        // 여는 중(aria-busy)에는 뚜껑(.gift-lid)이 톡 튀어 올랐다 닫히고, 뚜껑 몫의 외곽선(.gift-lid-outline)도 함께 움직인다.
        // 둘이 도는 기준점은 gift.svg에 적혀 있다
        iconClassName="pointer-events-none block h-auto w-full cursor-pointer *:pointer-events-auto [&_.gift-outline]:opacity-0 hover:[&_.gift-outline]:opacity-100 motion-safe:group-aria-busy:[&_:is(.gift-lid,.gift-lid-outline)]:animate-gift-lid-pop"
        aria-busy={isOpening}
        aria-disabled={isOpening}
        onClick={() => void open()}
        className="group pointer-events-none block w-full"
      />
      <p aria-live="polite" className="sr-only">
        {result && <span key={result.id}>{getAnnouncement(result)}</span>}
      </p>
    </div>
  );
}
