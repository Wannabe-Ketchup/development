import { KstDay } from './kst-day';
import { RoomLogEvent } from './room-log-event';
import { Interval, Stay } from './stay';

const RESET_TO_CUSTOM_WINDOW_SEC = 60;

export interface TimerDefaults {
  focusSec: number;
  breakSec: number;
}

// 한 방의 이벤트와 닫힌 머문 구간
export class RoomTimeline {
  private constructor(
    private readonly created: Date,
    private readonly events: RoomLogEvent[],
    private readonly ended: Date | undefined,
    private readonly asOf: Date,
    private readonly stayList: Stay[],
  ) {}

  static of(props: {
    createdAt: Date;
    events: RoomLogEvent[];
    serverStarts: Date[];
    asOf: Date;
  }): RoomTimeline {
    const { createdAt, asOf } = props;
    // 집계 시점 뒤의 로그는 없는 것으로 본다
    const known = props.events.filter((event) => event.at <= asOf);
    const deletedAt = known.find(
      (event) => event.kind === 'empty_room_deleted',
    )?.at;
    // 방은 서버 메모리에만 있어 서버가 다시 시작되면 사라진다. 같은 초의 시작은 방 이벤트보다 앞이라 생성 시각 뒤만 본다
    const restartedAt = props.serverStarts
      .filter((start) => start > createdAt && start <= asOf)
      .reduce<Date | undefined>(
        (earliest, start) => (!earliest || start < earliest ? start : earliest),
        undefined,
      );
    const ended = [deletedAt, restartedAt].reduce<Date | undefined>(
      (earliest, at) => (at && (!earliest || at < earliest) ? at : earliest),
      undefined,
    );
    const events = ended ? known.filter((event) => event.at <= ended) : known;
    return RoomTimeline.restore({ createdAt, events, endedAt: ended, asOf });
  }

  // 끝난 시각을 따지지 않고 그대로 되살린다. 머문 구간은 이벤트에서 다시 만든다
  static restore(props: {
    createdAt: Date;
    events: RoomLogEvent[];
    endedAt: Date | undefined;
    asOf: Date;
  }): RoomTimeline {
    const { createdAt, events, endedAt, asOf } = props;
    return new RoomTimeline(
      createdAt,
      events,
      endedAt,
      asOf,
      buildStays(events, endedAt ?? asOf),
    );
  }

  createdAt(): Date {
    return this.created;
  }

  // 삭제 또는 서버 시작. 없으면 진행 중
  endedAt(): Date | undefined {
    return this.ended;
  }

  isInProgress(): boolean {
    return this.ended === undefined;
  }

  stays(): Stay[] {
    return this.stayList;
  }

  wasEntered(): boolean {
    return this.events.some((event) => event.kind === 'room_entered');
  }

  // 사람이 시작 버튼을 누른 것(1회차). 휴식 뒤 자동 시작(2회차 이상)은 뺀다
  timerStarted(): boolean {
    return this.events.some(
      (event) => event.kind === 'focus_started' && event.cycle === 1,
    );
  }

  focusFinishedCount(): number {
    return this.events.filter((event) => event.kind === 'focus_finished')
      .length;
  }

  completionCount(): number {
    return this.events.filter(
      (event) =>
        event.kind === 'break_finished' && event.cycle === event.totalCycle,
    ).length;
  }

  // 1분 이상 머문 사람 기준 동시 최대 인원. 들어왔는데 0명이면 1명으로 본다
  maxCountedPeople(): number {
    const points = this.stayList
      .filter((stay) => stay.isCounted())
      .flatMap((stay) => stay.intervalList())
      .flatMap(({ from, to }) => [
        { at: from.getTime(), delta: 1 },
        { at: to.getTime(), delta: -1 },
      ])
      .sort((a, b) => a.at - b.at || a.delta - b.delta);
    let current = 0;
    let max = 0;
    for (const point of points) {
      current += point.delta;
      max = Math.max(max, current);
    }
    return max === 0 && this.wasEntered() ? 1 : max;
  }

  countedPeople(): number {
    return this.stayList.filter((stay) => stay.isCounted()).length;
  }

  // 1분 이상 머문 사람 중, 다른 1분 이상 머문 사람과 합쳐서 60초 이상 함께 있던 사람 수
  togetherPeople(): number {
    const counted = this.stayList.filter((stay) => stay.isCounted());
    return counted.filter(
      (stay) =>
        stay.togetherSecondsWith(counted.filter((other) => other !== stay)) >=
        60,
    ).length;
  }

  // 생성부터 마지막 퇴장까지(분). 진행 중이면 undefined
  stayedMinutes(): number | undefined {
    if (this.isInProgress() || this.stayList.length === 0) return undefined;
    return (this.lastExit().getTime() - this.created.getTime()) / 60_000;
  }

  // 생성부터 집계 시점까지(분)
  minutesUntilAsOf(): number {
    return (this.asOf.getTime() - this.created.getTime()) / 60_000;
  }

  // 켤 때의 설정이 한 번이라도 기본값과 달랐는지. 집중은 시작 로그의 focusSec을, 휴식은 마지막 시간 변경 로그를 본다
  usedCustomDuration(defaults: TimerDefaults): boolean {
    let breakSec = defaults.breakSec;
    for (const event of this.events) {
      if (event.kind === 'timer_duration_changed') {
        breakSec = event.breakSec;
      } else if (event.kind === 'focus_started' && event.byParticipant) {
        if (
          event.focusSec !== defaults.focusSec ||
          breakSec !== defaults.breakSec
        ) {
          return true;
        }
      }
    }
    return false;
  }

  wasReset(): boolean {
    return this.events.some((event) => event.kind === 'timer_reset');
  }

  // 초기화 뒤 60초 이하 안에 시간을 바꿨는가
  wasResetForCustom(): boolean {
    const resets = this.events.filter((event) => event.kind === 'timer_reset');
    return resets.some((reset) =>
      this.events.some(
        (event) =>
          event.kind === 'timer_duration_changed' &&
          event.at >= reset.at &&
          (event.at.getTime() - reset.at.getTime()) / 1000 <=
            RESET_TO_CUSTOM_WINDOW_SEC,
      ),
    );
  }

  chatCount(): number {
    return this.events.filter((event) => event.kind === 'chat_sent').length;
  }

  // 선물 상자를 연 참여자 ID. 한 사람이 여러 번 열면 여러 번 들어간다
  giftBoxOpeners(): string[] {
    return this.events.flatMap((event) =>
      event.kind === 'gift_box_opened' ? [event.participantId] : [],
    );
  }

  // 생성부터 마지막 퇴장(없으면 끝, 진행 중이면 집계 시점) 사이에 KST 자정이 있는가
  crossedMidnight(): boolean {
    return this.lastExit() > KstDay.containing(this.created).endAt();
  }

  private lastExit(): Date {
    return (
      this.stayList
        .map((stay) => stay.lastEnd())
        .reduce<Date | undefined>(
          (latest, end) => (end && (!latest || end > latest) ? end : latest),
          undefined,
        ) ??
      this.ended ??
      this.asOf
    );
  }
}

// 퇴장이 없는 사람은 closeAt에 나간 것으로 본다. 입장 없는 퇴장은 무시하고, 퇴장 없이 다시 들어오면 앞 구간이 이어진다
function buildStays(events: RoomLogEvent[], closeAt: Date): Stay[] {
  const states = new Map<
    string,
    { open: Date | undefined; intervals: Interval[] }
  >();
  for (const event of events) {
    if (event.kind !== 'room_entered' && event.kind !== 'room_left') continue;
    let state = states.get(event.participantId);
    if (!state) {
      state = { open: undefined, intervals: [] };
      states.set(event.participantId, state);
    }
    if (event.kind === 'room_entered') {
      state.open ??= event.at;
    } else if (state.open) {
      state.intervals.push({ from: state.open, to: event.at });
      state.open = undefined;
    }
  }
  return [...states.entries()].map(([participantId, state]) => {
    if (state.open) state.intervals.push({ from: state.open, to: closeAt });
    return Stay.of({ participantId, intervals: state.intervals });
  });
}
