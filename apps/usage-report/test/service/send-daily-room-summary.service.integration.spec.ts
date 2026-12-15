import { describe, expect, it } from 'vitest';
import { KstDay } from '../../src/domain/kst-day';
import { LogLine } from '../../src/domain/log-line';
import { SummaryFailedError } from '../../src/domain/summary-failed.error';
import { Clock } from '../../src/service/clock';
import { RoomLogReader } from '../../src/service/room-log-reader';
import { SendDailyRoomSummaryService } from '../../src/service/send-daily-room-summary.service';
import { SummarySender } from '../../src/service/summary-sender';
import { kst, logLine } from '../support/builders';

class FixedClock extends Clock {
  constructor(private readonly at: Date) {
    super();
  }
  now(): Date {
    return this.at;
  }
}

class FixedRoomLogReader extends RoomLogReader {
  constructor(private readonly lines: LogLine[]) {
    super();
  }
  async readLines(): Promise<LogLine[]> {
    return this.lines;
  }
}

class FailingRoomLogReader extends RoomLogReader {
  async readLines(): Promise<LogLine[]> {
    throw new SummaryFailedError('Loki 조회에 실패했어요');
  }
}

class RecordingSummarySender extends SummarySender {
  readonly sent: string[] = [];
  async send(text: string): Promise<void> {
    this.sent.push(text);
  }
}

// 2026-12-04 09:00 KST에 도는 요약의 대상은 12/3이다
const clock = () => new FixedClock(kst('2026-12-04T09:00:00'));

describe('SendDailyRoomSummaryService', () => {
  describe('sendDailyRoomSummary', () => {
    it('어제 로그로 요약 메시지를 한 번 보낸다', async () => {
      // given
      const sender = new RecordingSummarySender();
      const reader = new FixedRoomLogReader([
        logLine('2026-12-03T10:00:00', '방을 만들었습니다. roomId=room-1'),
        logLine(
          '2026-12-03T10:00:05',
          '방에 입장했습니다. roomId=room-1, participantId=p-1, participantCount=1',
        ),
      ]);
      const service = new SendDailyRoomSummaryService(reader, sender, clock());

      // when
      await service.sendDailyRoomSummary();

      // then
      expect(sender.sent).toHaveLength(1);
      expect(sender.sent[0]).toContain('🍅 **12/3(목) 어제 방 요약**');
    });

    it('어제 로그가 하나도 없으면 실패 한 줄을 보낸다', async () => {
      // given
      const sender = new RecordingSummarySender();
      const service = new SendDailyRoomSummaryService(
        new FixedRoomLogReader([]),
        sender,
        clock(),
      );

      // when
      const result = service.sendDailyRoomSummary(KstDay.of('2026-12-03'));

      // then
      await expect(result).rejects.toThrow(SummaryFailedError);
      expect(sender.sent).toEqual([
        '⚠️ 12/3(목) 방 요약을 만들지 못했어요 (어제 로그가 하나도 없어요)',
      ]);
    });

    it('Loki 조회가 실패하면 실패 한 줄을 보내고 실패로 끝난다', async () => {
      // given
      const sender = new RecordingSummarySender();
      const service = new SendDailyRoomSummaryService(
        new FailingRoomLogReader(),
        sender,
        clock(),
      );

      // when
      const result = service.sendDailyRoomSummary();

      // then
      await expect(result).rejects.toThrow(SummaryFailedError);
      expect(sender.sent).toEqual([
        '⚠️ 12/3(목) 방 요약을 만들지 못했어요 (Loki 조회에 실패했어요)',
      ]);
    });
  });
});
