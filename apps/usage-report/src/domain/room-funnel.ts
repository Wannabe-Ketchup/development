import { RoomTimeline } from './room-timeline';

export type FunnelStep =
  'entered' | 'timerStarted' | 'focusFinished' | 'completed';

export interface RoomFunnelValues {
  created: number;
  entered: number;
  timerStarted: number;
  focusFinished: number;
  completed: number;
  // 2번 이상 완주한 방만, 많은 순
  completionDistribution: Array<{ times: number; rooms: number }>;
  inProgress: number;
}

// 어제 만든 방의 단계별 개수. 방 하나는 한 번씩만 센다
export class RoomFunnel {
  private constructor(private readonly values: RoomFunnelValues) {}

  static of(rooms: RoomTimeline[]): RoomFunnel {
    const roomsByTimes = new Map<number, number>();
    for (const room of rooms) {
      const times = room.completionCount();
      if (times >= 2)
        roomsByTimes.set(times, (roomsByTimes.get(times) ?? 0) + 1);
    }
    return new RoomFunnel({
      created: rooms.length,
      entered: rooms.filter((room) => room.wasEntered()).length,
      timerStarted: rooms.filter((room) => room.timerStarted()).length,
      focusFinished: rooms.filter((room) => room.focusFinishedCount() >= 1)
        .length,
      completed: rooms.filter((room) => room.completionCount() >= 1).length,
      completionDistribution: [...roomsByTimes.entries()]
        .map(([times, count]) => ({ times, rooms: count }))
        .sort((a, b) => b.times - a.times),
      inProgress: rooms.filter((room) => room.isInProgress()).length,
    });
  }

  static restore(values: RoomFunnelValues): RoomFunnel {
    return new RoomFunnel(values);
  }

  created(): number {
    return this.values.created;
  }

  entered(): number {
    return this.values.entered;
  }

  timerStarted(): number {
    return this.values.timerStarted;
  }

  focusFinished(): number {
    return this.values.focusFinished;
  }

  completed(): number {
    return this.values.completed;
  }

  completionDistribution(): Array<{ times: number; rooms: number }> {
    return this.values.completionDistribution;
  }

  inProgress(): number {
    return this.values.inProgress;
  }

  count(step: FunnelStep): number {
    return this.values[step];
  }

  // 바로 위 단계의 개수. 첫 단계(들어옴)의 위는 만든 방이다
  upperCount(step: FunnelStep): number {
    const upper: Record<FunnelStep, number> = {
      entered: this.values.created,
      timerStarted: this.values.entered,
      focusFinished: this.values.timerStarted,
      completed: this.values.focusFinished,
    };
    return upper[step];
  }

  // 바로 위 단계 대비 비율(0~1). 위 단계가 0이면 undefined
  stepRate(step: FunnelStep): number | undefined {
    const upper = this.upperCount(step);
    return upper === 0 ? undefined : this.count(step) / upper;
  }
}
