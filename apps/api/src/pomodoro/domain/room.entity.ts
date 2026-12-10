import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  ROOM_MODE,
  WEARABLES,
  type RoomMode,
  type Wearable,
} from '@pomodoro/shared';
import { ChatMessage } from './chat-message.entity';
import { ChatMessages, type SendChatMessageResult } from './chat-messages';
import { LeftParticipants } from './left-participants';
import { Participant } from './participant.entity';
import { RandomNickname } from './random-nickname';
import { Timer } from './timer.entity';

const MS_PER_SECOND = 1000;

export interface EnterResult {
  participant: Participant;
  isRestored: boolean;
  isNicknameChanged: boolean;
}

export class Room {
  private constructor(
    public readonly roomId: string,
    private _participants: Map<string, Participant>,
    private _capacity: number,
    private _timer: Timer,
    private _mode: RoomMode,
    private _currentCycle: number,
    private readonly _chatMessages: ChatMessages,
    // 퇴장한 참여자. 참여 중 목록과 따로 두어 정원·빈 방·참여자 목록·이전 방 찾기는 참여 중 목록만 본다
    private readonly _leftParticipants: LeftParticipants,
    // 퇴장으로 빈 방이 된 시각. 방을 만들 때는 두지 않아 입장한 적 없는 방과 구분된다
    private _emptiedAt?: Date,
  ) {}

  static create(roomId: string): Room {
    const mode = ROOM_MODE.IDLE;
    const timer = Timer.create();
    const capacity = 4;
    const participants = new Map<string, Participant>();
    const currentCycle = 0;
    const chatMessages = ChatMessages.create();

    return new Room(
      roomId,
      participants,
      capacity,
      timer,
      mode,
      currentCycle,
      chatMessages,
      LeftParticipants.create(),
    );
  }

  // 검증하지 않는다. repository 매퍼와 테스트 given에서만 호출한다
  static restore(props: {
    roomId: string;
    participants: Participant[];
    capacity: number;
    timer: Timer;
    mode: RoomMode;
    currentCycle: number;
    // 채팅을 다루지 않는 테스트를 위해 생략하면 빈 목록으로 둔다
    chatMessages?: ChatMessages;
    // 생략하면 빈 목록으로 둔다
    leftParticipants?: Participant[];
    emptiedAt?: Date;
  }): Room {
    return new Room(
      props.roomId,
      new Map(
        props.participants.map((participant) => [participant.id, participant]),
      ),
      props.capacity,
      props.timer,
      props.mode,
      props.currentCycle,
      props.chatMessages ?? ChatMessages.create(),
      LeftParticipants.restore(props.leftParticipants ?? []),
      props.emptiedAt,
    );
  }

  private validateCapacity(): void {
    if (this._participants.size >= this._capacity) {
      throw new BadRequestException('방의 정원이 모두 찼습니다.');
    }
  }

  hasNickname(targetNickname: string, excludeParticipantId?: string): boolean {
    return [...this._participants.values()].some(
      (participant) =>
        participant.id !== excludeParticipantId &&
        participant.nickname === targetNickname,
    );
  }

  changeNickname(participantId: string, nickname: string): void {
    const participant = this._participants.get(participantId);
    if (!participant) {
      throw new NotFoundException('방에 존재하지 않는 참가자입니다.');
    }

    if (this.hasNickname(nickname, participantId)) {
      throw new BadRequestException('이미 사용 중인 닉네임입니다.');
    }

    participant.changeNickname(nickname);
  }

  changeStatusMessage(participantId: string, statusMessage: string): void {
    const participant = this._participants.get(participantId);
    if (!participant) {
      throw new NotFoundException('방에 존재하지 않는 참가자입니다.');
    }

    participant.changeStatusMessage(statusMessage);
  }

  // 입던 옷을 뺀 나머지 중에서 뽑아, 열 때마다 옷이 바뀐다.
  // pickIndex는 0 이상 bound 미만의 정수를 돌려준다. 난수는 서비스가 주입한다
  openGiftBox(
    participantId: string,
    pickIndex: (bound: number) => number,
  ): Wearable {
    const participant = this.getParticipant(participantId);
    const candidates = WEARABLES.filter(
      (wearable) => wearable !== participant.wearable,
    );
    const wearable = candidates[pickIndex(candidates.length)];
    participant.wear(wearable);
    return wearable;
  }

  // 참여 중이 아닌 참여자를 입장시킨다. 참여 중인 사람이 다시 부르는 경우는 서비스가 먼저 거른다.
  // 기억해 둔 참여자면 되살리고, 아니면 새 참여자를 만든다.
  // 정원은 기억에서 꺼내기 전에 검사해, 거절돼도 기억이 남는다
  enter(
    participantId: string,
    now: Date,
    pickIndex: (bound: number) => number,
  ): EnterResult {
    this.validateCapacity();

    const leftParticipant = this._leftParticipants.take(participantId);
    if (leftParticipant) {
      return this.rejoin(leftParticipant, pickIndex);
    }

    const nickname = this.pickRandomNickname(pickIndex);
    const participant = Participant.create(
      participantId,
      nickname,
      now.toISOString(),
    );
    this.join(participant);
    return { participant, isRestored: false, isNicknameChanged: false };
  }

  // 나가 있는 동안 누가 직접 그 닉네임으로 바꿨으면 새 랜덤 닉네임을 준다. 다시 정하라고 하지 않는다
  private rejoin(
    participant: Participant,
    pickIndex: (bound: number) => number,
  ): EnterResult {
    const isNicknameChanged = this.hasNickname(participant.nickname);
    if (isNicknameChanged) {
      participant.changeNickname(this.pickRandomNickname(pickIndex));
    }
    this.join(participant);
    return { participant, isRestored: true, isNicknameChanged };
  }

  private pickRandomNickname(pickIndex: (bound: number) => number): string {
    return RandomNickname.pick(
      pickIndex,
      (nickname) => this.hasNickname(nickname),
      (nickname) => this._leftParticipants.hasNickname(nickname),
    );
  }

  // 서비스는 enter를 쓴다. 규칙 이전 테스트의 given이 이 메서드를 쓴다
  join(participant: Participant): void {
    this.validateCapacity();
    this._participants.set(participant.id, participant);
    this._emptiedAt = undefined;
  }

  // 참여 중이 아닌 ID의 퇴장(이미 기억 중인 참여자의 늦은 퇴장 등)은 아무것도 바꾸지 않는다
  leave(participantId: string, now: Date): void {
    const participant = this._participants.get(participantId);
    if (!participant) {
      return;
    }
    this._participants.delete(participantId);
    this._leftParticipants.remember(participant);
    if (this.isEmpty()) {
      this._emptiedAt = now;
    }
  }

  // 퇴장으로 빈 방이 된 뒤 지난 시간. 그런 상태가 아니면 undefined
  secondsSinceEmptied(now: Date): number | undefined {
    if (!this._emptiedAt) {
      return undefined;
    }
    return (now.getTime() - this._emptiedAt.getTime()) / MS_PER_SECOND;
  }

  wasEmptiedByLeaving(): boolean {
    return this._emptiedAt !== undefined;
  }

  validateParticipant(participantId: string): void {
    if (!this._participants.has(participantId)) {
      throw new NotFoundException('방에 존재하지 않는 참가자입니다.');
    }
  }

  // 보낸 당시 닉네임을 메시지에 복사해 두므로, 이후 닉네임을 바꾸거나 퇴장해도 그대로 남는다
  sendChatMessage(
    participantId: string,
    props: { clientMessageId: string; content: string; sentAt: string },
  ): SendChatMessageResult {
    const sender = this.getParticipant(participantId);
    return this._chatMessages.send({
      senderId: sender.id,
      nickname: sender.nickname,
      ...props,
    });
  }

  // 참여자가 입장한 뒤의 메시지. 연결이 열릴 때 그 연결에 chat_history로 보낸다
  chatMessagesSinceJoined(participantId: string): ChatMessage[] {
    const participant = this.getParticipant(participantId);
    return this._chatMessages.messagesSince(participant.joinedAt);
  }

  private getParticipant(participantId: string): Participant {
    const participant = this._participants.get(participantId);
    if (!participant) {
      throw new NotFoundException('방에 존재하지 않는 참가자입니다.');
    }
    return participant;
  }

  // 대기 상태가 아니면(진행 중·일시정지 중) 거부한다. 일시정지 중에도 mode는 FOCUS/BREAK다
  private validateIdle(): void {
    if (!this.isIdle()) {
      throw new ConflictException('대기 중에만 시간을 바꿀 수 있습니다.');
    }
  }

  startPomodoro(participantId: string, now: Date): void {
    this.validateParticipant(participantId);
    if (this.isRunning()) {
      throw new ConflictException('이미 진행 중인 뽀모도로입니다.');
    }

    this._mode = ROOM_MODE.FOCUS;
    this._currentCycle = 1;
    this._timer = this._timer.startFocus(now);
  }

  // 시간은 대기 상태에서만 바꿀 수 있다
  changeTimerDuration(
    participantId: string,
    focusMinutes: number,
    breakMinutes: number,
  ): void {
    this.validateParticipant(participantId);
    this.validateIdle();
    this._timer = this._timer.changeDuration(focusMinutes, breakMinutes);
  }

  // 모드와 회차는 그대로 두고 타이머만 멈춘다
  pausePomodoro(participantId: string, now: Date): void {
    this.validateParticipant(participantId);
    this._timer = this._timer.pause(now);
  }

  // 모드와 회차는 그대로 두고 타이머만 다시 흐르게 한다
  resumePomodoro(participantId: string, now: Date): void {
    this.validateParticipant(participantId);
    this._timer = this._timer.resume(now);
  }

  // 흘러간 시간과 회차를 처음으로 돌려 대기 상태로 만든다. 시간 설정과 참여자의 토마토 단계는 그대로다.
  // 끝나는 순간에 와도 거부하지 않는다. 예약된 전환은 서비스가 취소한다
  resetPomodoro(participantId: string): void {
    this.validateParticipant(participantId);
    if (this.isIdle()) {
      throw new ConflictException('대기 중에는 초기화할 수 없습니다.');
    }

    this._mode = ROOM_MODE.IDLE;
    this._currentCycle = 0;
    this._timer = this._timer.reset();
  }

  // 휴식은 집중이 실제로 처리된 시각이 아니라 끝나기로 예정된 시각에 시작한다
  finishFocus(): void {
    if (this._mode !== ROOM_MODE.FOCUS) {
      throw new ConflictException('집중 중인 방이 아닙니다.');
    }

    const focusEndsAt = this._timer.scheduledEndAt();
    this._mode = ROOM_MODE.BREAK;
    this._timer = this._timer.startBreak(focusEndsAt);
  }

  // 휴식이 끝나면 참여 중인 참여자와 기억된 참여자 모두 한 바퀴를 마친다.
  // 마지막 회차 휴식이 끝나면 대기 상태로, 그 전이면 다음 회차 집중으로 넘어간다
  finishBreak(): void {
    if (this._mode !== ROOM_MODE.BREAK) {
      throw new ConflictException('휴식 중인 방이 아닙니다.');
    }

    this._participants.forEach((participant) => participant.completeCycle());
    this._leftParticipants.completeCycle();

    if (this._currentCycle >= this._timer.totalCycle) {
      this._mode = ROOM_MODE.IDLE;
      this._currentCycle = 0;
      this._timer = this._timer.reset();
      return;
    }

    const breakEndsAt = this._timer.scheduledEndAt();
    this._mode = ROOM_MODE.FOCUS;
    this._currentCycle += 1;
    this._timer = this._timer.startFocus(breakEndsAt);
  }

  // 퇴장해 기억 중인 참여자인지. 읽기 전용
  hasLeftParticipant(participantId: string): boolean {
    return this._leftParticipants.has(participantId);
  }

  isEmpty(): boolean {
    return this._participants.size === 0;
  }

  isIdle(): boolean {
    return this._mode === ROOM_MODE.IDLE;
  }

  isRunning(): boolean {
    return this._mode !== ROOM_MODE.IDLE;
  }

  // 현재 단계 종료 예정 시각까지 남은 초. 이미 지났으면 0
  remainingSecondsInPhase(now: Date): number {
    const remainingMs = this._timer.scheduledEndAt().getTime() - now.getTime();
    return Math.max(0, remainingMs / MS_PER_SECOND);
  }

  get participants(): Map<string, Participant> {
    return this._participants;
  }

  get timer(): Timer {
    return this._timer;
  }

  get mode(): RoomMode {
    return this._mode;
  }

  get currentCycle(): number {
    return this._currentCycle;
  }
}
