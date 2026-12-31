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
export class ResetPomodoroService {
  private readonly logger = new Logger(ResetPomodoroService.name);

  constructor(
    private readonly roomQueryService: RoomQueryService,
    private readonly roomRepository: RoomRepository,
    private readonly timerScheduler: TimerScheduler,
    private readonly sseService: SseService,
    private readonly clock: Clock,
    private readonly analyticsTracker: AnalyticsTracker,
  ) {}

  // 동시 리셋·시작 요청이 순서대로 처리되도록 await 없이 처리한다.
  // 대기로 돌아가므로 예약된 세션 종료를 반드시 취소하고 다시 예약하지 않는다
  resetPomodoro(roomId: string, participantId: string): void {
    const room = this.roomQueryService.findExistingRoom(roomId);

    // 초기화하면 대기·0회차가 되므로 직전 상태를 먼저 읽어 둔다
    const resetMode = room.mode;
    const resetCycle = room.currentCycle;
    const now = this.clock.now();
    const runSummary = room.resetPomodoro(participantId, now);
    this.roomRepository.save(room);

    this.timerScheduler.cancel(TimerKey.session(roomId));
    // 리셋으로 바뀐 상태는 별도 타입으로 보내 web이 세션 전환 알림을 건너뛰게 한다
    this.sseService.emit(roomId, {
      type: 'pomodoro_reset',
      data: RoomDto.fromEntity(room),
    });
    this.analyticsTracker.track(
      AnalyticsEvents.timerReset(room, participantId, now, {
        cycle: resetCycle,
        mode: resetMode,
      }),
    );
    if (runSummary) {
      this.analyticsTracker.track(
        AnalyticsEvents.timerRunEnded(room, runSummary),
      );
    }
    this.logger.log(
      `초기화했습니다. roomId=${roomId}, participantId=${participantId}, mode=${resetMode}, cycle=${resetCycle}`,
    );
  }
}
