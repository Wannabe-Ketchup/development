import { KstDay } from './kst-day';
import { RoomLogEvents } from './room-log-events';
import { RoomTimeline } from './room-timeline';

export class RoomTimelines {
  private constructor(private readonly timelines: RoomTimeline[]) {}

  // 방 생성 로그가 없는 방(조회 기간 앞에서 만들어진 방)은 만든 날을 알 수 없어 뺀다
  static from(events: RoomLogEvents, asOf: Date): RoomTimelines {
    const serverStarts = events.serverStarts();
    const timelines: RoomTimeline[] = [];
    for (const roomEvents of events.byRoom().values()) {
      const created = roomEvents.find((event) => event.kind === 'room_created');
      if (!created) continue;
      timelines.push(
        RoomTimeline.of({
          createdAt: created.at,
          events: roomEvents,
          serverStarts,
          asOf,
        }),
      );
    }
    return new RoomTimelines(timelines);
  }

  // 방은 만든 날에 한 번만 센다. 자정을 넘겨 이어진 방도 만든 날에 속한다
  createdOn(day: KstDay): RoomTimeline[] {
    return this.timelines.filter((timeline) =>
      day.contains(timeline.createdAt()),
    );
  }
}
