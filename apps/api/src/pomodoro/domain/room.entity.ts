import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  ANALYTICS_TIMER_STATUS,
  ROOM_MODE,
  RUN_END_REASON,
  TIMER_USE_TRIGGER,
  WEARABLES,
  type AnalyticsTimerStatus,
  type RoomMode,
  type RunEndReason,
  type TimerUseTrigger,
  type Wearable,
} from '@pomodoro/shared';
import { ChatMessage } from './chat-message.entity';
import { ChatMessages, type SendChatMessageResult } from './chat-messages';
import { LeftParticipants } from './left-participants';
import { Participant } from './participant.entity';
import { RandomNickname } from './random-nickname';
import { Stay } from './stay';
import { Timer } from './timer.entity';
import { TimerRun, type TimerRunSummary } from './timer-run';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

export interface EnterResult {
  participant: Participant;
  isRestored: boolean;
  isNicknameChanged: boolean;
  // 퇴장했다 돌아온 입장일 때 퇴장 뒤 지난 초
  secondsSinceLeft?: number;
}

export interface LeaveResult {
  participant: Participant;
  mode: RoomMode;
  cycle: number;
  timerStatus: AnalyticsTimerStatus;
}

export interface TimerUse {
  participant: Participant;
  trigger: TimerUseTrigger;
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
    // 대기에서 시작해 아직 끝나지 않은 타이머 진행 기록(분석용)
    private _timerRun?: TimerRun,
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
    timerRun?: TimerRun;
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
      props.timerRun,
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
    deviceId: string | null = null,
  ): EnterResult {
    this.validateCapacity();

    const leftParticipant = this._leftParticipants.take(participantId);
    if (leftParticipant) {
      return this.rejoin(leftParticipant, now, deviceId, pickIndex);
    }

    const nickname = this.pickRandomNickname(pickIndex);
    const participant = Participant.create(
      participantId,
      nickname,
      now.toISOString(),
      this.newStay(now, deviceId),
    );
    this.join(participant);
    return { participant, isRestored: false, isNicknameChanged: false };
  }

  // 나가 있는 동안 누가 직접 그 닉네임으로 바꿨으면 새 랜덤 닉네임을 준다. 다시 정하라고 하지 않는다
  private rejoin(
    participant: Participant,
    now: Date,
    deviceId: string | null,
    pickIndex: (bound: number) => number,
  ): EnterResult {
    const isNicknameChanged = this.hasNickname(participant.nickname);
    if (isNicknameChanged) {
      participant.changeNickname(this.pickRandomNickname(pickIndex));
    }
    const secondsSinceLeft = participant.secondsSinceLeft(now);
    participant.startStay(this.newStay(now, deviceId));
    this.join(participant);
    return {
      participant,
      isRestored: true,
      isNicknameChanged,
      secondsSinceLeft,
    };
  }

  private newStay(now: Date, deviceId: string | null): Stay {
    return Stay.create({
      deviceId,
      enteredAt: now,
      isTimerFlowing: this._timer.status === 'RUNNING',
    });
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
    this.observeParticipantCount();
  }

  // 참여 중이 아닌 ID의 퇴장(이미 기억 중인 참여자의 늦은 퇴장 등)은 아무것도 바꾸지 않고 undefined를 돌려준다
  leave(participantId: string, now: Date): LeaveResult | undefined {
    const participant = this._participants.get(participantId);
    if (!participant) {
      return undefined;
    }
    this._participants.delete(participantId);
    participant.leave(now);
    this._leftParticipants.remember(participant);
    if (this.isEmpty()) {
      this._emptiedAt = now;
    }
    return {
      participant,
      mode: this._mode,
      cycle: this._currentCycle,
      timerStatus: this.analyticsTimerStatus(),
    };
  }

  // 서로 다른 기기 ID 수. 기기 ID가 없으면 참여자 ID로 센다.
  // 24시간마다 바뀌는 참여자 ID 때문에 같은 사람이 둘로 세어지지 않게 한다
  participantCount(): number {
    return new Set(
      [...this._participants.values()].map((participant) =>
        participant.stay.deviceId
          ? `device:${participant.stay.deviceId}`
          : `participant:${participant.id}`,
      ),
    ).size;
  }

  analyticsTimerStatus(): AnalyticsTimerStatus {
    switch (this._timer.status) {
      case 'RUNNING':
        return ANALYTICS_TIMER_STATUS.RUNNING;
      case 'PAUSED':
        return ANALYTICS_TIMER_STATUS.PAUSED;
      default:
        return ANALYTICS_TIMER_STATUS.IDLE;
    }
  }

  // 대기가 아닌 동안 인원이 바뀌면 진행 기록과 입장 상태의 최대 인원을 갱신한다
  private observeParticipantCount(): void {
    if (!this.isRunning()) {
      return;
    }
    const count = this.participantCount();
    this._timerRun?.observeParticipantCount(count);
    this._participants.forEach((participant) => {
      participant.stay.observeParticipantCount(count);
      this._timerRun?.observeParticipant(
        participant.id,
        participant.stay.deviceId,
      );
    });
  }

  private startFlowingAll(now: Date): void {
    this._participants.forEach((participant) =>
      participant.stay.startFlowing(now),
    );
  }

  private stopFlowingAll(now: Date): void {
    this._participants.forEach((participant) =>
      participant.stay.stopFlowing(now),
    );
  }

  // 연결 중인 참여자(행동한 사람은 항상) 중 이번 입장에서 처음인 사람만 타이머 사용으로 센다
  private useTimer(
    actorId: string,
    isConnected: (participantId: string) => boolean,
    triggerOf: (participantId: string) => TimerUseTrigger,
  ): TimerUse[] {
    return [...this._participants.values()].flatMap((participant) =>
      (participant.id === actorId || isConnected(participant.id)) &&
      participant.stay.useTimer()
        ? [{ participant, trigger: triggerOf(participant.id) }]
        : [],
    );
  }

  // SSE가 연결될 때. 타이머가 흐르는 중이고 이번 입장에서 아직 안 셌으면 진행 중 입장으로 센다
  useTimerOnConnect(participantId: string): TimerUse | undefined {
    const participant = this._participants.get(participantId);
    if (
      !participant ||
      this._timer.status !== 'RUNNING' ||
      !participant.stay.useTimer()
    ) {
      return undefined;
    }
    return { participant, trigger: TIMER_USE_TRIGGER.JOINED_RUNNING };
  }

  // 진행 기록이 있으면 끝내고 요약을 돌려준다
  private endRun(
    reason: RunEndReason,
    reachedCycle: number,
    endedAt: Date,
  ): TimerRunSummary | undefined {
    const run = this._timerRun;
    this._timerRun = undefined;
    return run?.end({
      reason,
      reachedCycle,
      endedAt,
      participantCountAtEnd: this.participantCount(),
      focusMinutes: this._timer.focusTimeSec / SECONDS_PER_MINUTE,
      breakMinutes: this._timer.breakTimeSec / SECONDS_PER_MINUTE,
    });
  }

  // 방이 삭제될 때. 대기 방이면 undefined. 진행 시간은 빈 방이 된 시각까지로 센다
  endRunOnDeletion(): TimerRunSummary | undefined {
    if (!this._emptiedAt) {
      return undefined;
    }
    return this.endRun(
      RUN_END_REASON.ROOM_EMPTIED,
      this._currentCycle,
      this._emptiedAt,
    );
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

  startPomodoro(
    participantId: string,
    now: Date,
    isConnected: (participantId: string) => boolean,
  ): TimerUse[] {
    const starter = this.getParticipant(participantId);
    if (this.isRunning()) {
      throw new ConflictException('이미 진행 중인 뽀모도로입니다.');
    }

    this._mode = ROOM_MODE.FOCUS;
    this._currentCycle = 1;
    this._timer = this._timer.startFocus(now);
    this._timerRun = TimerRun.create({
      startedAt: now,
      starterId: starter.id,
      starterDeviceId: starter.stay.deviceId,
      participantCount: this.participantCount(),
    });
    this.startFlowingAll(now);
    this.observeParticipantCount();
    return this.useTimer(participantId, isConnected, (id) =>
      id === participantId
        ? TIMER_USE_TRIGGER.STARTED_SELF
        : TIMER_USE_TRIGGER.STARTED_BY_OTHER,
    );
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
    this.stopFlowingAll(now);
  }

  // 모드와 회차는 그대로 두고 타이머만 다시 흐르게 한다
  resumePomodoro(
    participantId: string,
    now: Date,
    isConnected: (participantId: string) => boolean,
  ): TimerUse[] {
    this.validateParticipant(participantId);
    this._timer = this._timer.resume(now);
    this.startFlowingAll(now);
    return this.useTimer(
      participantId,
      isConnected,
      () => TIMER_USE_TRIGGER.RESUMED,
    );
  }

  // 흘러간 시간과 회차를 처음으로 돌려 대기 상태로 만든다. 시간 설정과 참여자의 토마토 단계는 그대로다.
  // 끝나는 순간에 와도 거부하지 않는다. 예약된 전환은 서비스가 취소한다
  // 리셋 직전 회차를 담은 진행 요약을 돌려준다(진행 기록이 없으면 undefined)
  resetPomodoro(participantId: string, now: Date): TimerRunSummary | undefined {
    this.validateParticipant(participantId);
    if (this.isIdle()) {
      throw new ConflictException('대기 중에는 초기화할 수 없습니다.');
    }

    const summary = this.endRun(RUN_END_REASON.RESET, this._currentCycle, now);
    this.stopFlowingAll(now);
    this._mode = ROOM_MODE.IDLE;
    this._currentCycle = 0;
    this._timer = this._timer.reset();
    return summary;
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
  // 마지막 회차 휴식이 끝나면 완주 요약을 돌려준다
  finishBreak(): TimerRunSummary | undefined {
    if (this._mode !== ROOM_MODE.BREAK) {
      throw new ConflictException('휴식 중인 방이 아닙니다.');
    }

    this._participants.forEach((participant) => participant.completeCycle());
    this._leftParticipants.completeCycle();

    if (this._currentCycle >= this._timer.totalCycle) {
      const completedCycle = this._currentCycle;
      const endedAt =
        this._timer.status === 'RUNNING'
          ? this._timer.scheduledEndAt()
          : undefined;
      if (endedAt) {
        this.stopFlowingAll(endedAt);
      }
      const summary = endedAt
        ? this.endRun(RUN_END_REASON.COMPLETED, completedCycle, endedAt)
        : undefined;
      this._timerRun = undefined;
      this._mode = ROOM_MODE.IDLE;
      this._currentCycle = 0;
      this._timer = this._timer.reset();
      return summary;
    }

    const breakEndsAt = this._timer.scheduledEndAt();
    this._mode = ROOM_MODE.FOCUS;
    this._currentCycle += 1;
    this._timer = this._timer.startFocus(breakEndsAt);
    return undefined;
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
