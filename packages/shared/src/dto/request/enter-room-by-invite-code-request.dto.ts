export interface EnterRoomByInviteCodeRequest {
  inviteCode: string;
  // 분석용 기기 ID(UUID). 없으면 서버 분석 이벤트를 보내지 않는다
  deviceId?: string;
}
