import { KstDay } from '../domain/kst-day';

const DEFAULT_LOKI_URL = 'http://loki:3100';

// process.env와 실행 인자는 이곳에서만 읽는다
export class UsageReportConfig {
  private constructor(
    readonly lokiUrl: string,
    readonly webhookUrl: string,
    readonly day: KstDay | undefined,
  ) {}

  // LOKI_URL(기본 http://loki:3100), DAILY_SUMMARY_DISCORD_WEBHOOK_URL(필수), --date YYYY-MM-DD(선택)
  static from(env: NodeJS.ProcessEnv, argv: string[]): UsageReportConfig {
    const webhookUrl = env.DAILY_SUMMARY_DISCORD_WEBHOOK_URL;
    if (!webhookUrl) {
      throw new Error('DAILY_SUMMARY_DISCORD_WEBHOOK_URL이 필요해요');
    }
    return new UsageReportConfig(
      (env.LOKI_URL || DEFAULT_LOKI_URL).replace(/\/+$/, ''),
      webhookUrl,
      dayOf(argv),
    );
  }
}

function dayOf(argv: string[]): KstDay | undefined {
  const index = argv.findIndex(
    (arg) => arg === '--date' || arg.startsWith('--date='),
  );
  if (index === -1) return undefined;
  const arg = argv[index];
  const value =
    arg === '--date' ? argv[index + 1] : arg.slice('--date='.length);
  return KstDay.of(value ?? '');
}
