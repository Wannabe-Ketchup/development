// 임시(#274). 이 브라우저가 마지막으로 들어간 방. 같은 브라우저 탭끼리는 참여자 ID(쿠키)가 같아,
// 다른 탭이 다른 방에 들어가면 서버가 이 방에서 퇴장시킨다(#221). 숨은 탭은 그 소식을 못 받으므로 이 메모로 안다
const LAST_ENTERED_ROOM_KEY = 'pomodoro:last-entered-room-id';

// 저장 실패는 무시한다
export function saveLastEnteredRoomId(roomId: string): void {
  try {
    localStorage.setItem(LAST_ENTERED_ROOM_KEY, roomId);
  } catch {
    // 메모를 못 써도 입장은 막지 않는다
  }
}

// 읽을 수 없으면 null(막지 않고 다시 들어간다)
export function readLastEnteredRoomId(): string | null {
  try {
    return localStorage.getItem(LAST_ENTERED_ROOM_KEY);
  } catch {
    return null;
  }
}
