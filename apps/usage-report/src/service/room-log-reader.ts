import { LogLine } from '../domain/log-line';

export abstract class RoomLogReader {
  // 방 로그·채팅 요청·서버 시작 줄을 기간 [start, end) 안에서 모두 읽는다. 시간순 정렬은 RoomLogEvents가 한다
  abstract readLines(range: { start: Date; end: Date }): Promise<LogLine[]>;
}
