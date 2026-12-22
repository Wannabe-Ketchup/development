const MS_PER_SECOND = 1000;

export interface StaySummary {
  staySeconds: number;
  timerRunningSeconds: number;
  maxParticipantCountWhileRunning: number;
}

// 참여자의 입장 한 번. 퇴장했다 돌아오면 새 Stay로 시작한다(분석용)
export class Stay {
  private constructor(
    public readonly deviceId: string | null,
    private readonly enteredAt: Date,
    private hasUsedTimer: boolean,
    private flowingSince: Date | undefined,
    private flowingMs: number,
    private maxParticipantCountWhileRunning: number,
  ) {}

  static create(props: {
    deviceId: string | null;
    enteredAt: Date;
    isTimerFlowing: boolean;
  }): Stay {
    return new Stay(
      props.deviceId,
      props.enteredAt,
      false,
      props.isTimerFlowing ? props.enteredAt : undefined,
      0,
      0,
    );
  }

  // 검증하지 않는다. 테스트 given에서만 호출한다
  static restore(props: {
    deviceId: string | null;
    enteredAt: Date;
    hasUsedTimer?: boolean;
    flowingSince?: Date;
    flowingMs?: number;
    maxParticipantCountWhileRunning?: number;
  }): Stay {
    return new Stay(
      props.deviceId,
      props.enteredAt,
      props.hasUsedTimer ?? false,
      props.flowingSince,
      props.flowingMs ?? 0,
      props.maxParticipantCountWhileRunning ?? 0,
    );
  }

  // 이번 입장에서 처음이면 true. 다시 부르면 false
  useTimer(): boolean {
    if (this.hasUsedTimer) {
      return false;
    }
    this.hasUsedTimer = true;
    return true;
  }

  // 타이머가 흐르기 시작·멈출 때 Room이 부른다. 방에 있던 시간 중 흐른 구간만 쌓는다
  startFlowing(now: Date): void {
    this.flowingSince ??= now;
  }

  stopFlowing(now: Date): void {
    if (this.flowingSince) {
      this.flowingMs += now.getTime() - this.flowingSince.getTime();
      this.flowingSince = undefined;
    }
  }

  // 타이머가 대기가 아닐 때 인원이 바뀌면 Room이 부른다
  observeParticipantCount(count: number): void {
    this.maxParticipantCountWhileRunning = Math.max(
      this.maxParticipantCountWhileRunning,
      count,
    );
  }

  summarize(now: Date): StaySummary {
    const flowingMs =
      this.flowingMs +
      (this.flowingSince ? now.getTime() - this.flowingSince.getTime() : 0);
    return {
      staySeconds: (now.getTime() - this.enteredAt.getTime()) / MS_PER_SECOND,
      timerRunningSeconds: flowingMs / MS_PER_SECOND,
      maxParticipantCountWhileRunning: this.maxParticipantCountWhileRunning,
    };
  }
}
