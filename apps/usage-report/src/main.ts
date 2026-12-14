import { UsageReportConfig } from './config/usage-report.config';
import { KstDay } from './domain/kst-day';
import { SummaryFailedError } from './domain/summary-failed.error';
import { SummaryMessage } from './domain/summary-message';
import { DiscordSummarySender } from './repository/discord.summary-sender';
import { LokiRoomLogReader } from './repository/loki.room-log-reader';
import { SystemClock } from './repository/system.clock';
import { SendDailyRoomSummaryService } from './service/send-daily-room-summary.service';

// 조립 루트. stdout에는 날짜와 상태만 남기고, 로그 원문·ID·주소는 찍지 않는다
async function main(): Promise<void> {
  const config = UsageReportConfig.from(process.env, process.argv.slice(2));
  const clock = new SystemClock();
  const sender = new DiscordSummarySender(config.webhookUrl);
  const service = new SendDailyRoomSummaryService(
    new LokiRoomLogReader(config.lokiUrl),
    sender,
    clock,
  );
  const day = config.day ?? KstDay.yesterdayOf(clock.now());
  try {
    await service.sendDailyRoomSummary(day);
    console.log(`${day} 방 요약을 보냈어요`);
  } catch (error) {
    if (error instanceof SummaryFailedError) {
      console.error(`${day} 방 요약을 만들지 못했어요: ${error.reason}`);
    } else {
      console.error(`${day} 방 요약 중 예상하지 못한 오류가 났어요`);
      // 예상 못 한 오류는 실패 한 줄을 보내 알린다. 이것도 실패하면 종료 코드로만 알린다
      await sender
        .send(SummaryMessage.failed(day, '예상하지 못한 오류가 났어요').text())
        .catch(() => undefined);
    }
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : '실행에 실패했어요');
  process.exitCode = 1;
});
