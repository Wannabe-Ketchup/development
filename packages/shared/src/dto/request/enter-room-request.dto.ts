import type { ClientEntryPath } from '../../constants/analytics.js';

// 이전 web 캐시가 본문 없이 보내도 되도록 모두 선택이다. entryPath를 생략하면 방 링크 입장으로 본다
export interface EnterRoomRequest {
  entryPath?: ClientEntryPath;
  // 분석용 기기 ID(UUID). 없으면 서버 분석 이벤트를 보내지 않는다
  deviceId?: string;
}
