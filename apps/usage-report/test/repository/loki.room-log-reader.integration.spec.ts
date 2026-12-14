import {
  createServer,
  IncomingMessage,
  Server,
  ServerResponse,
} from 'node:http';
import { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { SummaryFailedError } from '../../src/domain/summary-failed.error';
import { LokiRoomLogReader } from '../../src/repository/loki.room-log-reader';
import { kst } from '../support/builders';

type Handler = (url: URL, response: ServerResponse) => void;

let server: Server | undefined;

async function startLoki(handler: Handler): Promise<string> {
  server = createServer(
    (request: IncomingMessage, response: ServerResponse) => {
      handler(new URL(request.url ?? '', 'http://localhost'), response);
    },
  );
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function respond(response: ServerResponse, values: Array<[string, string]>) {
  response.setHeader('Content-Type', 'application/json');
  response.end(
    JSON.stringify({
      status: 'success',
      data: { resultType: 'streams', result: [{ stream: {}, values }] },
    }),
  );
}

const noWait = async () => undefined;
const oneDay = {
  start: kst('2026-12-03T00:00:00'),
  end: kst('2026-12-04T00:00:00'),
};
const line = (message: string) => JSON.stringify({ level: 'info', message });

afterEach(async () => {
  // 응답하지 않은 요청이 남아 있어도 서버가 닫히게 한다
  server?.closeAllConnections();
  await new Promise<void>((resolve) =>
    server ? server.close(() => resolve()) : resolve(),
  );
  server = undefined;
});

describe('LokiRoomLogReader', () => {
  describe('readLines', () => {
    it('응답이 한도에 닿으면 마지막 시각부터 이어서 가져온다', async () => {
      // given: 방 로그 쿼리에만 한도(5000줄)만큼 채운 첫 쪽과 이어지는 둘째 쪽을 돌려준다
      const startsOfRoomQuery: string[] = [];
      const baseNs = BigInt(oneDay.start.getTime()) * 1_000_000n;
      const baseUrl = await startLoki((url, response) => {
        if (!url.searchParams.get('query')?.includes('방을 만들었습니다')) {
          return respond(response, []);
        }
        startsOfRoomQuery.push(url.searchParams.get('start')!);
        if (startsOfRoomQuery.length === 1) {
          return respond(
            response,
            Array.from({ length: 5000 }, (_, index) => [
              String(baseNs + BigInt(index) * 1_000_000_000n),
              line(`방을 만들었습니다. roomId=room-${index}`),
            ]),
          );
        }
        respond(response, [
          [
            String(baseNs + 4999n * 1_000_000_000n),
            line('방을 만들었습니다. roomId=room-4999'),
          ],
          [
            String(baseNs + 5000n * 1_000_000_000n),
            line('방을 만들었습니다. roomId=room-5000'),
          ],
        ]);
      });
      const reader = new LokiRoomLogReader(baseUrl, fetch, noWait);

      // when
      const lines = await reader.readLines(oneDay);

      // then
      expect(startsOfRoomQuery[1]).toBe(
        String(baseNs + 4999n * 1_000_000_000n),
      );
      expect(lines.map((each) => each.message)).toContain(
        '방을 만들었습니다. roomId=room-5000',
      );
    });

    it('조회는 운영 환경 로그만 요청한다', async () => {
      // given
      const queries: string[] = [];
      const baseUrl = await startLoki((url, response) => {
        queries.push(url.searchParams.get('query')!);
        respond(response, []);
      });
      const reader = new LokiRoomLogReader(baseUrl, fetch, noWait);

      // when
      await reader.readLines(oneDay);

      // then
      expect(queries.length).toBeGreaterThan(0);
      expect(
        queries.every((query) => query.startsWith('{env="production"}')),
      ).toBe(true);
    });

    it('Loki가 응답하지 않으면 정해진 시간 뒤 재시도하고 끝내 실패로 끝난다', async () => {
      // given: 요청을 받기만 하고 응답하지 않는다
      let requests = 0;
      const baseUrl = await startLoki(() => {
        requests += 1;
      });
      const reader = new LokiRoomLogReader(baseUrl, fetch, noWait, 50);

      // when
      const reading = reader.readLines(oneDay);

      // then
      await expect(reading).rejects.toBeInstanceOf(SummaryFailedError);
      expect(requests).toBe(3);
    });
  });
});
