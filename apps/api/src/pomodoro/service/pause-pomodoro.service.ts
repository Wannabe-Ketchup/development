import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { RoomQueryService } from './room-query.service';
import { RoomRepository } from '../repository/room.repository';
import { TimerKey, TimerScheduler } from '../scheduler/timer.scheduler';
import { SseService } from './sse.service';
import { RoomDto } from '../dto/room.dto';
import { AnalyticsEvents } from '../domain/analytics-event';
import { AnalyticsTracker } from './analytics-tracker';

@Injectable()
export class PausePomodoroService {
  private readonly logger = new Logger(PausePomodoroService.name);

  constructor(
    private readonly roomQueryService: RoomQueryService,
    private readonly roomRepository: RoomRepository,
    private readonly timerScheduler: TimerScheduler,
    private readonly sseService: SseService,
    private readonly clock: Clock,
    private readonly analyticsTracker: AnalyticsTracker,
  ) {}

  // 동시 일시정지 요청 중 두 번째가 409가 되도록 await 없이 처리한다
  pausePomodoro(roomId: string, participantId: string): void {
    const room = this.roomQueryService.findExistingRoom(roomId);

    const now = this.clock.now();
    room.pausePomodoro(participantId, now);
    this.roomRepository.save(room);

    this.timerScheduler.cancel(TimerKey.session(roomId));
    this.sseService.emit(roomId, {
      type: 'room_state',
      data: RoomDto.fromEntity(room),
    });
    this.analyticsTracker.track(
      AnalyticsEvents.timerPaused(room, participantId, now),
    );
    this.logger.log(
      `일시정지했습니다. roomId=${roomId}, participantId=${participantId}, mode=${room.mode}, cycle=${room.currentCycle}`,
    );
  }
}
