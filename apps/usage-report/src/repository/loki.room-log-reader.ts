import { LogLine } from '../domain/log-line';
import { SummaryFailedError } from '../domain/summary-failed.error';
import { RoomLogReader } from '../service/room-log-reader';

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_LIMIT = 5000;
const RETRY_WAITS_MS = [1000, 3000];
// 응답이 멈춰도 cron 작업이 끝나 실패 한 줄을 보낼 수 있게 요청마다 기다리는 시간을 둔다
const DEFAULT_TIMEOUT_MS = 30_000;

// 로그 줄을 고르는 LogQL. 운영 환경 로그만 읽는다. 로그 문구는 room-log-event.ts의 패턴과 맞춘다
const ROOM_LOG_PHRASES = [
  '방을 만들었습니다',
  '방에 입장했습니다',
  '방에서 퇴장했습니다',
  '빈 방을 삭제했습니다',
  '집중을 시작했습니다',
  '집중을 마쳤습니다',
  '휴식을 마쳤습니다',
  '초기화했습니다',
  '타이머 시간을 바꿨습니다',
];
const QUERIES = [
  `{env="production"} |~ "${ROOM_LOG_PHRASES.join('|')}"`,
  '{env="production"} |= "chat-message" |= "START"',
  '{env="production"} |= "gift-box-open" |= "START"',
  '{env="production"} |= "Nest application successfully started"',
];

interface LokiResponse {
  status?: string;
  data?: { result?: Array<{ values?: Array<[string, string]> }> };
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export class LokiRoomLogReader extends RoomLogReader {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly sleep: (ms: number) => Promise<void> = defaultSleep,
    private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ) {
    super();
  }

  // 하루 단위 창으로 나누고 쿼리마다 순차로 읽는다(Loki 부담을 줄이려고 병렬로 하지 않는다)
  async readLines(range: { start: Date; end: Date }): Promise<LogLine[]> {
    const lines: LogLine[] = [];
    for (
      let from = range.start.getTime();
      from < range.end.getTime();
      from += DAY_MS
    ) {
      const to = Math.min(from + DAY_MS, range.end.getTime());
      for (const query of QUERIES) {
        lines.push(...(await this.readWindow(query, from, to)));
      }
    }
    return lines;
  }

  // 한도에 닿으면 마지막 시각부터 이어 읽는다. 경계 중복은 RoomLogEvents가 없앤다
  private async readWindow(
    query: string,
    fromMs: number,
    toMs: number,
  ): Promise<LogLine[]> {
    const lines: LogLine[] = [];
    const endNs = toNanos(toMs);
    let startNs = toNanos(fromMs);
    for (;;) {
      const entries = await this.queryRange(query, startNs, endNs);
      lines.push(...entries.map(toLogLine));
      if (entries.length < PAGE_LIMIT) return lines;
      const lastNs = BigInt(entries[entries.length - 1][0]);
      // 한 시각에 한도만큼 몰려도 앞으로 나아가게 한다
      startNs = lastNs > startNs ? lastNs : startNs + 1n;
    }
  }

  private async queryRange(
    query: string,
    startNs: bigint,
    endNs: bigint,
  ): Promise<Array<[string, string]>> {
    const url =
      `${this.baseUrl}/loki/api/v1/query_range?` +
      new URLSearchParams({
        query,
        start: startNs.toString(),
        end: endNs.toString(),
        limit: String(PAGE_LIMIT),
        direction: 'forward',
      }).toString();
    const body = await this.getJson(url);
    const entries = (body.data?.result ?? []).flatMap(
      (stream) => stream.values ?? [],
    );
    return entries.sort((a, b) => (BigInt(a[0]) < BigInt(b[0]) ? -1 : 1));
  }

  // 5xx·네트워크 오류·시간 초과는 2회 재시도(1초, 3초 대기)한다
  private async getJson(url: string): Promise<LokiResponse> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        const response = await this.fetchFn(url, {
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (response.ok) {
          const body = (await response.json()) as LokiResponse;
          if (body.status === 'success') return body;
          throw new SummaryFailedError('Loki 조회에 실패했어요');
        }
        if (response.status < 500) {
          throw new SummaryFailedError('Loki 조회에 실패했어요');
        }
      } catch (error) {
        if (error instanceof SummaryFailedError) throw error;
      }
      if (attempt >= RETRY_WAITS_MS.length) {
        throw new SummaryFailedError('Loki 조회에 실패했어요');
      }
      await this.sleep(RETRY_WAITS_MS[attempt]);
    }
  }
}

function toNanos(ms: number): bigint {
  return BigInt(ms) * 1_000_000n;
}

// Loki 줄 본문은 winston JSON이다. message 필드를 꺼내 쓰고, JSON이 아니면 줄 전체를 쓴다
function toLogLine([ns, line]: [string, string]): LogLine {
  const order = BigInt(ns);
  return LogLine.of({
    at: new Date(Number(order / 1_000_000n)),
    order,
    message: messageOf(line),
  });
}

function messageOf(line: string): string {
  try {
    const parsed: unknown = JSON.parse(line);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'message' in parsed &&
      typeof parsed.message === 'string'
    ) {
      return parsed.message;
    }
  } catch {
    // JSON이 아닌 줄은 그대로 쓴다
  }
  return line;
}
