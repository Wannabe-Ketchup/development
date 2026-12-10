import type { Room } from '../../types/room.js';

export interface JoinRoomResponse {
  participant: {
    id: string;
    nickname: string;
  };
  room: Room;
  // 퇴장했던 참여자가 기억해 둔 값으로 돌아왔는지. 새로 들어왔거나 참여 중에 다시 부르면 false
  isRestored: boolean;
  // 돌아왔는데 기억해 둔 닉네임을 다른 참여자가 쓰고 있어 새 랜덤 닉네임을 받았는지
  isNicknameChanged: boolean;
}
