import { KstDay } from './kst-day';
import { LogLine } from './log-line';
import {
  parseRoomLogEvent,
  RoomLogEvent,
  SAME_SECOND_ORDER,
} from './room-log-event';

// 시간순으로 정렬하고 중복을 없앤 이벤트 모음
export class RoomLogEvents {
  private constructor(private readonly events: RoomLogEvent[]) {}

  // 같은 (Loki 시각, 줄 내용)은 한 번만 쓴다. 정렬은 (시각, 같은 초 우선순위, Loki 시각 순서)
  static from(lines: LogLine[]): RoomLogEvents {
    const seen = new Set<string>();
    const parsed: Array<{ event: RoomLogEvent; order: bigint }> = [];
    for (const line of lines) {
      const key = `${line.order}|${line.message}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const event = parseRoomLogEvent(line);
      if (event) parsed.push({ event, order: line.order });
    }
    parsed.sort((a, b) => {
      const byTime = a.event.at.getTime() - b.event.at.getTime();
      if (byTime !== 0) return byTime;
      const byKind =
        SAME_SECOND_ORDER[a.event.kind] - SAME_SECOND_ORDER[b.event.kind];
      if (byKind !== 0) return byKind;
      return a.order < b.order ? -1 : a.order > b.order ? 1 : 0;
    });
    return new RoomLogEvents(parsed.map(({ event }) => event));
  }

  // 이미 시간순으로 정렬된 이벤트를 그대로 되살린다
  static restore(events: RoomLogEvent[]): RoomLogEvents {
    return new RoomLogEvents(events);
  }

  all(): RoomLogEvent[] {
    return this.events;
  }

  serverStarts(): Date[] {
    return this.events.flatMap((event) =>
      event.kind === 'server_started' ? [event.at] : [],
    );
  }

  // roomId는 계산 안에서만 쓰고 바깥으로 내보내지 않는다
  byRoom(): Map<string, RoomLogEvent[]> {
    const rooms = new Map<string, RoomLogEvent[]>();
    for (const event of this.events) {
      if (event.kind === 'server_started') continue;
      const list = rooms.get(event.roomId);
      if (list) list.push(event);
      else rooms.set(event.roomId, [event]);
    }
    return rooms;
  }

  // 서버 시작 줄을 뺀, 그날 남은 방 로그가 있는지
  hasAnyOn(day: KstDay): boolean {
    return this.events.some(
      (event) => event.kind !== 'server_started' && day.contains(event.at),
    );
  }
}
