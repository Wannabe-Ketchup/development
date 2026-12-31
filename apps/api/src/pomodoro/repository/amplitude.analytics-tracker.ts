import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ServerAnalyticsEvent } from '../domain/analytics-event';
import { AnalyticsTracker } from '../service/analytics-tracker';

const AMPLITUDE_HTTP_API_URL = 'https://api2.amplitude.com/2/httpapi';
const AMPLITUDE_TIMEOUT_MS = 3_000;

// AMPLITUDE_API_KEY가 없거나 이벤트에 기기 ID가 없으면 보내지 않는다(로컬, 테스트, 분석을 거부한 브라우저).
// 부가 기능의 실패가 본 기능을 막지 않도록 기다리지 않고 보내며, 실패는 경고 로그만 남기고 삼킨다.
// ip·user_properties는 넣지 않는다
@Injectable()
export class AmplitudeAnalyticsTracker extends AnalyticsTracker {
  private readonly logger = new Logger(AmplitudeAnalyticsTracker.name);
  private readonly apiKey: string | undefined;

  constructor(configService: ConfigService) {
    super();
    this.apiKey = configService.get<string>('AMPLITUDE_API_KEY')?.trim();
  }

  track(event: ServerAnalyticsEvent): void {
    if (!this.apiKey || !event.deviceId) return;

    // 본문 조립에서 동기로 나는 예외도 거부로 바꿔 아래 catch가 받게 한다
    this.send(this.apiKey, event.deviceId, event).catch((error: unknown) => {
      // 키·본문이 담길 수 있는 메시지는 남기지 않는다
      const reason = error instanceof Error ? error.name : 'unknown';
      this.logger.warn(
        `분석 이벤트 전송에 실패했습니다. event=${event.name}, reason=${reason}`,
      );
    });
  }

  private async send(
    apiKey: string,
    deviceId: string,
    event: ServerAnalyticsEvent,
  ): Promise<void> {
    const response = await fetch(AMPLITUDE_HTTP_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        events: [
          {
            device_id: deviceId,
            event_type: event.name,
            time: event.time.getTime(),
            insert_id: event.insertId,
            event_properties: event.properties,
          },
        ],
      }),
      signal: AbortSignal.timeout(AMPLITUDE_TIMEOUT_MS),
      redirect: 'error',
    });
    if (!response.ok) {
      this.logger.warn(
        `분석 이벤트 전송에 실패했습니다. event=${event.name}, status=${response.status}`,
      );
    }
  }
}
