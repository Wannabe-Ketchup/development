// 요약을 만들지 못한 이유를 사람이 읽는 한 문장으로 담는다. URL·로그 원문·ID를 넣지 않는다
export class SummaryFailedError extends Error {
  constructor(readonly reason: string) {
    super(reason);
    this.name = 'SummaryFailedError';
  }
}
