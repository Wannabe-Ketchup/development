import { RoomTimeline, TimerDefaults } from './room-timeline';

export interface RoomShapeValues {
  aloneRooms: number;
  togetherBySize: Array<{ people: number; rooms: number }>;
  alonePeople: number;
  togetherPeople: number;
  medianFocusFinished: number | undefined;
  medianStayedMinutes: number | undefined;
  customDurationRooms: number;
  resetRooms: number;
  resetForCustomRooms: number;
  chatRooms: number;
  chats: number;
  giftBoxPeople: number;
  giftBoxOpens: number;
}

// 어제 만든 방 안의 모습. "보통"은 중앙값이다
export class RoomShape {
  private constructor(private readonly values: RoomShapeValues) {}

  static of(rooms: RoomTimeline[], defaults: TimerDefaults): RoomShape {
    const entered = rooms.filter((room) => room.wasEntered());
    const roomsBySize = new Map<number, number>();
    let aloneRooms = 0;
    let alonePeople = 0;
    let togetherPeople = 0;
    for (const room of entered) {
      const size = room.maxCountedPeople();
      if (size <= 1) aloneRooms += 1;
      else roomsBySize.set(size, (roomsBySize.get(size) ?? 0) + 1);
      const together = room.togetherPeople();
      togetherPeople += together;
      alonePeople += room.countedPeople() - together;
    }
    const chatCounts = rooms.map((room) => room.chatCount());
    const giftBoxOpeners = rooms.flatMap((room) => room.giftBoxOpeners());
    return new RoomShape({
      aloneRooms,
      togetherBySize: [...roomsBySize.entries()]
        .map(([people, count]) => ({ people, rooms: count }))
        .sort((a, b) => a.people - b.people),
      alonePeople,
      togetherPeople,
      medianFocusFinished: median(
        rooms
          .map((room) => room.focusFinishedCount())
          .filter((count) => count >= 1),
      ),
      medianStayedMinutes: median(
        entered.flatMap((room) => room.stayedMinutes() ?? []),
      ),
      customDurationRooms: rooms.filter((room) =>
        room.usedCustomDuration(defaults),
      ).length,
      resetRooms: rooms.filter((room) => room.wasReset()).length,
      resetForCustomRooms: rooms.filter((room) => room.wasResetForCustom())
        .length,
      chatRooms: chatCounts.filter((count) => count > 0).length,
      chats: chatCounts.reduce((sum, count) => sum + count, 0),
      // 여러 방에서 연 사람도 한 명으로 센다
      giftBoxPeople: new Set(giftBoxOpeners).size,
      giftBoxOpens: giftBoxOpeners.length,
    });
  }

  static restore(values: RoomShapeValues): RoomShape {
    return new RoomShape(values);
  }

  aloneRooms(): number {
    return this.values.aloneRooms;
  }

  togetherRooms(): number {
    return this.values.togetherBySize.reduce(
      (sum, { rooms }) => sum + rooms,
      0,
    );
  }

  // 함께 쓴 방의 최대 인원별 방 수, 인원이 적은 순
  togetherBySize(): Array<{ people: number; rooms: number }> {
    return this.values.togetherBySize;
  }

  alonePeople(): number {
    return this.values.alonePeople;
  }

  togetherPeople(): number {
    return this.values.togetherPeople;
  }

  // 함께 쓴 사람의 비율(0~1). 사람이 없으면 undefined
  togetherPeopleRate(): number | undefined {
    const total = this.values.alonePeople + this.values.togetherPeople;
    return total === 0 ? undefined : this.values.togetherPeople / total;
  }

  medianFocusFinished(): number | undefined {
    return this.values.medianFocusFinished;
  }

  // 진행 중인 방은 뺀 머문 시간(분)의 중앙값
  medianStayedMinutes(): number | undefined {
    return this.values.medianStayedMinutes;
  }

  customDurationRooms(): number {
    return this.values.customDurationRooms;
  }

  resetRooms(): number {
    return this.values.resetRooms;
  }

  resetForCustomRooms(): number {
    return this.values.resetForCustomRooms;
  }

  // 채팅을 1건 이상 보낸 방
  chatRooms(): number {
    return this.values.chatRooms;
  }

  chats(): number {
    return this.values.chats;
  }

  giftBoxPeople(): number {
    return this.values.giftBoxPeople;
  }

  giftBoxOpens(): number {
    return this.values.giftBoxOpens;
  }
}

// 짝수 개면 가운데 두 값의 평균. 표시할 때 반올림한다
function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}
