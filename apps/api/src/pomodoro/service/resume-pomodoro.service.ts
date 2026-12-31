import { Injectable, Logger } from '@nestjs/common';
import { ROOM_MODE } from '@pomodoro/shared';
import { Clock } from '../../common/clock/clock';
import { RoomQueryService } from './room-query.service';
import { RoomRepository } from '../repository/room.repository';
import { TimerKey, TimerScheduler } from '../scheduler/timer.scheduler';
import { TIMER_EVENT } from '../constant/timer-event.constant';
import { SseService } from './sse.service';
import { RoomDto } from '../dto/room.dto';
import { AnalyticsEvents } from '../domain/analytics-event';
import { AnalyticsTracker } from './analytics-tracker';
import { RoomPresenceTracker } from './room-presence.tracker';

@Injectable()
export class ResumePomodoroService {
  private readonly logger = new Logger(ResumePomodoroService.name);

  constructor(
    private readonly roomQueryService: RoomQueryService,
    private readonly roomRepository: RoomRepository,
    private readonly timerScheduler: TimerScheduler,
    private readonly sseService: SseService,
    private readonly clock: Clock,
    private readonly roomPresenceTracker: RoomPresenceTracker,
    private readonly analyticsTracker: AnalyticsTracker,
  ) {}

  // 동시 재개 요청 중 두 번째가 409가 되도록 await 없이 처리한다
  resumePomodoro(roomId: string, participantId: string): void {
    const now = this.clock.now();
    const room = this.roomQueryService.findExistingRoom(roomId);

    const timerUses = room.resumePomodoro(participantId, now, (id) =>
      this.roomPresenceTracker.isConnected(roomId, id),
    );
    this.roomRepository.save(room);

    // 멈췄던 단계가 끝날 때의 이벤트를 다시 건다
    const timeoutEvent =
      room.mode === ROOM_MODE.FOCUS
        ? TIMER_EVENT.FOCUS_TIMEOUT
        : TIMER_EVENT.BREAK_TIMEOUT;
    this.timerScheduler.register(
      TimerKey.session(roomId),
      timeoutEvent,
      { roomId },
      room.remainingSecondsInPhase(now),
    );
    this.sseService.emit(roomId, {
      type: 'room_state',
      data: RoomDto.fromEntity(room),
    });
    timerUses.forEach((timerUse) =>
      this.analyticsTracker.track(
        AnalyticsEvents.timerUseStarted(room, timerUse, now),
      ),
    );
    this.logger.log(
      `재개했습니다. roomId=${roomId}, participantId=${participantId}, mode=${room.mode}, cycle=${room.currentCycle}`,
    );
  }
}
