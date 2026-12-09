import { Participant } from './participant.entity';

// 퇴장한 참여자를 방이 삭제될 때까지 기억한다(#274). 앱 전환·로그인 전까지의 임시 기능이다.
// 걷어 낼 때: 이 파일, Room의 _leftParticipants와 그 사용처(enter·leave·finishBreak·restore·hasLeftParticipant),
// JoinRoomResponse의 isRestored·isNicknameChanged, empty_room_return_seconds의 restored 라벨
export class LeftParticipants {
  private constructor(
    private readonly _participants: Map<string, Participant>,
  ) {}

  static create(): LeftParticipants {
    return new LeftParticipants(new Map());
  }

  // 검증하지 않는다. repository 매퍼와 테스트 given에서만 호출한다
  static restore(participants: Participant[]): LeftParticipants {
    return new LeftParticipants(
      new Map(participants.map((participant) => [participant.id, participant])),
    );
  }

  remember(participant: Participant): void {
    this._participants.set(participant.id, participant);
  }

  // 꺼내면 기억에서 지운다. 없으면 undefined
  take(participantId: string): Participant | undefined {
    const participant = this._participants.get(participantId);
    this._participants.delete(participantId);
    return participant;
  }

  has(participantId: string): boolean {
    return this._participants.has(participantId);
  }

  hasNickname(nickname: string): boolean {
    return [...this._participants.values()].some(
      (participant) => participant.nickname === nickname,
    );
  }

  // 방의 휴식이 끝날 때 Room이 호출한다
  completeCycle(): void {
    this._participants.forEach((participant) => participant.completeCycle());
  }
}
