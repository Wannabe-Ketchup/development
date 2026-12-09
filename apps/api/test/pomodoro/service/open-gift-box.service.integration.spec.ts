import type { MessageEvent } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import {
  BREAK_DURATION_SECONDS,
  CYCLE_COUNT,
  FOCUS_DURATION_SECONDS,
  ROOM_MODE,
  WEARABLE,
  type Room as RoomState,
} from '@pomodoro/shared';
import { Random } from '../../../src/common/random/random';
import { PomodoroModule } from '../../../src/pomodoro/pomodoro.module';
import { OpenGiftBoxService } from '../../../src/pomodoro/service/open-gift-box.service';
import { SseService } from '../../../src/pomodoro/service/sse.service';
import { RoomRepository } from '../../../src/pomodoro/repository/room.repository';
import { Participant } from '../../../src/pomodoro/domain/participant.entity';
import { Room } from '../../../src/pomodoro/domain/room.entity';
import { Timer } from '../../../src/pomodoro/domain/timer.entity';

const ROOM_ID = 'room-1';
const PARTICIPANT_ID = 'participant-1';

// 옷 후보 중 3번째를 고른다. 트리를 입고 있어 후보는 눈사람·산타·루돌프라 루돌프가 나온다
class FixedRandom extends Random {
  nextInt(): number {
    return 2;
  }
}

function roomWithParticipant(): Room {
  return Room.restore({
    roomId: ROOM_ID,
    participants: [
      Participant.restore({
        id: PARTICIPANT_ID,
        nickname: '케첩',
        statusMessage: '',
        completedCycles: 0,
        joinedAt: '2026-12-06T09:00:00.000Z',
        wearable: WEARABLE.TREE,
      }),
    ],
    capacity: 4,
    timer: Timer.restore({
      status: 'IDLE',
      focusTimeSec: FOCUS_DURATION_SECONDS,
      breakTimeSec: BREAK_DURATION_SECONDS,
      totalCycle: CYCLE_COUNT,
      timerStartedAt: null,
      remainingTimeSec: FOCUS_DURATION_SECONDS,
    }),
    mode: ROOM_MODE.IDLE,
    currentCycle: 0,
  });
}

describe('OpenGiftBoxService', () => {
  let moduleRef: TestingModule;

  beforeEach(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot(), PomodoroModule],
    })
      .overrideProvider(Random)
      .useClass(FixedRandom)
      .compile();
    await moduleRef.init();
  });

  afterEach(async () => {
    await moduleRef.close();
  });

  describe('openGiftBox', () => {
    it('선물 상자를 열면 새로 입은 옷이 저장소의 방에 남는다', () => {
      // given
      const roomRepository = moduleRef.get(RoomRepository);
      roomRepository.save(roomWithParticipant());

      // when
      moduleRef.get(OpenGiftBoxService).openGiftBox(ROOM_ID, PARTICIPANT_ID);

      // then
      expect(
        roomRepository.findById(ROOM_ID)?.participants.get(PARTICIPANT_ID)
          ?.wearable,
      ).toBe(WEARABLE.RUDOLPH);
    });

    it('선물 상자를 열면 옷을 입은 방 상태가 room_state로 방 구독자에게 전달된다', () => {
      // given
      moduleRef.get(RoomRepository).save(roomWithParticipant());
      const published: MessageEvent[] = [];
      moduleRef
        .get(SseService)
        .subscribe(ROOM_ID)
        .subscribe((event) => published.push(event));

      // when
      moduleRef.get(OpenGiftBoxService).openGiftBox(ROOM_ID, PARTICIPANT_ID);

      // then
      expect(published).toHaveLength(1);
      expect(published[0].type).toBe('room_state');
      const roomState = published[0].data as RoomState;
      expect(roomState.participants[0].wearable).toBe(WEARABLE.RUDOLPH);
    });
  });
});
