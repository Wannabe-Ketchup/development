import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { S3Client } from '@aws-sdk/client-s3';
import {
  BREAK_DURATION_SECONDS,
  CYCLE_COUNT,
  type CreateRoomResponse,
  FOCUS_DURATION_SECONDS,
  ROOM_MODE,
  type RoomMode,
} from '@pomodoro/shared';
import { AppModule } from '../../../src/app.module';
import { SessionConfig } from '../../../src/auth/config/session.config';
import { Clock } from '../../../src/common/clock/clock';
import type { Notification } from '../../../src/common/notification/notification';
import { NotificationSender } from '../../../src/common/notification/notification-sender';
import { Random } from '../../../src/common/random/random';
import { LoadS3MusicService } from '../../../src/music/service/load-s3-music.service';
import { FeedbackMailTransport } from '../../../src/feedback/config/mail-transport.provider';
import { FeedbackUploadDirectory } from '../../../src/feedback/config/feedback-upload-directory';
import { JoinRoomResponse } from '../../../src/pomodoro/dto/join-room-response.dto';
import { InviteCode } from '../../../src/pomodoro/domain/invite-code';
import { InviteCodeRepository } from '../../../src/pomodoro/repository/invite-code.repository';
import { RoomRepository } from '../../../src/pomodoro/repository/room.repository';
import { Room } from '../../../src/pomodoro/domain/room.entity';
import { Participant } from '../../../src/pomodoro/domain/participant.entity';
import { Timer } from '../../../src/pomodoro/domain/timer.entity';

const NOW = new Date('2026-10-17T09:10:00.000Z');

class FixedClock extends Clock {
  now(): Date {
    return NOW;
  }
}

// 항상 첫 문자(A)만 골라 초대코드가 AAAAAA로 고정된다
class FixedRandom extends Random {
  nextInt(): number {
    return 0;
  }
}

// 보낸 알림을 기록만 한다
class RecordingNotificationSender extends NotificationSender {
  readonly sent: Notification[] = [];

  send(notification: Notification): Promise<void> {
    this.sent.push(notification);
    return Promise.resolve();
  }
}

function restoreRoom(props: {
  roomId: string;
  participantIds: string[];
  mode: RoomMode;
  currentCycle: number;
  timer: Timer;
}): Room {
  return Room.restore({
    roomId: props.roomId,
    participants: props.participantIds.map((participantId) =>
      Participant.create(participantId, '케첩', '2026-10-17T08:50:00.000Z'),
    ),
    capacity: 4,
    timer: props.timer,
    mode: props.mode,
    currentCycle: props.currentCycle,
  });
}

function idleTimer(): Timer {
  return Timer.restore({
    status: 'IDLE',
    focusTimeSec: FOCUS_DURATION_SECONDS,
    breakTimeSec: BREAK_DURATION_SECONDS,
    totalCycle: CYCLE_COUNT,
    timerStartedAt: null,
    remainingTimeSec: FOCUS_DURATION_SECONDS,
  });
}

describe('PomodoroController', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    // S3는 외부 시스템이라 대체한다. 실제 클라이언트는 AWS 환경변수를 요구하고, 부트스트랩 때 S3를 호출한다.
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(S3Client)
      .useValue({})
      .overrideProvider(LoadS3MusicService)
      .useValue({})
      .overrideProvider(FeedbackMailTransport)
      .useValue(
        new FeedbackMailTransport({
          sendMail: jest.fn(),
          verify: jest.fn().mockResolvedValue(true),
        }),
      )
      .overrideProvider(FeedbackUploadDirectory)
      .useValue({})
      .overrideProvider(Clock)
      .useClass(FixedClock)
      .overrideProvider(Random)
      .useClass(FixedRandom)
      .overrideProvider(NotificationSender)
      .useClass(RecordingNotificationSender)
      .compile();

    app = moduleRef.createNestApplication();
    SessionConfig.of({
      secret: 'test-session-secret',
      isProduction: false,
    }).apply(app);
    await app.init();
  });

  // 시작으로 등록된 세션 타이머는 app.close()에서 정리된다
  afterEach(async () => {
    await app.close();
  });

  describe('POST /pomodoro/room', () => {
    it('방을 만들면 방 ID가 담긴 방 생성 알림이 전송된다', async () => {
      // given
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);

      // when
      const response = await agent.post('/pomodoro/room').expect(201);

      // then
      const { roomId } = response.body as CreateRoomResponse;
      const sender = app.get<RecordingNotificationSender>(NotificationSender);
      expect(sender.sent).toEqual([
        {
          title: '새 뽀모도로 방을 만들었어요!',
          fields: [{ name: '방 ID', value: roomId }],
        },
      ]);
    });

    it('초대코드를 발급하지 못하면 503을 응답한다', async () => {
      // given
      app
        .get(InviteCodeRepository)
        .save('other-room', InviteCode.restore('AAAAAA'));
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);

      // when & then
      await agent.post('/pomodoro/room').expect(503);
    });
  });

  describe('POST /pomodoro/room/:roomId/participant', () => {
    it('방 ID 자리에 초대코드를 넣으면 404를 응답한다', async () => {
      // given
      const roomId = 'room-uuid-1';
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      app.get(InviteCodeRepository).save(roomId, InviteCode.restore('K7P2QX'));
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);

      // when & then
      await agent.post('/pomodoro/room/K7P2QX/participant').expect(404);
    });

    it('입장 요청의 기기 ID가 UUID가 아니면 400을 응답한다', async () => {
      // given
      const roomId = 'room-uuid-1';
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);

      // when & then
      await agent
        .post(`/pomodoro/room/${roomId}/participant`)
        .send({ deviceId: 'not-a-uuid' })
        .expect(400);
    });

    it('이전 화면처럼 본문 없이 입장을 요청해도 201을 응답한다', async () => {
      // given
      const roomId = 'room-uuid-1';
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);

      // when & then
      await agent.post(`/pomodoro/room/${roomId}/participant`).expect(201);
    });
  });

  describe('POST /pomodoro/room/participant/invite-code', () => {
    it('초대코드로 입장하면 201과 그 방의 roomId가 담긴 방 정보를 응답한다', async () => {
      // given
      const roomId = 'room-uuid-1';
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      app.get(InviteCodeRepository).save(roomId, InviteCode.restore('K7P2QX'));
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);

      // when
      const response = await agent
        .post('/pomodoro/room/participant/invite-code')
        .send({ inviteCode: 'K7P2QX' })
        .expect(201);

      // then
      expect((response.body as JoinRoomResponse).room.roomId).toBe(roomId);
    });

    it('없는 초대코드로 입장하면 404를 응답한다', async () => {
      // given
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);

      // when & then
      await agent
        .post('/pomodoro/room/participant/invite-code')
        .send({ inviteCode: 'K7P2QX' })
        .expect(404);
    });
  });

  describe('GET /pomodoro/room/:roomId/invite-code', () => {
    function prepareRoom(roomId: string) {
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      app.get(InviteCodeRepository).save(roomId, InviteCode.restore('K3TQ7M'));
    }

    it('방 참여자가 요청하면 200과 초대코드를 응답한다', async () => {
      // given
      const roomId = 'room-uuid-1';
      prepareRoom(roomId);
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);
      await agent.post(`/pomodoro/room/${roomId}/participant`).expect(201);

      // when
      const response = await agent
        .get(`/pomodoro/room/${roomId}/invite-code`)
        .expect(200);

      // then
      expect(response.body).toEqual({ inviteCode: 'K3TQ7M' });
    });

    it('방 참여자가 아니면 404를 응답한다', async () => {
      // given
      const roomId = 'room-uuid-1';
      prepareRoom(roomId);
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);

      // when & then
      await agent.get(`/pomodoro/room/${roomId}/invite-code`).expect(404);
    });
  });

  describe('POST /pomodoro/room/:roomId/participant/pomodoro-start', () => {
    it('대기 중인 방의 참가자가 시작하면 204를 응답한다', async () => {
      // given
      const roomId = 'room-uuid-1';
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);
      await agent.post(`/pomodoro/room/${roomId}/participant`).expect(201);

      // when & then
      await agent
        .post(`/pomodoro/room/${roomId}/participant/pomodoro-start`)
        .expect(204);
    });

    it('존재하지 않는 방이면 404를 응답한다', async () => {
      // given
      const unknownRoomId = 'unknown-room';
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);

      // when & then
      await agent
        .post(`/pomodoro/room/${unknownRoomId}/participant/pomodoro-start`)
        .expect(404);
    });

    it('이미 진행 중인 방이면 409를 응답한다', async () => {
      // given
      const roomId = 'room-uuid-1';
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);
      const enterResponse = await agent
        .post(`/pomodoro/room/${roomId}/participant`)
        .expect(201);
      // 세션의 참가자 id는 서버가 발급하므로 입장 응답에서 받아 진행 중인 방을 만든다
      const { participant } = enterResponse.body as {
        participant: { id: string };
      };
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [participant.id],
          mode: ROOM_MODE.FOCUS,
          currentCycle: 1,
          timer: Timer.restore({
            status: 'RUNNING',
            focusTimeSec: FOCUS_DURATION_SECONDS,
            breakTimeSec: BREAK_DURATION_SECONDS,
            totalCycle: CYCLE_COUNT,
            timerStartedAt: '2026-10-17T09:00:00.000Z',
            remainingTimeSec: FOCUS_DURATION_SECONDS,
          }),
        }),
      );

      // when & then
      await agent
        .post(`/pomodoro/room/${roomId}/participant/pomodoro-start`)
        .expect(409);
    });
  });

  describe('PUT /pomodoro/room/:roomId/participant/timer-duration', () => {
    async function enterIdleRoom(): Promise<{
      agent: ReturnType<typeof request.agent>;
      roomId: string;
      participantId: string;
    }> {
      const roomId = 'room-uuid-1';
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      const enterResponse = await agent
        .post(`/pomodoro/room/${roomId}/participant`)
        .expect(201);
      // 세션의 참가자 id는 서버가 발급하므로 입장 응답에서 받는다
      const { participant } = enterResponse.body as {
        participant: { id: string };
      };
      return { agent, roomId, participantId: participant.id };
    }

    it('대기 중인 방의 시간을 바꾸면 204를 응답한다', async () => {
      // given
      const { agent, roomId } = await enterIdleRoom();

      // when & then
      await agent
        .put(`/pomodoro/room/${roomId}/participant/timer-duration`)
        .send({ focusMinutes: 30, breakMinutes: 10 })
        .expect(204);
    });

    it('진행 중인 방의 시간을 바꾸려 하면 409를 응답한다', async () => {
      // given
      const { agent, roomId, participantId } = await enterIdleRoom();
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [participantId],
          mode: ROOM_MODE.FOCUS,
          currentCycle: 1,
          timer: Timer.restore({
            status: 'RUNNING',
            focusTimeSec: FOCUS_DURATION_SECONDS,
            breakTimeSec: BREAK_DURATION_SECONDS,
            totalCycle: CYCLE_COUNT,
            timerStartedAt: '2026-10-17T09:00:00.000Z',
            remainingTimeSec: FOCUS_DURATION_SECONDS,
          }),
        }),
      );

      // when & then
      await agent
        .put(`/pomodoro/room/${roomId}/participant/timer-duration`)
        .send({ focusMinutes: 30, breakMinutes: 10 })
        .expect(409);
    });

    it('범위 밖 시간을 보내면 400을 응답한다', async () => {
      // given
      const { agent, roomId } = await enterIdleRoom();

      // when & then
      await agent
        .put(`/pomodoro/room/${roomId}/participant/timer-duration`)
        .send({ focusMinutes: 65, breakMinutes: 10 })
        .expect(400);
    });
  });

  describe.each([
    {
      action: 'pomodoro-pause',
      okName: '진행 중인 방의 참가자가 일시정지하면 204를 응답한다',
      conflictName: '이미 일시정지 중인 방이면 409를 응답한다',
      okStatus: 'RUNNING' as const,
      conflictStatus: 'PAUSED' as const,
    },
    {
      action: 'pomodoro-resume',
      okName: '일시정지 중인 방의 참가자가 재개하면 204를 응답한다',
      conflictName: '진행 중인 방이면 409를 응답한다',
      okStatus: 'PAUSED' as const,
      conflictStatus: 'RUNNING' as const,
    },
  ])(
    'POST /pomodoro/room/:roomId/participant/$action',
    ({ action, okName, conflictName, okStatus, conflictStatus }) => {
      // 진행 중 타이머는 고정 시각(09:10) 기준으로 집중 15분이 남아 있다
      function timerOf(status: 'RUNNING' | 'PAUSED'): Timer {
        return Timer.restore({
          status,
          focusTimeSec: FOCUS_DURATION_SECONDS,
          breakTimeSec: BREAK_DURATION_SECONDS,
          totalCycle: CYCLE_COUNT,
          timerStartedAt:
            status === 'RUNNING' ? '2026-10-17T09:00:00.000Z' : null,
          remainingTimeSec: FOCUS_DURATION_SECONDS,
        });
      }

      async function enterRoomWith(
        status: 'RUNNING' | 'PAUSED',
      ): Promise<{ agent: ReturnType<typeof request.agent>; roomId: string }> {
        const roomId = 'room-uuid-1';
        const agent = request.agent(app.getHttpServer());
        await agent.post('/auth/login/guest').expect(204);
        app.get(RoomRepository).save(
          restoreRoom({
            roomId,
            participantIds: [],
            mode: ROOM_MODE.IDLE,
            currentCycle: 0,
            timer: idleTimer(),
          }),
        );
        const enterResponse = await agent
          .post(`/pomodoro/room/${roomId}/participant`)
          .expect(201);
        // 세션의 참가자 id는 서버가 발급하므로 입장 응답에서 받아 원하는 상태의 방을 만든다
        const { participant } = enterResponse.body as {
          participant: { id: string };
        };
        app.get(RoomRepository).save(
          restoreRoom({
            roomId,
            participantIds: [participant.id],
            mode: ROOM_MODE.FOCUS,
            currentCycle: 1,
            timer: timerOf(status),
          }),
        );
        return { agent, roomId };
      }

      it(okName, async () => {
        // given
        const { agent, roomId } = await enterRoomWith(okStatus);

        // when & then
        await agent
          .post(`/pomodoro/room/${roomId}/participant/${action}`)
          .expect(204);
      });

      it(conflictName, async () => {
        // given
        const { agent, roomId } = await enterRoomWith(conflictStatus);

        // when & then
        await agent
          .post(`/pomodoro/room/${roomId}/participant/${action}`)
          .expect(409);
      });
    },
  );

  describe('POST /pomodoro/room/:roomId/participant/pomodoro-reset', () => {
    it('리셋 요청은 204로 응답한다', async () => {
      // given
      const roomId = 'room-uuid-1';
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      const enterResponse = await agent
        .post(`/pomodoro/room/${roomId}/participant`)
        .expect(201);
      const { participant } = enterResponse.body as {
        participant: { id: string };
      };
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [participant.id],
          mode: ROOM_MODE.FOCUS,
          currentCycle: 1,
          timer: Timer.restore({
            status: 'RUNNING',
            focusTimeSec: FOCUS_DURATION_SECONDS,
            breakTimeSec: BREAK_DURATION_SECONDS,
            totalCycle: CYCLE_COUNT,
            timerStartedAt: '2026-10-17T09:00:00.000Z',
            remainingTimeSec: FOCUS_DURATION_SECONDS,
          }),
        }),
      );

      // when & then
      await agent
        .post(`/pomodoro/room/${roomId}/participant/pomodoro-reset`)
        .expect(204);
    });
  });

  describe('POST /pomodoro/room/:roomId/participant/gift-box-open', () => {
    it('방 참가자가 선물 상자를 열면 200과 입은 옷을 응답한다', async () => {
      // given
      const roomId = 'room-uuid-1';
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);
      await agent.post(`/pomodoro/room/${roomId}/participant`).expect(201);

      // when
      const response = await agent
        .post(`/pomodoro/room/${roomId}/participant/gift-box-open`)
        .expect(200);

      // then
      // 고정 난수가 첫 번째 옷을 고른다
      expect(response.body).toEqual({ wearable: 'TREE' });
    });

    it('방에 들어가지 않은 참가자가 선물 상자를 열면 404를 응답한다', async () => {
      // given
      const roomId = 'room-uuid-1';
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);

      // when & then
      await agent
        .post(`/pomodoro/room/${roomId}/participant/gift-box-open`)
        .expect(404);
    });
  });

  describe('POST /pomodoro/room/:roomId/chat-message', () => {
    const roomId = 'room-uuid-1';
    const clientMessageIdOf = (seed: number): string =>
      `00000000-0000-4000-8000-${String(seed).padStart(12, '0')}`;

    // 게스트로 로그인해 빈 방에 들어간 agent와 그 참여자
    async function enterRoom() {
      app.get(RoomRepository).save(
        restoreRoom({
          roomId,
          participantIds: [],
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
        }),
      );
      const agent = request.agent(app.getHttpServer());
      await agent.post('/auth/login/guest').expect(204);
      const enterResponse = await agent
        .post(`/pomodoro/room/${roomId}/participant`)
        .expect(201);
      const { participant } = enterResponse.body as JoinRoomResponse;
      return { agent, participant };
    }

    // 고정 시계라 모두 같은 시각에 보낸 메시지가 된다
    async function sendMessages(
      agent: ReturnType<typeof request.agent>,
      count: number,
    ): Promise<void> {
      for (let seed = 1; seed <= count; seed += 1) {
        await agent
          .post(`/pomodoro/room/${roomId}/chat-message`)
          .send({ clientMessageId: clientMessageIdOf(seed), content: '안녕' })
          .expect(201);
      }
    }

    it('방 참여자가 메시지를 보내면 201과 clientMessageId를 뺀 저장된 메시지를 응답한다', async () => {
      // given
      const { agent, participant } = await enterRoom();

      // when
      const response = await agent
        .post(`/pomodoro/room/${roomId}/chat-message`)
        .send({ clientMessageId: clientMessageIdOf(1), content: '안녕하세요' })
        .expect(201);

      // then
      expect(response.body).toEqual({
        id: 1,
        senderId: participant.id,
        nickname: participant.nickname,
        content: '안녕하세요',
        sentAt: NOW.toISOString(),
      });
    });

    it('clientMessageId가 UUID가 아니면 400을 응답한다', async () => {
      // given
      const { agent } = await enterRoom();

      // when & then
      await agent
        .post(`/pomodoro/room/${roomId}/chat-message`)
        .send({ clientMessageId: 'not-a-uuid', content: '안녕하세요' })
        .expect(400);
    });

    it('10초 안에 10건을 보낸 참여자가 또 보내면 429를 응답한다', async () => {
      // given
      const { agent } = await enterRoom();
      await sendMessages(agent, 10);

      // when & then
      await agent
        .post(`/pomodoro/room/${roomId}/chat-message`)
        .send({ clientMessageId: clientMessageIdOf(11), content: '안녕' })
        .expect(429);
    });
  });
});
