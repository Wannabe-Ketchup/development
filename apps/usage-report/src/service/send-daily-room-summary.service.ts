import {
  BREAK_DURATION_SECONDS,
  FOCUS_DURATION_SECONDS,
} from '@pomodoro/shared';
import { DaySummary } from '../domain/day-summary';
import { KstDay } from '../domain/kst-day';
import { RoomLogEvents } from '../domain/room-log-events';
import { SummaryFailedError } from '../domain/summary-failed.error';
import { SummaryMessage } from '../domain/summary-message';
import { WeekComparison } from '../domain/week-comparison';
import { Clock } from './clock';
import { RoomLogReader } from './room-log-reader';
import { SummarySender } from './summary-sender';

const TIMER_DEFAULTS = {
  focusSec: FOCUS_DURATION_SECONDS,
  breakSec: BREAK_DURATION_SECONDS,
};

export class SendDailyRoomSummaryService {
  constructor(
    private readonly roomLogReader: RoomLogReader,
    private readonly summarySender: SummarySender,
    private readonly clock: Clock,
  ) {}

  // day가 없으면 Clock 기준 KST 어제. 성공·실패 모두 메시지 1건을 보내고, 실패는 그대로 던진다
  async sendDailyRoomSummary(day?: KstDay): Promise<void> {
    const now = this.clock.now();
    const target = day ?? KstDay.yesterdayOf(now);
    try {
      const lastWeek = target.minusDays(7);
      // 지난주 전날(0시 시작 인원용 24시간)부터 지금까지 한 번에 읽는다
      const lines = await this.roomLogReader.readLines({
        start: lastWeek.minusDays(1).startAt(),
        end: now,
      });
      const events = RoomLogEvents.from(lines);
      if (!events.hasAnyOn(target)) {
        throw new SummaryFailedError('어제 로그가 하나도 없어요');
      }
      const thisWeek = DaySummary.of({
        events,
        day: target,
        asOf: now,
        defaults: TIMER_DEFAULTS,
      });
      // 지난주 그날도 그다음 날 9시까지의 로그로만 계산해 어제와 같은 조건으로 맞춘다
      const lastWeekSummary = DaySummary.of({
        events,
        day: lastWeek,
        asOf: lastWeek.morningAfter(),
        defaults: TIMER_DEFAULTS,
      });
      const comparison = WeekComparison.of({
        thisWeek,
        lastWeek: lastWeekSummary,
        lastWeekHasLogs: events.hasAnyOn(lastWeek),
      });
      await this.summarySender.send(
        SummaryMessage.of({ summary: thisWeek, comparison }).text(),
      );
    } catch (error) {
      if (!(error instanceof SummaryFailedError)) throw error;
      await this.summarySender.send(
        SummaryMessage.failed(target, error.reason).text(),
      );
      throw error;
    }
  }
}
