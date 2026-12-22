import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { RoomRepository } from '../repository/room.repository';
import { TimerKey, TimerScheduler } from '../scheduler/timer.scheduler';
import { TIMER_EVENT } from '../constant/timer-event.constant';
import { SseService } from './sse.service';
import { RoomDto } from '../dto/room.dto';
import { AnalyticsEvents } from '../domain/analytics-event';
import { AnalyticsTracker } from './analytics-tracker';

@Injectable()
export class FinishBreakService {
  private readonly logger = new Logger(FinishBreakService.name);

  constructor(
    private readonly roomRepository: RoomRepository,
    private readonly timerScheduler: TimerScheduler,
    private readonly sseService: SseService,
    private readonly clock: Clock,
    private readonly analyticsTracker: AnalyticsTracker,
  ) {}

  finishBreak(roomId: string): void {
    const room = this.roomRepository.findById(roomId);
    // 만료 시점에 방이 사라졌으면 알릴 대상이 없다. 방을 삭제할 때 세션 타이머를 취소하므로 보통은 여기 오지 않는다
    if (!room) {
      return;
    }

    // 바퀴가 넘어가기 전 회차를 먼저 읽어 둔다
    const finishedCycle = room.currentCycle;
    const runSummary = room.finishBreak();
    this.roomRepository.save(room);

    // 마지막 회차 휴식이 끝나 대기 상태가 되면 다음 단계가 없다
    if (room.isRunning()) {
      this.timerScheduler.register(
        TimerKey.session(roomId),
        TIMER_EVENT.FOCUS_TIMEOUT,
        { roomId },
        room.remainingSecondsInPhase(this.clock.now()),
      );
    }
    this.sseService.emit(roomId, {
      type: 'room_state',
      data: RoomDto.fromEntity(room),
    });

    if (runSummary) {
      this.analyticsTracker.track(
        AnalyticsEvents.timerRunEnded(room, runSummary),
      );
    }

    const participantIds = [...room.participants.keys()].join(',');
    this.logger.log(
      `휴식을 마쳤습니다. roomId=${roomId}, cycle=${finishedCycle}, totalCycle=${room.timer.totalCycle}, participantIds=${participantIds}`,
    );
    if (room.isRunning()) {
      this.logger.log(
        `집중을 시작했습니다. roomId=${roomId}, cycle=${room.currentCycle}, focusSec=${room.timer.focusTimeSec}`,
      );
    }
  }
}
