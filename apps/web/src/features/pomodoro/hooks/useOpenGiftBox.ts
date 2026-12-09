import { useRef, useState } from 'react';
import type { Wearable } from '@pomodoro/shared';
import { openGiftBox } from '@/api/room';

// index.css의 gift-lid-pop 길이와 같다. 함께 바꾼다
const GIFT_LID_POP_MS = 500;

// id는 같은 결과가 이어져도 화면 낭독기가 다시 읽도록 바꿔 준다
export type GiftBoxResult =
  { id: number; ok: true; wearable: Wearable } | { id: number; ok: false };

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// 선물 상자 열기 요청과 그 결과. 입은 옷 그림은 room_state로 바뀌고, 결과는 알림에만 쓴다
export function useOpenGiftBox(roomId: string) {
  // 요청이 끝나고 뚜껑 연출도 끝날 때까지 true. 그동안 다시 열지 않는다
  const [isOpening, setIsOpening] = useState(false);
  const [result, setResult] = useState<GiftBoxResult | null>(null);
  const isOpeningRef = useRef(false);
  const resultIdRef = useRef(0);

  const open = async () => {
    if (isOpeningRef.current) return;
    isOpeningRef.current = true;
    setIsOpening(true);

    const lidPop = wait(GIFT_LID_POP_MS);
    resultIdRef.current += 1;
    const id = resultIdRef.current;
    try {
      const { wearable } = await openGiftBox(roomId);
      setResult({ id, ok: true, wearable });
    } catch {
      setResult({ id, ok: false });
    }
    await lidPop;

    isOpeningRef.current = false;
    setIsOpening(false);
  };

  return { isOpening, result, open };
}
