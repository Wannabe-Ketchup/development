import type { ServerAnalyticsEvent } from '../domain/analytics-event';

// 사용 분석 도구(외부 시스템) 포트
export abstract class AnalyticsTracker {
  // 기다리지 않는다. 실패해도 호출한 유스케이스에 영향을 주지 않는다
  abstract track(event: ServerAnalyticsEvent): void;
}
