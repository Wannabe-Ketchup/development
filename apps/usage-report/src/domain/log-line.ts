// Loki가 돌려준 로그 한 줄. message는 winston JSON의 message 필드다
export class LogLine {
  private constructor(
    readonly at: Date,
    readonly order: bigint,
    readonly message: string,
  ) {}

  static of(props: { at: Date; order: bigint; message: string }): LogLine {
    return new LogLine(props.at, props.order, props.message);
  }
}
