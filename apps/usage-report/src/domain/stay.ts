export interface Interval {
  from: Date;
  to: Date;
}

const MIN_COUNTED_SECONDS = 60;

// 한 사람이 한 방에 머문 구간들
export class Stay {
  private constructor(
    private readonly id: string,
    private readonly intervals: Interval[],
  ) {}

  static of(props: { participantId: string; intervals: Interval[] }): Stay {
    return new Stay(props.participantId, props.intervals);
  }

  participantId(): string {
    return this.id;
  }

  intervalList(): Interval[] {
    return this.intervals;
  }

  totalSeconds(): number {
    return this.intervals.reduce(
      (sum, { from, to }) => sum + (to.getTime() - from.getTime()) / 1000,
      0,
    );
  }

  // 60초 정확히는 머문 것으로 센다
  isCounted(): boolean {
    return this.totalSeconds() >= MIN_COUNTED_SECONDS;
  }

  lastEnd(): Date | undefined {
    return this.intervals.reduce<Date | undefined>(
      (latest, { to }) => (!latest || to > latest ? to : latest),
      undefined,
    );
  }

  // 다른 사람이 1명 이상 함께 있던 시간(초)
  togetherSecondsWith(others: Stay[]): number {
    const merged = mergeIntervals(others.flatMap((other) => other.intervals));
    let ms = 0;
    for (const own of this.intervals) {
      for (const other of merged) {
        const from = Math.max(own.from.getTime(), other.from.getTime());
        const to = Math.min(own.to.getTime(), other.to.getTime());
        if (to > from) ms += to - from;
      }
    }
    return ms / 1000;
  }
}

function mergeIntervals(intervals: Interval[]): Interval[] {
  const sorted = [...intervals].sort(
    (a, b) => a.from.getTime() - b.from.getTime(),
  );
  const merged: Interval[] = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval.from <= last.to) {
      if (interval.to > last.to) last.to = interval.to;
    } else {
      merged.push({ from: interval.from, to: interval.to });
    }
  }
  return merged;
}
