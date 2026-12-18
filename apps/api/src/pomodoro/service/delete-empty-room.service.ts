import { Injectable, Logger } from '@nestjs/common';
import { MetricsService } from '../../metrics/metrics.service';
import { InviteCodeRepository } from '../repository/invite-code.repository';
import { RoomRepository } from '../repository/room.repository';
import { TimerKey, TimerScheduler } from '../scheduler/timer.scheduler';
import { AnalyticsEvents } from '../domain/analytics-event';
import { AnalyticsTracker } from './analytics-tracker';

@Injectable()
export class DeleteEmptyRoomService {
  private readonly logger = new Logger(DeleteEmptyRoomService.name);

  constructor(
    private readonly roomRepository: RoomRepository,
    private readonly inviteCodeRepository: InviteCodeRepository,
    private readonly timerScheduler: TimerScheduler,
    private readonly metricsService: MetricsService,
    private readonly analyticsTracker: AnalyticsTracker,
  ) {}

  deleteEmptyRoom(roomId: string): void {
    const room = this.roomRepository.findById(roomId);
    if (!room || !room.isEmpty()) {
      return;
    }

    this.timerScheduler.cancel(TimerKey.session(roomId));
    this.inviteCodeRepository.deleteByRoomId(roomId);
    this.roomRepository.delete(roomId);
    const runSummary = room.endRunOnDeletion();
    if (runSummary) {
      this.analyticsTracker.track(
        AnalyticsEvents.timerRunEnded(room, runSummary),
      );
    }
    const isUsed = room.wasEmptiedByLeaving();
    this.metricsService.recordEmptyRoomDeletion(
      isUsed ? 'used' : 'never_entered',
    );
    this.logger.log(`빈 방을 삭제했습니다. roomId=${roomId}, used=${isUsed}`);
  }
}
