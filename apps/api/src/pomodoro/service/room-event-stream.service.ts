import {
  Injectable,
  Logger,
  MessageEvent,
  NotFoundException,
} from '@nestjs/common';
import { Observable, defer, finalize, merge, of } from 'rxjs';
import type { SseEventPayload } from '@pomodoro/shared';
import { Clock } from '../../common/clock/clock';
import { SseService } from './sse.service';
import { RoomPresenceTracker } from './room-presence.tracker';
import { RoomQueryService } from './room-query.service';
import { RoomDto } from '../dto/room.dto';
import { ChatHistoryResponse } from '../dto/chat-history-response.dto';
import { RoomRepository } from '../repository/room.repository';
import { AnalyticsEvents } from '../domain/analytics-event';
import { AnalyticsTracker } from './analytics-tracker';

@Injectable()
export class RoomEventStreamService {
  private readonly logger = new Logger(RoomEventStreamService.name);

  constructor(
    private readonly sseService: SseService,
    private readonly roomPresenceTracker: RoomPresenceTracker,
    private readonly roomQueryService: RoomQueryService,
    private readonly clock: Clock,
    private readonly roomRepository: RoomRepository,
    private readonly analyticsTracker: AnalyticsTracker,
  ) {}

  streamEvents(
    roomId: string,
    participantId: string,
  ): Observable<MessageEvent> {
    const room = this.roomQueryService.findExistingRoom(roomId);

    if (!room.participants.has(participantId)) {
      throw new NotFoundException('참가자를 찾을 수 없습니다.');
    }

    return defer(() => {
      const connectedAt = this.clock.now();
      const roomStateEvent: SseEventPayload = {
        type: 'room_state',
        data: RoomDto.fromEntity(room),
      };

      const connection = this.roomPresenceTracker.connectParticipant(
        roomId,
        participantId,
      );
      if (connection.isFirstConnection) {
        this.sseService.emit(roomId, roomStateEvent);
      }

      // 타이머가 흐르는 방에 연결되면 이번 입장의 타이머 사용으로 센다
      const timerUse = room.useTimerOnConnect(participantId);
      if (timerUse) {
        this.roomRepository.save(room);
        this.analyticsTracker.track(
          AnalyticsEvents.timerUseStarted(room, timerUse, connectedAt),
        );
      }

      const chatHistoryEvent: SseEventPayload = {
        type: 'chat_history',
        data: ChatHistoryResponse.from(
          room.chatMessagesSinceJoined(participantId),
        ),
      };

      // 두 스냅샷과 구독이 한 번에 동기로 이어져, 그 사이에 저장된 메시지를 놓치거나 두 번 받지 않는다
      // finalize가 connection을 읽을 수 있게 defer 안쪽 Observable에 붙인다
      return merge(
        of(
          this.sseService.createOwnSnapshotEvent(roomStateEvent),
          this.sseService.createOwnSnapshotEvent(chatHistoryEvent),
        ),
        this.sseService.subscribe(roomId),
        this.sseService.heartbeats(),
      ).pipe(
        finalize(() => {
          this.roomPresenceTracker.disconnectParticipant(
            roomId,
            participantId,
            connection.connectionId,
          );
          const connectedMs =
            this.clock.now().getTime() - connectedAt.getTime();
          this.logger.log(
            `SSE 연결이 끊겼습니다. roomId=${roomId}, participantId=${participantId}, connectionId=${connection.connectionId}, connectedMs=${connectedMs}`,
          );
        }),
      );
    });
  }
}
