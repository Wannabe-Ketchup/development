import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { DiscordSummarySender } from '../../src/repository/discord.summary-sender';

let server: Server | undefined;

async function startWebhook(
  statuses: number[],
  bodies: string[],
): Promise<string> {
  let call = 0;
  server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      bodies.push(body);
      const status = statuses[Math.min(call, statuses.length - 1)];
      call += 1;
      response.statusCode = status;
      response.setHeader('Content-Type', 'application/json');
      response.end(status === 429 ? '{"retry_after":0.5}' : '{}');
    });
  });
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/webhooks/dummy-id/dummy-token`;
}

afterEach(async () => {
  await new Promise<void>((resolve) =>
    server ? server.close(() => resolve()) : resolve(),
  );
  server = undefined;
});

describe('DiscordSummarySender', () => {
  describe('send', () => {
    it('429 응답이면 기다렸다가 한 번 더 보낸다', async () => {
      // given
      const bodies: string[] = [];
      const waits: number[] = [];
      const url = await startWebhook([429, 204], bodies);
      const sender = new DiscordSummarySender(url, fetch, async (ms) => {
        waits.push(ms);
      });

      // when
      await sender.send('요약');

      // then
      expect(bodies).toHaveLength(2);
      expect(waits).toEqual([500]);
    });

    it('전송에 실패해도 오류에 webhook 주소를 남기지 않는다', async () => {
      // given
      const url = await startWebhook([500], []);
      const sender = new DiscordSummarySender(
        url,
        fetch,
        async () => undefined,
      );

      // when
      const result = sender.send('요약');

      // then
      await expect(result).rejects.toThrow('디스코드 전송에 실패했어요');
      await expect(result).rejects.not.toThrow(/dummy-token|127\.0\.0\.1/);
    });
  });
});
