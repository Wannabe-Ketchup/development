import { KstDay } from './kst-day';
import { RoomLogEvents } from './room-log-events';

export interface CrowdValues {
  busiestHour: number | undefined;
  visitors: number;
  peakConcurrent: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// 그날 얼마나 붐볐나. 방이 언제 만들어졌든 어제 남은 로그를 센다
export class Crowd {
  private constructor(private readonly values: CrowdValues) {}

  static of(props: { events: RoomLogEvents; day: KstDay }): Crowd {
    const { events, day } = props;
    const all = events.all();

    const createdByHour = new Map<number, number>();
    const visitors = new Set<string>();
    for (const event of all) {
      if (!day.contains(event.at)) continue;
      if (event.kind === 'room_created') {
        const hour = day.hourOf(event.at);
        createdByHour.set(hour, (createdByHour.get(hour) ?? 0) + 1);
      } else if (event.kind === 'room_entered') {
        visitors.add(event.participantId);
      }
    }
    let busiestHour: number | undefined;
    let busiestCount = 0;
    for (let hour = 0; hour < 24; hour += 1) {
      const count = createdByHour.get(hour) ?? 0;
      if (count > busiestCount) {
        busiestHour = hour;
        busiestCount = count;
      }
    }

    // 방 안에 있는 사람 집합. 0시 시작값은 그 전 24시간 로그로 만들고, 서버가 다시 시작되면 비운다
    const present = new Set<string>();
    const lookbackStart = day.startAt().getTime() - DAY_MS;
    let peakConcurrent = 0;
    for (const event of all) {
      const time = event.at.getTime();
      if (time < lookbackStart || time >= day.endAt().getTime()) continue;
      if (event.kind === 'server_started') {
        present.clear();
      } else if (event.kind === 'room_entered') {
        present.add(`${event.roomId}|${event.participantId}`);
      } else if (event.kind === 'room_left') {
        present.delete(`${event.roomId}|${event.participantId}`);
      } else if (event.kind === 'empty_room_deleted') {
        for (const key of present) {
          if (key.startsWith(`${event.roomId}|`)) present.delete(key);
        }
      }
      if (day.contains(event.at)) {
        peakConcurrent = Math.max(peakConcurrent, present.size);
      } else {
        peakConcurrent = present.size;
      }
    }
    return new Crowd({
      busiestHour,
      visitors: visitors.size,
      peakConcurrent,
    });
  }

  static restore(values: CrowdValues): Crowd {
    return new Crowd(values);
  }

  // 방 생성이 가장 많은 시각. 개수가 같으면 이른 시각
  busiestHour(): number | undefined {
    return this.values.busiestHour;
  }

  // 어제 입장 로그의 참여자 수(중복 제외)
  visitors(): number {
    return this.values.visitors;
  }

  peakConcurrent(): number {
    return this.values.peakConcurrent;
  }
}
