import { Injectable, Logger } from '@nestjs/common';
import type { LeaveCause } from '@pomodoro/shared';
import { Clock } from '../../common/clock/clock';
import { RoomRepository } from '../repository/room.repository';
import { SseService } from './sse.service';
import { RoomDto } from '../dto/room.dto';
import { TimerKey, TimerScheduler } from '../scheduler/timer.scheduler';
import { TIMER_EVENT } from '../constant/timer-event.constant';
import { EMPTY_ROOM_DELETION_DELAY_SEC } from '../constant/room-deletion.constant';
import { AnalyticsEvents } from '../domain/analytics-event';
import { AnalyticsTracker } from './analytics-tracker';

@Injectable()
export class LeaveRoomService {
  private readonly logger = new Logger(LeaveRoomService.name);

  constructor(
    private readonly roomRepository: RoomRepository,
    private readonly sseService: SseService,
    private readonly timerScheduler: TimerScheduler,
    private readonly clock: Clock,
    private readonly analyticsTracker: AnalyticsTracker,
  ) {}

  // cause: 분석용 퇴장 사유
  leaveRoom(roomId: string, participantId: string, cause: LeaveCause): void {
    const room = this.roomRepository.findById(roomId);
    if (!room) {
      return;
    }

    const now = this.clock.now();
    const leaveResult = room.leave(participantId, now);
    this.roomRepository.save(room);
    this.sseService.emit(roomId, {
      type: 'room_state',
      data: RoomDto.fromEntity(room),
    });

    if (room.isEmpty()) {
      this.timerScheduler.register(
        TimerKey.roomDeletion(roomId),
        TIMER_EVENT.ROOM_DELETION_TIMEOUT,
        { roomId },
        EMPTY_ROOM_DELETION_DELAY_SEC,
      );
    }

    if (leaveResult) {
      this.analyticsTracker.track(
        AnalyticsEvents.roomLeft(room, leaveResult, cause, now),
      );
    }

    this.logger.log(
      `방에서 퇴장했습니다. roomId=${roomId}, participantId=${participantId}, participantCount=${room.participants.size}`,
    );
  }
}
