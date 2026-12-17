import {
  ENTRY_PATH,
  type ClientEntryPath,
  type EnterRoomRequest,
} from '@pomodoro/shared';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

export class EnterRoomDto implements EnterRoomRequest {
  @IsOptional()
  @IsIn([ENTRY_PATH.CREATE, ENTRY_PATH.LINK])
  entryPath?: ClientEntryPath;

  // web이 만든 UUID. 긴 문자열로 메모리를 쓰지 못하게 한다
  @IsOptional()
  @IsUUID()
  deviceId?: string;
}
