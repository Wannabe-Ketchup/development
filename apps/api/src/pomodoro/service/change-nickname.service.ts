import { Injectable } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { RoomQueryService } from './room-query.service';
import { RoomRepository } from '../repository/room.repository';
import { SseService } from './sse.service';
import { RoomDto } from '../dto/room.dto';
import { AnalyticsEvents } from '../domain/analytics-event';
import { AnalyticsTracker } from './analytics-tracker';

@Injectable()
export class ChangeNicknameService {
  constructor(
    private readonly roomQueryService: RoomQueryService,
    private readonly roomRepository: RoomRepository,
    private readonly sseService: SseService,
    private readonly clock: Clock,
    private readonly analyticsTracker: AnalyticsTracker,
  ) {}

  changeNickname(
    roomId: string,
    participantId: string,
    nickname: string,
  ): void {
    const room = this.roomQueryService.findExistingRoom(roomId);

    room.changeNickname(participantId, nickname);
    this.roomRepository.save(room);

    this.sseService.emit(roomId, {
      type: 'room_state',
      data: RoomDto.fromEntity(room),
    });
    this.analyticsTracker.track(
      AnalyticsEvents.nicknameChanged(room, participantId, this.clock.now()),
    );
  }
}
