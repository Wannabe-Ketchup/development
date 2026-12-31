import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PomodoroController } from './controller/pomodoro.controller';
import { PomodoroSseController } from './controller/pomodoro-sse.controller';
import { SseService } from './service/sse.service';
import { EnterRoomService } from './service/enter-room.service';
import { EnterRoomByInviteCodeService } from './service/enter-room-by-invite-code.service';
import { RoomQueryService } from './service/room-query.service';
import { RoomPresenceTracker } from './service/room-presence.tracker';
import { LeaveRoomService } from './service/leave-room.service';
import { RoomEventStreamService } from './service/room-event-stream.service';
import { ChangeNicknameService } from './service/change-nickname.service';
import { ChangeStatusMessageService } from './service/change-status-message.service';
import { OpenGiftBoxService } from './service/open-gift-box.service';
import { SendChatMessageService } from './service/send-chat-message.service';
import { StartPomodoroService } from './service/start-pomodoro.service';
import { ChangeTimerDurationService } from './service/change-timer-duration.service';
import { PausePomodoroService } from './service/pause-pomodoro.service';
import { ResumePomodoroService } from './service/resume-pomodoro.service';
import { ResetPomodoroService } from './service/reset-pomodoro.service';
import { FinishFocusService } from './service/finish-focus.service';
import { FinishBreakService } from './service/finish-break.service';
import { DeleteEmptyRoomService } from './service/delete-empty-room.service';
import { PomodoroTimerListener } from './controller/pomodoro-timer.listener';
import { Clock } from '../common/clock/clock';
import { SystemClock } from '../common/clock/system.clock';
import { RoomRepository } from './repository/room.repository';
import { InMemoryRoomRepository } from './repository/in-memory.room.repository';
import { TimerScheduler } from './scheduler/timer.scheduler';
import { InMemoryTimerScheduler } from './scheduler/in-memory.timer.scheduler';
import { CreateRoomService } from './service/create-room.service';
import { FindInviteCodeService } from './service/find-invite-code.service';
import { InviteCodeRepository } from './repository/invite-code.repository';
import { InMemoryInviteCodeRepository } from './repository/in-memory.invite-code.repository';
import { Random } from '../common/random/random';
import { CryptoRandom } from '../common/random/crypto.random';
import { MetricsModule } from '../metrics/metrics.module';
import { NotificationModule } from '../common/notification/notification.module';
import { AnalyticsTracker } from './service/analytics-tracker';
import { AmplitudeAnalyticsTracker } from './repository/amplitude.analytics-tracker';

@Module({
  imports: [MetricsModule, NotificationModule, ConfigModule],
  controllers: [PomodoroController, PomodoroSseController],
  providers: [
    SseService,
    EnterRoomService,
    EnterRoomByInviteCodeService,
    RoomQueryService,
    RoomPresenceTracker,
    LeaveRoomService,
    RoomEventStreamService,
    ChangeNicknameService,
    CreateRoomService,
    FindInviteCodeService,
    ChangeStatusMessageService,
    OpenGiftBoxService,
    SendChatMessageService,
    StartPomodoroService,
    ChangeTimerDurationService,
    PausePomodoroService,
    ResumePomodoroService,
    ResetPomodoroService,
    FinishFocusService,
    FinishBreakService,
    DeleteEmptyRoomService,
    PomodoroTimerListener,
    { provide: Clock, useClass: SystemClock },
    { provide: RoomRepository, useClass: InMemoryRoomRepository },
    { provide: InviteCodeRepository, useClass: InMemoryInviteCodeRepository },
    { provide: Random, useClass: CryptoRandom },
    { provide: TimerScheduler, useClass: InMemoryTimerScheduler },
    { provide: AnalyticsTracker, useClass: AmplitudeAnalyticsTracker },
  ],
  exports: [SseService],
})
export class PomodoroModule {}
