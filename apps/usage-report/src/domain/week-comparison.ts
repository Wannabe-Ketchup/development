import { DaySummary } from './day-summary';
import { FunnelStep } from './room-funnel';

// 방 로그가 처음 남은 시각. 이보다 앞선 날은 지난주 값이 없다
export const ROOM_LOG_STARTED_AT = new Date('2026-12-02T10:27:00+09:00');

// 💡 한 줄은 퍼널 단계의 %가 크게 달라졌을 때만 붙고, 만든 방 개수는 그 문장에 함께 적을 뿐이다
export const BIG_CHANGE_RULE = { stepPp: 10, stepBase: 10 } as const;

const FUNNEL_STEPS: FunnelStep[] = [
  'entered',
  'timerStarted',
  'focusFinished',
  'completed',
];

// 지난주 같은 요일과의 비교
export class WeekComparison {
  private constructor(
    private readonly current: DaySummary,
    private readonly previousWeek: DaySummary,
  ) {}

  // 지난주 그날 0시가 방 로그 시작 뒤이고 그날 방 로그가 있어야 비교할 수 있다
  static of(props: {
    thisWeek: DaySummary;
    lastWeek: DaySummary;
    lastWeekHasLogs: boolean;
  }): WeekComparison | undefined {
    const { thisWeek, lastWeek, lastWeekHasLogs } = props;
    if (!lastWeekHasLogs) return undefined;
    if (lastWeek.day().startAt() < ROOM_LOG_STARTED_AT) return undefined;
    return WeekComparison.restore({ thisWeek, lastWeek });
  }

  // 비교할 수 있는지 따지지 않고 그대로 되살린다
  static restore(props: {
    thisWeek: DaySummary;
    lastWeek: DaySummary;
  }): WeekComparison {
    return new WeekComparison(props.thisWeek, props.lastWeek);
  }

  previous(): DaySummary {
    return this.previousWeek;
  }

  createdDiff(): number {
    return (
      this.current.funnel().created() - this.previousWeek.funnel().created()
    );
  }

  // 반올림한 %끼리의 차이(표에 보이는 두 값의 차이). 한쪽이 없으면 undefined
  stepDiffPp(step: FunnelStep): number | undefined {
    const now = this.current.funnel().stepRate(step);
    const before = this.previousWeek.funnel().stepRate(step);
    if (now === undefined || before === undefined) return undefined;
    return Math.round(now * 100) - Math.round(before * 100);
  }

  // 퍼널 아래 💡 한 줄. 크게 달라진 단계가 여럿이면 위쪽 단계 하나만 쓴다
  highlight():
    | {
        created: [number, number];
        step: FunnelStep;
        rates: [number, number];
      }
    | undefined {
    const now = this.current.funnel();
    const before = this.previousWeek.funnel();
    const step = FUNNEL_STEPS.find((candidate) => {
      const nowUpper = now.upperCount(candidate);
      const beforeUpper = before.upperCount(candidate);
      if (
        nowUpper < BIG_CHANGE_RULE.stepBase ||
        beforeUpper < BIG_CHANGE_RULE.stepBase
      ) {
        return false;
      }
      // |a/b - c/d| * 100 >= 10 을 정수로 비교한다
      const gap = Math.abs(
        now.count(candidate) * beforeUpper - before.count(candidate) * nowUpper,
      );
      return gap * 100 >= BIG_CHANGE_RULE.stepPp * nowUpper * beforeUpper;
    });
    if (!step) return undefined;
    return {
      created: [before.created(), now.created()],
      step,
      rates: [
        Math.round(before.stepRate(step)! * 100),
        Math.round(now.stepRate(step)! * 100),
      ],
    };
  }
}
