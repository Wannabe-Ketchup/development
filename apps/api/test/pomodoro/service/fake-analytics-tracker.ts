import type { ServerAnalyticsEvent } from '../../../src/pomodoro/domain/analytics-event';
import { AnalyticsTracker } from '../../../src/pomodoro/service/analytics-tracker';

// 외부 분석 도구를 대신해 받은 이벤트를 모아 둔다
export class FakeAnalyticsTracker extends AnalyticsTracker {
  readonly events: ServerAnalyticsEvent[] = [];

  track(event: ServerAnalyticsEvent): void {
    this.events.push(event);
  }
}
