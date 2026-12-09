import { Injectable, type MessageEvent } from '@nestjs/common';
import { Counter, Gauge, Histogram, Registry } from 'prom-client';
import { Observable, defer, finalize, tap } from 'rxjs';

type HttpLabelName = 'method' | 'route' | 'status_code';

const HTTP_LABEL_NAMES: readonly HttpLabelName[] = [
  'method',
  'route',
  'status_code',
];

const HTTP_DURATION_BUCKETS_SECONDS = [
  0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5,
];

// 빈 방 보존 시간(30분)을 정하려고 잰다. 보존 시간을 늘리면 버킷도 함께 늘린다
const EMPTY_ROOM_RETURN_BUCKETS_SECONDS = [
  30, 60, 120, 300, 600, 900, 1200, 1500, 1800,
];

// 연결 수십 개에서는 수십 µs라 HTTP 버킷(0.5ms부터)으로는 모두 첫 칸에 들어간다
const SSE_EMIT_DURATION_BUCKETS_SECONDS = [
  0.00005, 0.0001, 0.00025, 0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05,
  0.1,
];

export const UNMATCHED_ROUTE = 'unmatched';

const DEFAULT_SSE_EVENT_TYPE = 'message';

export interface HttpRequestLabels {
  method: string;
  route: string | undefined;
  statusCode: number;
}

// used: 참여자가 있었던 방, never_entered: 입장한 적 없는 방
export type DeletedRoomUsage = 'used' | 'never_entered';

@Injectable()
export class MetricsService {
  private readonly httpRequests: Counter<HttpLabelName>;
  private readonly httpRequestDuration: Histogram<HttpLabelName>;
  private readonly sseConnections: Gauge;
  private readonly sseEventsSent: Counter<'type'>;
  private readonly sseEmitDuration: Histogram<'type'>;
  private readonly emptyRoomReturn: Histogram<'restored'>;
  private readonly emptyRoomsDeleted: Counter<'usage'>;

  constructor(registry: Registry) {
    this.httpRequests = new Counter({
      name: 'http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: HTTP_LABEL_NAMES,
      registers: [registry],
    });
    this.httpRequestDuration = new Histogram({
      name: 'http_request_duration_seconds',
      help: 'HTTP request duration in seconds',
      labelNames: HTTP_LABEL_NAMES,
      buckets: HTTP_DURATION_BUCKETS_SECONDS,
      registers: [registry],
    });
    this.sseConnections = new Gauge({
      name: 'sse_connections_active',
      help: 'Number of currently connected SSE clients',
      registers: [registry],
    });
    this.sseEventsSent = new Counter({
      name: 'sse_events_sent_total',
      help: 'Total number of SSE events sent to clients',
      labelNames: ['type'],
      registers: [registry],
    });
    this.sseEmitDuration = new Histogram({
      name: 'sse_emit_duration_seconds',
      help: 'Time to hand one room event to every SSE connection, including JSON serialization and socket writes',
      labelNames: ['type'],
      buckets: SSE_EMIT_DURATION_BUCKETS_SECONDS,
      registers: [registry],
    });
    this.emptyRoomReturn = new Histogram({
      name: 'empty_room_return_seconds',
      help: 'Time from a room becoming empty until someone enters it again. restored=true when a remembered participant came back',
      labelNames: ['restored'],
      buckets: EMPTY_ROOM_RETURN_BUCKETS_SECONDS,
      registers: [registry],
    });
    this.emptyRoomsDeleted = new Counter({
      name: 'empty_rooms_deleted_total',
      help: 'Total number of empty rooms deleted',
      labelNames: ['usage'],
      registers: [registry],
    });
  }

  recordSseEmit(type: string, seconds: number): void {
    this.sseEmitDuration.observe({ type }, seconds);
  }

  recordEmptyRoomReturn(seconds: number, isRestored: boolean): void {
    this.emptyRoomReturn.observe({ restored: String(isRestored) }, seconds);
  }

  recordEmptyRoomDeletion(usage: DeletedRoomUsage): void {
    this.emptyRoomsDeleted.inc({ usage });
  }

  recordHttpRequest(
    { method, route, statusCode }: HttpRequestLabels,
    durationSeconds: number,
  ): void {
    const labels = {
      method,
      route: route ?? UNMATCHED_ROUTE,
      status_code: statusCode,
    };
    this.httpRequests.inc(labels);
    this.httpRequestDuration.observe(labels, durationSeconds);
  }

  /**
   * 클라이언트 한 명의 SSE 스트림을 감싸 연결 수와 전송 이벤트 수를 기록한다.
   * 구독 시점에 연결 수를 올리고, 연결 종료·에러·완료 시 내린다.
   */
  trackSseStream<T extends MessageEvent>(source: Observable<T>): Observable<T> {
    return defer(() => {
      this.sseConnections.inc();
      return source.pipe(
        tap((event) =>
          this.sseEventsSent.inc({
            type: event.type ?? DEFAULT_SSE_EVENT_TYPE,
          }),
        ),
        finalize(() => this.sseConnections.dec()),
      );
    });
  }
}
