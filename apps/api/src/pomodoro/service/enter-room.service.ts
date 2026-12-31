import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { Random } from '../../common/random/random';
import { MetricsService } from '../../metrics/metrics.service';
import { RoomRepository } from '../repository/room.repository';
import { RoomQueryService } from './room-query.service';
import { RoomPresenceTracker } from './room-presence.tracker';
import { TimerKey, TimerScheduler } from '../scheduler/timer.scheduler';
import type { EntryPath, JoinRoomResponse } from '@pomodoro/shared';
import { RoomDto } from '../dto/room.dto';
import { AnalyticsEvents } from '../domain/analytics-event';
import { AnalyticsTracker } from './analytics-tracker';

export interface RoomEntry {
  entryPath: EntryPath;
  deviceId: string | null;
}

@Injectable()
export class EnterRoomService {
  private readonly logger = new Logger(EnterRoomService.name);

  constructor(
    private readonly roomQueryService: RoomQueryService,
    private readonly roomRepository: RoomRepository,
    private readonly roomPresenceTracker: RoomPresenceTracker,
    private readonly timerScheduler: TimerScheduler,
    private readonly clock: Clock,
    private readonly random: Random,
    private readonly metricsService: MetricsService,
    private readonly analyticsTracker: AnalyticsTracker,
  ) {}

  // roomId: 방 링크의 방 ID. 초대코드 입장은 EnterRoomByInviteCodeService가 roomId로 바꿔 넘긴다
  // participantId는 로그인 세션의 값이다. 같은 세션이 다시 입장하면 기존 참가자를 돌려준다.
  // entry: 분석용 입장 경로와 기기 ID. 이미 참여 중이면 쓰이지 않는다
  joinRoom(
    roomId: string,
    participantId: string,
    entry: RoomEntry,
  ): JoinRoomResponse {
    const room = this.roomQueryService.findExistingRoom(roomId);

    const existingParticipant = room.participants.get(participantId);
    if (existingParticipant) {
      return {
        participant: {
          id: existingParticipant.id,
          nickname: existingParticipant.nickname,
        },
        room: RoomDto.fromEntity(room),
        isRestored: false,
        isNicknameChanged: false,
      };
    }

    // 한 번에 한 방에만 참여한다. 이전 방은 입장에 성공한 뒤 퇴장시키지만,
    // join 뒤에 찾으면 방금 들어간 이 방이 나오므로 미리 찾는다
    const previousRoom = this.roomRepository.findByParticipantId(participantId);

    // 채팅은 보낸 시각(clock)과 이 시각을 비교해 입장한 뒤 메시지를 고르므로 같은 시계를 쓴다
    const now = this.clock.now();
    // 입장하면 빈 방이 된 시각이 지워지므로 먼저 읽는다
    const secondsSinceEmptied = room.secondsSinceEmptied(now);
    // 되살리기와 새 입장이 아래 저장·삭제 취소·유예 등록·이전 방 퇴장·지표를 똑같이 거친다
    const enterResult = room.enter(
      participantId,
      now,
      (bound) => this.random.nextInt(bound),
      entry.deviceId,
    );
    const { participant, isRestored, isNicknameChanged } = enterResult;

    this.roomRepository.save(room);
    this.timerScheduler.cancel(TimerKey.roomDeletion(roomId));
    this.roomPresenceTracker.registerPendingParticipant(roomId, participant.id);
    if (previousRoom) {
      this.roomPresenceTracker.leaveImmediately(
        previousRoom.roomId,
        participantId,
      );
    }
    if (secondsSinceEmptied !== undefined) {
      this.metricsService.recordEmptyRoomReturn(
        secondsSinceEmptied,
        isRestored,
      );
    }

    this.analyticsTracker.track(
      AnalyticsEvents.roomJoined(room, enterResult, entry.entryPath, now),
    );

    this.logger.log(
      `방에 입장했습니다. roomId=${roomId}, participantId=${participantId}, restored=${isRestored}, participantCount=${room.participants.size}`,
    );
    return {
      participant: { id: participant.id, nickname: participant.nickname },
      room: RoomDto.fromEntity(room),
      isRestored,
      isNicknameChanged,
    };
  }
}
