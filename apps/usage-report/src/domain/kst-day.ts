const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const KST_OFFSET_MS = 9 * HOUR_MS;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

// KST(UTC+9 고정) 하루. UTC와의 변환은 이 클래스에서만 한다
export class KstDay {
  private constructor(private readonly ymd: string) {}

  static of(ymd: string): KstDay {
    const parsed = new Date(`${ymd}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(ymd) ||
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== ymd
    ) {
      throw new Error('날짜는 YYYY-MM-DD 형식이어야 해요');
    }
    return new KstDay(ymd);
  }

  static containing(at: Date): KstDay {
    return new KstDay(
      new Date(at.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10),
    );
  }

  static yesterdayOf(now: Date): KstDay {
    return KstDay.containing(now).minusDays(1);
  }

  minusDays(days: number): KstDay {
    const moved = new Date(`${this.ymd}T00:00:00Z`).getTime() - days * DAY_MS;
    return new KstDay(new Date(moved).toISOString().slice(0, 10));
  }

  // KST 00:00 (UTC 전날 15:00)
  startAt(): Date {
    return new Date(`${this.ymd}T00:00:00+09:00`);
  }

  // 다음 날 KST 00:00. 하루는 [startAt, endAt) 반열린 구간이다
  endAt(): Date {
    return new Date(this.startAt().getTime() + DAY_MS);
  }

  // 다음 날 KST 09:00. 지난주 그날의 집계 시점
  morningAfter(): Date {
    return new Date(this.endAt().getTime() + 9 * HOUR_MS);
  }

  contains(at: Date): boolean {
    return at.getTime() >= this.startAt().getTime() && at < this.endAt();
  }

  // KST 시각(0~23)
  hourOf(at: Date): number {
    return new Date(at.getTime() + KST_OFFSET_MS).getUTCHours();
  }

  // '12/3'
  monthDay(): string {
    const [, month, day] = this.ymd.split('-');
    return `${Number(month)}/${Number(day)}`;
  }

  private weekday(): string {
    return WEEKDAYS[new Date(`${this.ymd}T00:00:00Z`).getUTCDay()];
  }

  // '12/3(목)'
  label(): string {
    return `${this.monthDay()}(${this.weekday()})`;
  }

  // '목요일'
  weekdayName(): string {
    return `${this.weekday()}요일`;
  }

  toString(): string {
    return this.ymd;
  }
}
