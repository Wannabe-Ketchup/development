import { AnalyticsTracker } from '../../../src/pomodoro/service/analytics-tracker';
import { FakeAnalyticsTracker } from './fake-analytics-tracker';
import { BadRequestException } from '@nestjs/common';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import {
  BREAK_DURATION_SECONDS,
  CYCLE_COUNT,
  FOCUS_DURATION_SECONDS,
  ROOM_MODE,
} from '@pomodoro/shared';
import { Registry } from 'prom-client';
import { Clock } from '../../../src/common/clock/clock';
import { SystemClock } from '../../../src/common/clock/system.clock';
import { Random } from '../../../src/common/random/random';
import { MetricsService } from '../../../src/metrics/metrics.service';
import { readMetricValue } from '../../metrics/read-metric-value';
import { Timer } from '../../../src/pomodoro/domain/timer.entity';
import { EnterRoomService } from '../../../src/pomodoro/service/enter-room.service';
import { RoomQueryService } from '../../../src/pomodoro/service/room-query.service';
import { RoomPresenceTracker } from '../../../src/pomodoro/service/room-presence.tracker';
import { LeaveRoomService } from '../../../src/pomodoro/service/leave-room.service';
import {
  SSE_RETRY_MS,
  SseService,
} from '../../../src/pomodoro/service/sse.service';
import { RoomRepository } from '../../../src/pomodoro/repository/room.repository';
import { InMemoryRoomRepository } from '../../../src/pomodoro/repository/in-memory.room.repository';
import { TimerScheduler } from '../../../src/pomodoro/scheduler/timer.scheduler';
import { InMemoryTimerScheduler } from '../../../src/pomodoro/scheduler/in-memory.timer.scheduler';
import { Room } from '../../../src/pomodoro/domain/room.entity';
import { Participant } from '../../../src/pomodoro/domain/participant.entity';
import { ENTRY_PATH } from '@pomodoro/shared';
import { PomodoroModule } from '../../../src/pomodoro/pomodoro.module';
import { TIMER_EVENT } from '../../../src/pomodoro/constant/timer-event.constant';
import { EMPTY_ROOM_DELETION_DELAY_SEC } from '../../../src/pomodoro/constant/room-deletion.constant';
import { TimerKey } from '../../../src/pomodoro/scheduler/timer.scheduler';

const LINK_ENTRY = { entryPath: ENTRY_PATH.LINK, deviceId: null };

const MS_PER_SECOND = 1000;
const GRACE_PERIOD_MS = SSE_RETRY_MS * 2;
const EMPTY_ROOM_RETURN = 'empty_room_return_seconds';
const NOW = new Date('2026-11-07T09:05:00.000Z');
const FIVE_MINUTES_AGO = new Date('2026-11-07T09:00:00.000Z');
const FIVE_MINUTES_SEC = 300;

class FixedRandom extends Random {
  nextInt(): number {
    return 0;
  }
}

class FixedClock extends Clock {
  now(): Date {
    return NOW;
  }
}

function restoreLeftParticipant(id: string, nickname: string): Participant {
  return Participant.restore({
    id,
    nickname,
    statusMessage: '집중 중',
    completedCycles: 2,
    joinedAt: '2026-11-07T00:00:00.000Z',
  });
}

function restoreRoomWith(
  roomId: string,
  participantIds: string[],
  capacity = 4,
  leftParticipants: Participant[] = [],
): Room {
  return Room.restore({
    roomId,
    participants: participantIds.map((id) =>
      Participant.restore({
        id,
        nickname: id,
        statusMessage: '',
        completedCycles: 0,
        joinedAt: '2026-11-07T00:00:00.000Z',
      }),
    ),
    capacity,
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
    leftParticipants,
  });
}

function restoreEmptyRoom(
  roomId: string,
  emptiedAt?: Date,
  leftParticipants: Participant[] = [],
): Room {
  return Room.restore({
    roomId,
    participants: [],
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
    leftParticipants,
    emptiedAt,
  });
}

describe('EnterRoomService', () => {
  beforeEach(() => {
    // RoomPresenceTracker가 거는 퇴장 대기 타이머가 테스트 뒤에 남지 않게 한다
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('joinRoom', () => {
    it('로그인 세션으로 방에 입장하면 그 세션의 participantId를 ID로 가진 참가자가 방에 저장된다', async () => {
      // given
      const moduleRef = await Test.createTestingModule({
        providers: [
          EnterRoomService,
          RoomQueryService,
          RoomPresenceTracker,
          LeaveRoomService,
          SseService,
          EventEmitter2,
          MetricsService,
          { provide: Registry, useValue: new Registry() },
          { provide: Clock, useClass: SystemClock },
          { provide: Random, useClass: FixedRandom },
          { provide: AnalyticsTracker, useClass: FakeAnalyticsTracker },
          { provide: TimerScheduler, useClass: InMemoryTimerScheduler },
          { provide: RoomRepository, useClass: InMemoryRoomRepository },
        ],
      }).compile();
      const roomRepository = moduleRef.get(RoomRepository);
      const service = moduleRef.get(EnterRoomService);
      const roomId = 'room-uuid-1';
      const sessionParticipantId = 'session-participant-id';
      roomRepository.save(Room.create(roomId));

      // when
      service.joinRoom(roomId, sessionParticipantId, LINK_ENTRY);

      // then
      const savedRoom = roomRepository.findById(roomId);
      expect(savedRoom?.participants.has(sessionParticipantId)).toBe(true);
    });

    it('비어 있던 방에 입장하면 삭제 예약이 취소되어 30분이 지나도 삭제되지 않는다', async () => {
      // given: 비어서 삭제 예약이 걸린 방
      const moduleRef = await Test.createTestingModule({
        imports: [EventEmitterModule.forRoot(), PomodoroModule],
      })
        .overrideProvider(Random)
        .useClass(FixedRandom)
        .compile();
      await moduleRef.init();
      const roomRepository = moduleRef.get(RoomRepository);
      const roomId = 'room-uuid-1';
      const participantId = 'session-participant-id';
      roomRepository.save(restoreEmptyRoom(roomId));
      moduleRef
        .get(TimerScheduler)
        .register(
          TimerKey.roomDeletion(roomId),
          TIMER_EVENT.ROOM_DELETION_TIMEOUT,
          { roomId },
          EMPTY_ROOM_DELETION_DELAY_SEC,
        );

      // when: 입장하고 연결을 유지한다
      moduleRef
        .get(EnterRoomService)
        .joinRoom(roomId, participantId, LINK_ENTRY);
      moduleRef
        .get(RoomPresenceTracker)
        .connectParticipant(roomId, participantId);

      // then: 예약된 타이머가 하나도 남지 않고, 30분이 지나도 방이 남는다
      expect(jest.getTimerCount()).toBe(0);
      jest.advanceTimersByTime(EMPTY_ROOM_DELETION_DELAY_SEC * MS_PER_SECOND);
      expect(roomRepository.findById(roomId)).toBeDefined();

      await moduleRef.close();
    });

    it('기억된 참여자가 돌아오면 저장소의 방에 기억해 둔 닉네임으로 참여 중이 되고, 응답에 되살림이 표시된다', async () => {
      // given
      const moduleRef = await Test.createTestingModule({
        imports: [EventEmitterModule.forRoot(), PomodoroModule],
      })
        .overrideProvider(Random)
        .useClass(FixedRandom)
        .compile();
      await moduleRef.init();
      const roomRepository = moduleRef.get(RoomRepository);
      roomRepository.save(
        restoreRoomWith('room-a', ['Q'], 4, [
          restoreLeftParticipant('left-1', '사과'),
        ]),
      );

      // when
      const response = moduleRef
        .get(EnterRoomService)
        .joinRoom('room-a', 'left-1', LINK_ENTRY);

      // then
      expect(response).toMatchObject({
        isRestored: true,
        isNicknameChanged: false,
      });
      expect(
        roomRepository.findById('room-a')?.participants.get('left-1'),
      ).toMatchObject({
        nickname: '사과',
        statusMessage: '집중 중',
      });

      await moduleRef.close();
    });

    it('입장한 뒤 연결하지 않으면 유예 시간이 지나 참여자 목록에서 빠진다', async () => {
      // given
      const moduleRef = await Test.createTestingModule({
        imports: [EventEmitterModule.forRoot(), PomodoroModule],
      })
        .overrideProvider(Random)
        .useClass(FixedRandom)
        .compile();
      await moduleRef.init();
      const roomRepository = moduleRef.get(RoomRepository);
      roomRepository.save(restoreRoomWith('room-a', ['Q']));
      moduleRef.get(EnterRoomService).joinRoom('room-a', 'P', LINK_ENTRY);

      // when
      jest.advanceTimersByTime(GRACE_PERIOD_MS);

      // then
      expect(roomRepository.findById('room-a')?.participants.has('P')).toBe(
        false,
      );

      await moduleRef.close();
    });

    describe('다른 방으로 이동', () => {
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

      it('다른 방에 있던 참여자가 새 방에 입장하면 이전 방 명단에서 바로 빠지고 이전 방 퇴장 타이머가 남지 않는다', () => {
        // given: 이전 방에서 연결이 끊겨 유예 중인 참여자
        const roomRepository = moduleRef.get(RoomRepository);
        roomRepository.save(restoreRoomWith('room-a', ['P', 'Q']));
        roomRepository.save(restoreRoomWith('room-b', []));
        moduleRef
          .get(RoomPresenceTracker)
          .registerPendingParticipant('room-a', 'P');

        // when
        moduleRef.get(EnterRoomService).joinRoom('room-b', 'P', LINK_ENTRY);

        // then: 새 방의 입장 대기 타이머 하나만 남는다
        expect(roomRepository.findById('room-a')?.participants.has('P')).toBe(
          false,
        );
        expect(roomRepository.findById('room-b')?.participants.has('P')).toBe(
          true,
        );
        expect(jest.getTimerCount()).toBe(1);
      });

      it('이미 참여 중인 방에 다시 입장하면 그 방 명단에 그대로 남는다', () => {
        // given
        const roomRepository = moduleRef.get(RoomRepository);
        roomRepository.save(restoreRoomWith('room-a', ['P', 'Q']));

        // when
        moduleRef.get(EnterRoomService).joinRoom('room-a', 'P', LINK_ENTRY);

        // then
        expect(roomRepository.findById('room-a')?.participants.has('P')).toBe(
          true,
        );
      });

      it('A에 기억되고 B에 참여 중인 참여자가 C에 입장하면 B에서 퇴장된다', () => {
        // given
        const roomRepository = moduleRef.get(RoomRepository);
        roomRepository.save(
          restoreRoomWith('room-a', ['Q'], 4, [
            restoreLeftParticipant('P', '사과'),
          ]),
        );
        roomRepository.save(restoreRoomWith('room-b', ['P', 'R']));
        roomRepository.save(restoreRoomWith('room-c', []));

        // when
        moduleRef.get(EnterRoomService).joinRoom('room-c', 'P', LINK_ENTRY);

        // then
        expect(roomRepository.findById('room-b')?.participants.has('P')).toBe(
          false,
        );
        expect(roomRepository.findById('room-c')?.participants.has('P')).toBe(
          true,
        );
      });

      it('가득 찬 방에 입장하지 못하면 이전 방에 그대로 남는다', () => {
        // given
        const roomRepository = moduleRef.get(RoomRepository);
        roomRepository.save(restoreRoomWith('room-a', ['P']));
        roomRepository.save(restoreRoomWith('room-b', ['Q'], 1));

        // when
        const enter = () =>
          moduleRef.get(EnterRoomService).joinRoom('room-b', 'P', LINK_ENTRY);

        // then
        expect(enter).toThrow(BadRequestException);
        expect(roomRepository.findById('room-a')?.participants.has('P')).toBe(
          true,
        );
      });

      it('혼자 있던 방에서 다른 방으로 옮기면 이전 방은 30분 뒤 삭제된다', () => {
        // given
        const roomRepository = moduleRef.get(RoomRepository);
        roomRepository.save(restoreRoomWith('room-a', ['P']));
        roomRepository.save(restoreRoomWith('room-b', []));

        // when
        moduleRef.get(EnterRoomService).joinRoom('room-b', 'P', LINK_ENTRY);
        jest.advanceTimersByTime(EMPTY_ROOM_DELETION_DELAY_SEC * MS_PER_SECOND);

        // then
        expect(roomRepository.findById('room-a')).toBeUndefined();
      });
    });

    describe('빈 방 복귀 시간', () => {
      let moduleRef: TestingModule;

      beforeEach(async () => {
        moduleRef = await Test.createTestingModule({
          imports: [EventEmitterModule.forRoot(), PomodoroModule],
        })
          .overrideProvider(Random)
          .useClass(FixedRandom)
          .overrideProvider(Clock)
          .useClass(FixedClock)
          .compile();
        await moduleRef.init();
      });

      afterEach(async () => {
        await moduleRef.close();
      });

      it('퇴장으로 빈 방이 된 방에 입장하면 빈 방이 된 뒤 지난 시간이 복귀 시간으로 기록된다', async () => {
        // given
        const roomId = 'room-uuid-1';
        moduleRef
          .get(RoomRepository)
          .save(restoreEmptyRoom(roomId, FIVE_MINUTES_AGO));

        // when
        moduleRef
          .get(EnterRoomService)
          .joinRoom(roomId, 'participant-1', LINK_ENTRY);

        // then
        const registry = moduleRef.get(Registry);
        expect(
          await readMetricValue(
            registry,
            EMPTY_ROOM_RETURN,
            { restored: 'false' },
            `${EMPTY_ROOM_RETURN}_sum`,
          ),
        ).toBe(FIVE_MINUTES_SEC);
      });

      it('퇴장으로 빈 방이 된 방에 기억된 참여자가 돌아오면 복귀 시간이 restored="true"로 기록된다', async () => {
        // given
        const roomId = 'room-uuid-1';
        moduleRef
          .get(RoomRepository)
          .save(
            restoreEmptyRoom(roomId, FIVE_MINUTES_AGO, [
              restoreLeftParticipant('left-1', '사과'),
            ]),
          );

        // when
        moduleRef.get(EnterRoomService).joinRoom(roomId, 'left-1', LINK_ENTRY);

        // then
        const registry = moduleRef.get(Registry);
        expect(
          await readMetricValue(
            registry,
            EMPTY_ROOM_RETURN,
            { restored: 'true' },
            `${EMPTY_ROOM_RETURN}_sum`,
          ),
        ).toBe(FIVE_MINUTES_SEC);
      });

      it('입장한 적 없는 방에 처음 입장하면 복귀 시간이 기록되지 않는다', async () => {
        // given
        const roomId = 'room-uuid-1';
        moduleRef.get(RoomRepository).save(restoreEmptyRoom(roomId));

        // when
        moduleRef
          .get(EnterRoomService)
          .joinRoom(roomId, 'participant-1', LINK_ENTRY);

        // then
        const registry = moduleRef.get(Registry);
        expect(
          await readMetricValue(
            registry,
            EMPTY_ROOM_RETURN,
            {},
            `${EMPTY_ROOM_RETURN}_count`,
          ),
        ).toBe(0);
      });
    });

    describe('분석 이벤트', () => {
      async function createModule(
        tracker: new () => AnalyticsTracker,
      ): Promise<TestingModule> {
        const moduleRef = await Test.createTestingModule({
          imports: [EventEmitterModule.forRoot(), PomodoroModule],
        })
          .overrideProvider(Clock)
          .useClass(FixedClock)
          .overrideProvider(AnalyticsTracker)
          .useClass(tracker)
          .compile();
        await moduleRef.init();
        return moduleRef;
      }

      it('새로 입장하면 입장 이벤트를 한 번 보낸다', async () => {
        // given
        const moduleRef = await createModule(FakeAnalyticsTracker);
        const roomId = 'room-uuid-1';
        moduleRef.get(RoomRepository).save(Room.create(roomId));

        // when
        moduleRef.get(EnterRoomService).joinRoom(roomId, 'participant-1', {
          entryPath: ENTRY_PATH.CREATE,
          deviceId: 'device-1',
        });

        // then
        const tracker = moduleRef.get<FakeAnalyticsTracker>(AnalyticsTracker);
        expect(tracker.events).toHaveLength(1);
        expect(tracker.events[0]).toMatchObject({
          name: 'room_joined',
          deviceId: 'device-1',
          properties: { entry_path: ENTRY_PATH.CREATE, is_restored: false },
        });
        await moduleRef.close();
      });

      it('이미 참여 중인 참여자의 입장 요청에는 입장 이벤트를 보내지 않는다', async () => {
        // given
        const moduleRef = await createModule(FakeAnalyticsTracker);
        const roomId = 'room-uuid-1';
        moduleRef
          .get(RoomRepository)
          .save(restoreRoomWith(roomId, ['participant-1']));

        // when
        moduleRef
          .get(EnterRoomService)
          .joinRoom(roomId, 'participant-1', LINK_ENTRY);

        // then
        const tracker = moduleRef.get<FakeAnalyticsTracker>(AnalyticsTracker);
        expect(tracker.events).toHaveLength(0);
        await moduleRef.close();
      });
    });
  });
});
