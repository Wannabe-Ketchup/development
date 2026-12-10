import { useCallback, useState } from 'react';
import type { JoinRoomResponse } from '@pomodoro/shared';

// 임시(#274). 기억해 둔 값으로 돌아왔다는 알림. 처음 입장·자동 재입장 응답 모두 받는다
export interface RestoredNotice {
  id: number; // 같은 내용이 연달아 와도 토스트 타이머를 새로 시작하도록
  nickname: string;
  isNicknameChanged: boolean;
}

export function useRestoredNotice() {
  const [notice, setNotice] = useState<RestoredNotice | null>(null);

  // isRestored가 false면 아무것도 하지 않는다
  const showIfRestored = useCallback((response: JoinRoomResponse) => {
    if (!response.isRestored) return;
    setNotice((previous) => ({
      id: (previous?.id ?? 0) + 1,
      nickname: response.participant.nickname,
      isNicknameChanged: response.isNicknameChanged,
    }));
  }, []);

  const dismiss = useCallback(() => setNotice(null), []);

  return { notice, showIfRestored, dismiss };
}
