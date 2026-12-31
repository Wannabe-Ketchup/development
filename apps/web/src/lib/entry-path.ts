import { ENTRY_PATH, type ClientEntryPath } from '@pomodoro/shared';

const CREATED_ROOM_STORAGE_KEY = 'pomodoro-created-room-id';

export function markCreatedRoom(roomId: string): void {
  sessionStorage.setItem(CREATED_ROOM_STORAGE_KEY, roomId);
}

// 방 만들기 표시는 그 방의 첫 입장에서 한 번만 꺼낸다
export function takeEntryPath(roomId: string): ClientEntryPath {
  const isCreatedRoom =
    sessionStorage.getItem(CREATED_ROOM_STORAGE_KEY) === roomId;
  if (isCreatedRoom) sessionStorage.removeItem(CREATED_ROOM_STORAGE_KEY);
  return isCreatedRoom ? ENTRY_PATH.CREATE : ENTRY_PATH.LINK;
}
