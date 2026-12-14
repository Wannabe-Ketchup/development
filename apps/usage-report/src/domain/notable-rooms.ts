import { KstDay } from './kst-day';
import { RoomTimeline } from './room-timeline';

export const NOTABLE_ROOM_RULE = {
  minPeople: 3,
  minChats: 50,
  minCompletions: 2,
  maxShown: 3,
} as const;

export type NotableReason =
  | { kind: 'people'; value: number }
  | { kind: 'chats'; value: number }
  | { kind: 'completions'; value: number }
  | { kind: 'midnight' };

export interface NotableRoom {
  createdHour: number;
  people: number;
  stayedMinutes: number;
  reasons: NotableReason[];
}

// 눈에 띄는 방. 방 ID는 내보내지 않는다
export class NotableRooms {
  private constructor(private readonly list: NotableRoom[]) {}

  // 걸린 기준 수 → 머문 시간 → 먼저 만든 방 순으로 최대 3개
  static of(rooms: RoomTimeline[], day: KstDay): NotableRooms {
    const candidates = rooms.flatMap((room) => {
      const reasons = reasonsOf(room);
      if (reasons.length === 0) return [];
      return [
        {
          room,
          item: {
            createdHour: day.hourOf(room.createdAt()),
            people: room.maxCountedPeople(),
            stayedMinutes: room.stayedMinutes() ?? room.minutesUntilAsOf(),
            reasons,
          },
        },
      ];
    });
    candidates.sort(
      (a, b) =>
        b.item.reasons.length - a.item.reasons.length ||
        b.item.stayedMinutes - a.item.stayedMinutes ||
        a.room.createdAt().getTime() - b.room.createdAt().getTime(),
    );
    return new NotableRooms(
      candidates.slice(0, NOTABLE_ROOM_RULE.maxShown).map(({ item }) => item),
    );
  }

  static restore(items: NotableRoom[]): NotableRooms {
    return new NotableRooms(items);
  }

  items(): NotableRoom[] {
    return this.list;
  }
}

function reasonsOf(room: RoomTimeline): NotableReason[] {
  const reasons: NotableReason[] = [];
  const people = room.maxCountedPeople();
  if (people >= NOTABLE_ROOM_RULE.minPeople) {
    reasons.push({ kind: 'people', value: people });
  }
  const chats = room.chatCount();
  if (chats >= NOTABLE_ROOM_RULE.minChats) {
    reasons.push({ kind: 'chats', value: chats });
  }
  const completions = room.completionCount();
  if (completions >= NOTABLE_ROOM_RULE.minCompletions) {
    reasons.push({ kind: 'completions', value: completions });
  }
  if (room.crossedMidnight()) reasons.push({ kind: 'midnight' });
  return reasons;
}
