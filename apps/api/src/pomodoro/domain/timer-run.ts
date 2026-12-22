import type { RunEndReason } from '@pomodoro/shared';

const MS_PER_SECOND = 1000;
const TOGETHER_MIN_PARTICIPANTS = 2;

export interface TimerRunSummary {
  reason: RunEndReason;
  reporterId: string;
  reporterDeviceId: string | null;
  endedAt: Date;
  reachedCycle: number;
  runSeconds: number;
  participantCountAtStart: number;
  maxParticipantCount: number;
  participantCountAtEnd: number;
  together: boolean;
  focusMinutes: number;
  breakMinutes: number;
}

// 대기에서 시작한 타이머 한 번의 진행 기록(분석용).
// 시작한 사람의 기기 ID로 보내되, 없으면(거부 등) 진행 중에 본 다른 참여자의 기기 ID로 보낸다
export class TimerRun {
  private constructor(
    private readonly startedAt: Date,
    private reporterId: string,
    private reporterDeviceId: string | null,
    private readonly participantCountAtStart: number,
    private maxParticipantCount: number,
  ) {}

  static create(props: {
    startedAt: Date;
    starterId: string;
    starterDeviceId: string | null;
    participantCount: number;
  }): TimerRun {
    return new TimerRun(
      props.startedAt,
      props.starterId,
      props.starterDeviceId,
      props.participantCount,
      props.participantCount,
    );
  }

  // 검증하지 않는다. repository 매퍼와 테스트 given에서만 호출한다
  static restore(props: {
    startedAt: Date;
    starterId: string;
    starterDeviceId: string | null;
    participantCountAtStart: number;
    maxParticipantCount: number;
  }): TimerRun {
    return new TimerRun(
      props.startedAt,
      props.starterId,
      props.starterDeviceId,
      props.participantCountAtStart,
      props.maxParticipantCount,
    );
  }

  observeParticipantCount(count: number): void {
    this.maxParticipantCount = Math.max(this.maxParticipantCount, count);
  }

  observeParticipant(participantId: string, deviceId: string | null): void {
    if (this.reporterDeviceId !== null || deviceId === null) {
      return;
    }
    this.reporterId = participantId;
    this.reporterDeviceId = deviceId;
  }

  end(props: {
    reason: RunEndReason;
    reachedCycle: number;
    endedAt: Date;
    participantCountAtEnd: number;
    focusMinutes: number;
    breakMinutes: number;
  }): TimerRunSummary {
    return {
      reason: props.reason,
      reporterId: this.reporterId,
      reporterDeviceId: this.reporterDeviceId,
      endedAt: props.endedAt,
      reachedCycle: props.reachedCycle,
      runSeconds:
        (props.endedAt.getTime() - this.startedAt.getTime()) / MS_PER_SECOND,
      participantCountAtStart: this.participantCountAtStart,
      maxParticipantCount: this.maxParticipantCount,
      participantCountAtEnd: props.participantCountAtEnd,
      together: this.maxParticipantCount >= TOGETHER_MIN_PARTICIPANTS,
      focusMinutes: props.focusMinutes,
      breakMinutes: props.breakMinutes,
    };
  }
}
