import type { EnterRoomByInviteCodeRequest } from '@pomodoro/shared';
import { IsOptional, IsString, IsUUID } from 'class-validator';

export class EnterRoomByInviteCodeDto implements EnterRoomByInviteCodeRequest {
  @IsString()
  inviteCode: string;

  // web이 만든 UUID. 긴 문자열로 메모리를 쓰지 못하게 한다
  @IsOptional()
  @IsUUID()
  deviceId?: string;
}
