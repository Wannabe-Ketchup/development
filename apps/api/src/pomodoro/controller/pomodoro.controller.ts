import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ParticipantId } from '../../auth/decorator/participant-id.decorator';
import { EnterRoomService } from '../service/enter-room.service';
import { ChangeNicknameService } from '../service/change-nickname.service';
import { ChangeStatusMessageService } from '../service/change-status-message.service';
import { OpenGiftBoxService } from '../service/open-gift-box.service';
import { StartPomodoroService } from '../service/start-pomodoro.service';
import { ChangeTimerDurationService } from '../service/change-timer-duration.service';
import { PausePomodoroService } from '../service/pause-pomodoro.service';
import { ResumePomodoroService } from '../service/resume-pomodoro.service';
import { ResetPomodoroService } from '../service/reset-pomodoro.service';
import type { JoinRoomResponse } from '../dto/join-room-response.dto';
import type { ChangeNicknameRequest } from '../dto/change-nickname-request.dto';
import { CreateRoomService } from '../service/create-room.service';
import { RoomQueryService } from '../service/room-query.service';
import { FindInviteCodeService } from '../service/find-invite-code.service';
import { EnterRoomByInviteCodeService } from '../service/enter-room-by-invite-code.service';
import { EnterRoomByInviteCodeDto } from '../dto/enter-room-by-invite-code-request.dto';
import { EnterRoomDto } from '../dto/enter-room-request.dto';
import { InviteCodeResponse } from '../dto/invite-code-response.dto';
import {
  ENTRY_PATH,
  type CreateRoomResponse,
  type ExistsRoomResponse,
} from '@pomodoro/shared';
import type { ChangeTimerDurationRequest } from '../dto/change-timer-duration-request.dto';
import type { ChangeStatusMessageRequest } from '../dto/change-status-message-request.dto';
import { NotifyDiscord } from '../../common/notification/notify-discord.decorator';
import { RequestValidationPipe } from '../../common/pipe/request-validation.pipe';
import { SendChatMessageService } from '../service/send-chat-message.service';
import { SendChatMessageDto } from '../dto/send-chat-message.dto';
import { SendChatMessageResponse } from '../dto/send-chat-message-response.dto';
import { OpenGiftBoxResponse } from '../dto/open-gift-box-response.dto';

@Controller('pomodoro')
export class PomodoroController {
  constructor(
    private readonly enterRoomService: EnterRoomService,
    private readonly changeNicknameService: ChangeNicknameService,
    private readonly createRoomService: CreateRoomService,
    private readonly roomQueryService: RoomQueryService,
    private readonly changeStatusMessageService: ChangeStatusMessageService,
    private readonly openGiftBoxService: OpenGiftBoxService,
    private readonly startPomodoroService: StartPomodoroService,
    private readonly changeTimerDurationService: ChangeTimerDurationService,
    private readonly pausePomodoroService: PausePomodoroService,
    private readonly resumePomodoroService: ResumePomodoroService,
    private readonly resetPomodoroService: ResetPomodoroService,
    private readonly findInviteCodeService: FindInviteCodeService,
    private readonly enterRoomByInviteCodeService: EnterRoomByInviteCodeService,
    private readonly sendChatMessageService: SendChatMessageService,
  ) {}

  @Get('room/:roomId/exists')
  existsRoom(@Param('roomId') roomId: string): ExistsRoomResponse {
    return { exists: this.roomQueryService.exists(roomId) };
  }

  @Get('room/:roomId/invite-code')
  findInviteCode(
    @Param('roomId') roomId: string,
    @ParticipantId() participantId: string,
  ): InviteCodeResponse {
    return InviteCodeResponse.from(
      this.findInviteCodeService.findInviteCode(roomId, participantId),
    );
  }

  @Post('room/:roomId/participant')
  enterRoom(
    @Param('roomId') roomId: string,
    @ParticipantId() participantId: string,
    @Body(RequestValidationPipe) body: EnterRoomDto,
  ): JoinRoomResponse {
    return this.enterRoomService.joinRoom(roomId, participantId, {
      entryPath: body.entryPath ?? ENTRY_PATH.LINK,
      deviceId: body.deviceId ?? null,
    });
  }

  @Post('room/participant/invite-code')
  enterRoomByInviteCode(
    @Body(RequestValidationPipe) body: EnterRoomByInviteCodeDto,
    @ParticipantId() participantId: string,
  ): JoinRoomResponse {
    return this.enterRoomByInviteCodeService.enterRoomByInviteCode(
      body.inviteCode,
      participantId,
      body.deviceId ?? null,
    );
  }

  @Patch('room/:roomId/participant/nickname')
  @HttpCode(HttpStatus.NO_CONTENT)
  changeNickname(
    @Param('roomId') roomId: string,
    @ParticipantId() participantId: string,
    @Body() body: ChangeNicknameRequest,
  ): void {
    this.changeNicknameService.changeNickname(
      roomId,
      participantId,
      body.nickname,
    );
  }

  @Post('room')
  @NotifyDiscord<CreateRoomResponse>({
    title: '새 뽀모도로 방을 만들었어요!',
    fields: (response) => [{ name: '방 ID', value: response.roomId }],
  })
  createRoom(): CreateRoomResponse {
    return { roomId: this.createRoomService.create() };
  }

  @Patch('room/:roomId/participant/status-message')
  @HttpCode(HttpStatus.NO_CONTENT)
  changeStatusMessage(
    @Param('roomId') roomId: string,
    @ParticipantId() participantId: string,
    @Body() body: ChangeStatusMessageRequest,
  ): void {
    this.changeStatusMessageService.changeStatusMessage(
      roomId,
      participantId,
      body.statusMessage,
    );
  }

  // 누를 때마다 옷을 새로 뽑아 입던 옷을 덮어쓴다
  @Post('room/:roomId/participant/gift-box-open')
  @HttpCode(HttpStatus.OK)
  openGiftBox(
    @Param('roomId') roomId: string,
    @ParticipantId() participantId: string,
  ): OpenGiftBoxResponse {
    const wearable = this.openGiftBoxService.openGiftBox(roomId, participantId);
    return OpenGiftBoxResponse.from(wearable);
  }

  // 재전송이어도 처음 저장된 메시지로 201을 응답한다
  @Post('room/:roomId/chat-message')
  sendChatMessage(
    @Param('roomId') roomId: string,
    @ParticipantId() participantId: string,
    @Body(RequestValidationPipe) body: SendChatMessageDto,
  ): SendChatMessageResponse {
    const message = this.sendChatMessageService.sendChatMessage({
      roomId,
      participantId,
      clientMessageId: body.clientMessageId,
      content: body.content,
    });
    return SendChatMessageResponse.from(message);
  }

  @Put('room/:roomId/participant/timer-duration')
  @HttpCode(HttpStatus.NO_CONTENT)
  changeTimerDuration(
    @Param('roomId') roomId: string,
    @ParticipantId() participantId: string,
    @Body() body: ChangeTimerDurationRequest,
  ): void {
    this.changeTimerDurationService.changeTimerDuration(
      roomId,
      participantId,
      body.focusMinutes,
      body.breakMinutes,
    );
  }

  @Post('room/:roomId/participant/pomodoro-start')
  @HttpCode(HttpStatus.NO_CONTENT)
  startPomodoro(
    @Param('roomId') roomId: string,
    @ParticipantId() participantId: string,
  ): void {
    this.startPomodoroService.startPomodoro(roomId, participantId);
  }

  @Post('room/:roomId/participant/pomodoro-pause')
  @HttpCode(HttpStatus.NO_CONTENT)
  pausePomodoro(
    @Param('roomId') roomId: string,
    @ParticipantId() participantId: string,
  ): void {
    this.pausePomodoroService.pausePomodoro(roomId, participantId);
  }

  @Post('room/:roomId/participant/pomodoro-resume')
  @HttpCode(HttpStatus.NO_CONTENT)
  resumePomodoro(
    @Param('roomId') roomId: string,
    @ParticipantId() participantId: string,
  ): void {
    this.resumePomodoroService.resumePomodoro(roomId, participantId);
  }

  @Post('room/:roomId/participant/pomodoro-reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPomodoro(
    @Param('roomId') roomId: string,
    @ParticipantId() participantId: string,
  ): void {
    this.resetPomodoroService.resetPomodoro(roomId, participantId);
  }
}
