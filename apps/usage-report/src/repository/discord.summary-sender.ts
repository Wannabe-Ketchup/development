import { SummarySender } from '../service/summary-sender';

const TIMEOUT_MS = 10_000;
const MAX_RETRY_AFTER_MS = 60_000;

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

// 실패 메시지에 webhook 주소와 응답 본문을 넣지 않는다. 주소를 알면 누구나 채널에 글을 쓸 수 있다
export class DiscordSummarySender extends SummarySender {
  constructor(
    private readonly webhookUrl: string,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly sleep: (ms: number) => Promise<void> = defaultSleep,
  ) {
    super();
  }

  // 429면 retry_after만큼 한 번 기다려 다시 보내고, 5xx·네트워크 오류는 1회 다시 보낸다
  async send(text: string): Promise<void> {
    const first = await this.post(text);
    if (first.ok) return;
    if (first.status === 429) {
      await this.sleep(await retryAfterMs(first));
    } else if (first.status >= 400 && first.status < 500) {
      throw new Error(`디스코드 전송에 실패했어요 (HTTP ${first.status})`);
    }
    const second = await this.post(text);
    if (!second.ok) {
      throw new Error(
        second.status === 0
          ? '디스코드 전송에 실패했어요 (연결 오류)'
          : `디스코드 전송에 실패했어요 (HTTP ${second.status})`,
      );
    }
  }

  // 네트워크 오류는 상태 0으로 돌려 호출한 쪽이 5xx와 같게 다루게 한다. 오류 원문(주소가 들어갈 수 있다)은 버린다
  private async post(text: string): Promise<Response> {
    try {
      return await this.fetchFn(this.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: text,
          allowed_mentions: { parse: [] },
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      return { ok: false, status: 0 } as Response;
    }
  }
}

async function retryAfterMs(response: Response): Promise<number> {
  try {
    const body = (await response.json()) as { retry_after?: unknown };
    const seconds = Number(body.retry_after);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS);
    }
  } catch {
    // 본문이 없으면 기본 대기를 쓴다
  }
  return 1000;
}
