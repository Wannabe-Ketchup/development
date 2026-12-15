import { Crowd } from './crowd';
import { KstDay } from './kst-day';
import { NotableRooms } from './notable-rooms';
import { RoomFunnel } from './room-funnel';
import { RoomLogEvents } from './room-log-events';
import { RoomShape } from './room-shape';
import { TimerDefaults } from './room-timeline';
import { RoomTimelines } from './room-timelines';

// 하루 요약. asOf까지 남은 로그만 쓴다
export class DaySummary {
  private constructor(
    private readonly targetDay: KstDay,
    private readonly roomFunnel: RoomFunnel,
    private readonly roomShape: RoomShape,
    private readonly roomCrowd: Crowd,
    private readonly notableRooms: NotableRooms,
    private readonly restarts: Date[],
  ) {}

  static of(props: {
    events: RoomLogEvents;
    day: KstDay;
    asOf: Date;
    defaults: TimerDefaults;
  }): DaySummary {
    const { events, day, asOf, defaults } = props;
    const rooms = RoomTimelines.from(events, asOf).createdOn(day);
    return new DaySummary(
      day,
      RoomFunnel.of(rooms),
      RoomShape.of(rooms, defaults),
      Crowd.of({ events, day }),
      NotableRooms.of(rooms, day),
      events
        .serverStarts()
        .filter((start) => day.contains(start) && start <= asOf),
    );
  }

  static restore(props: {
    day: KstDay;
    funnel: RoomFunnel;
    shape: RoomShape;
    crowd: Crowd;
    notable: NotableRooms;
    serverRestarts: Date[];
  }): DaySummary {
    return new DaySummary(
      props.day,
      props.funnel,
      props.shape,
      props.crowd,
      props.notable,
      props.serverRestarts,
    );
  }

  day(): KstDay {
    return this.targetDay;
  }

  funnel(): RoomFunnel {
    return this.roomFunnel;
  }

  shape(): RoomShape {
    return this.roomShape;
  }

  crowd(): Crowd {
    return this.roomCrowd;
  }

  notable(): NotableRooms {
    return this.notableRooms;
  }

  // 안내 문구용. 그날 KST 안의 서버 시작
  serverRestartsOn(): Date[] {
    return this.restarts;
  }
}
