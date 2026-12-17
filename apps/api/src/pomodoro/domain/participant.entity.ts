import { BadRequestException } from '@nestjs/common';
import {
  getNicknameWeight,
  NICKNAME_ALLOWED_PATTERN,
  NICKNAME_MAX_WEIGHT,
  NICKNAME_MIN_LENGTH,
  STATUS_MESSAGE_MAX_LENGTH,
  type Participant as ParticipantShape,
  type Wearable,
} from '@pomodoro/shared';
import { Stay } from './stay';

const MS_PER_SECOND = 1000;

export class Participant implements ParticipantShape {
  private constructor(
    public readonly id: string,
    private _nickname: string,
    private _statusMessage: string,
    private _completedCycles: number,
    private _joinedAt: string,
    private _wearable: Wearable | null,
    private _stay: Stay,
    // 퇴장한 시각. 퇴장해 기억 중인 참여자만 갖는다
    private _leftAt?: Date,
  ) {}

  // 분석용 입장 상태를 모르는 호출부를 위한 기본값. 기기 ID가 없어 분석 이벤트가 나가지 않는다
  private static emptyStay(joinedAt: string): Stay {
    return Stay.create({
      deviceId: null,
      enteredAt: new Date(joinedAt),
      isTimerFlowing: false,
    });
  }

  // 검증하지 않는다. repository 매퍼와 테스트 given에서만 호출한다
  static restore(props: {
    id: string;
    nickname: string;
    statusMessage: string;
    completedCycles: number;
    joinedAt: string;
    // 생략하면 옷을 입지 않은 상태다
    wearable?: Wearable | null;
    stay?: Stay;
    leftAt?: Date;
  }): Participant {
    return new Participant(
      props.id,
      props.nickname,
      props.statusMessage,
      props.completedCycles,
      props.joinedAt,
      props.wearable ?? null,
      props.stay ?? Participant.emptyStay(props.joinedAt),
      props.leftAt,
    );
  }

  // 복귀 입장에서 Room이 부른다. 입장 한 번의 분석 상태를 새로 시작한다
  startStay(stay: Stay): void {
    this._stay = stay;
    this._leftAt = undefined;
  }

  // 퇴장 시각을 적고 이번 입장의 타이머 누적을 닫는다
  leave(now: Date): void {
    this._leftAt = now;
    this._stay.stopFlowing(now);
  }

  secondsSinceLeft(now: Date): number | undefined {
    return this._leftAt
      ? (now.getTime() - this._leftAt.getTime()) / MS_PER_SECOND
      : undefined;
  }

  // 방의 휴식이 끝날 때 Room이 호출한다
  completeCycle(): void {
    this._completedCycles += 1;
  }

  private static validateNickname(nickname: string): void {
    if (nickname.length < NICKNAME_MIN_LENGTH) {
      throw new BadRequestException('닉네임을 입력해 주세요.');
    }

    if (!NICKNAME_ALLOWED_PATTERN.test(nickname)) {
      throw new BadRequestException(
        '닉네임은 한글, 영문, 숫자, 공백만 사용할 수 있습니다.',
      );
    }

    if (getNicknameWeight(nickname) > NICKNAME_MAX_WEIGHT) {
      throw new BadRequestException('닉네임이 너무 깁니다. 줄여 주세요.');
    }
  }

  static create(
    id: string,
    nickname: string,
    joinedAt: string,
    stay: Stay = Participant.emptyStay(joinedAt),
  ): Participant {
    Participant.validateNickname(nickname);

    const completedCycles = 0;
    const statusMessage = '';
    const wearable = null;
    return new Participant(
      id,
      nickname,
      statusMessage,
      completedCycles,
      joinedAt,
      wearable,
      stay,
    );
  }

  public changeNickname(nickname: string): void {
    Participant.validateNickname(nickname);
    this._nickname = nickname;
  }

  private static validateStatusMessage(statusMessage: string): void {
    if (statusMessage.length > STATUS_MESSAGE_MAX_LENGTH) {
      throw new BadRequestException(
        `상태메시지는 ${STATUS_MESSAGE_MAX_LENGTH}자 이내입니다.`,
      );
    }
  }

  public changeStatusMessage(statusMessage: string): void {
    Participant.validateStatusMessage(statusMessage);
    this._statusMessage = statusMessage;
  }

  // 입던 옷은 덮어쓴다
  public wear(wearable: Wearable): void {
    this._wearable = wearable;
  }

  get nickname(): string {
    return this._nickname;
  }

  get statusMessage(): string {
    return this._statusMessage;
  }

  get completedCycles(): number {
    return this._completedCycles;
  }

  get joinedAt(): string {
    return this._joinedAt;
  }

  get wearable(): Wearable | null {
    return this._wearable;
  }

  get stay(): Stay {
    return this._stay;
  }
}
