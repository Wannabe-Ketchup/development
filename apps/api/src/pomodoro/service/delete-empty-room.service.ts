import { Injectable, Logger } from '@nestjs/common';
import { MetricsService } from '../../metrics/metrics.service';
import { InviteCodeRepository } from '../repository/invite-code.repository';
import { RoomRepository } from '../repository/room.repository';
import { TimerKey, TimerScheduler } from '../scheduler/timer.scheduler';

@Injectable()
export class DeleteEmptyRoomService {
  private readonly logger = new Logger(DeleteEmptyRoomService.name);

  constructor(
    private readonly roomRepository: RoomRepository,
    private readonly inviteCodeRepository: InviteCodeRepository,
    private readonly timerScheduler: TimerScheduler,
    private readonly metricsService: MetricsService,
  ) {}

  deleteEmptyRoom(roomId: string): void {
    const room = this.roomRepository.findById(roomId);
    if (!room || !room.isEmpty()) {
      return;
    }

    this.timerScheduler.cancel(TimerKey.session(roomId));
    this.inviteCodeRepository.deleteByRoomId(roomId);
    this.roomRepository.delete(roomId);
    const isUsed = room.wasEmptiedByLeaving();
    this.metricsService.recordEmptyRoomDeletion(
      isUsed ? 'used' : 'never_entered',
    );
    this.logger.log(`빈 방을 삭제했습니다. roomId=${roomId}, used=${isUsed}`);
  }
}
