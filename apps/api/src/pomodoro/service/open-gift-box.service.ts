import { Injectable } from '@nestjs/common';
import type { Wearable } from '@pomodoro/shared';
import { Random } from '../../common/random/random';
import { RoomQueryService } from './room-query.service';
import { RoomRepository } from '../repository/room.repository';
import { SseService } from './sse.service';
import { RoomDto } from '../dto/room.dto';

@Injectable()
export class OpenGiftBoxService {
  constructor(
    private readonly roomQueryService: RoomQueryService,
    private readonly roomRepository: RoomRepository,
    private readonly sseService: SseService,
    private readonly random: Random,
  ) {}

  openGiftBox(roomId: string, participantId: string): Wearable {
    const room = this.roomQueryService.findExistingRoom(roomId);

    const wearable = room.openGiftBox(participantId, (bound) =>
      this.random.nextInt(bound),
    );
    this.roomRepository.save(room);

    this.sseService.emit(roomId, {
      type: 'room_state',
      data: RoomDto.fromEntity(room),
    });
    return wearable;
  }
}
