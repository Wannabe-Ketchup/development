import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  BREAK_DURATION_SECONDS,
  CYCLE_COUNT,
  FOCUS_DURATION_SECONDS,
  ROOM_MODE,
  RUN_END_REASON,
  TIMER_USE_TRIGGER,
  WEARABLE,
  type RoomMode,
  type Wearable,
} from '@pomodoro/shared';
import { ChatMessage } from '../../../src/pomodoro/domain/chat-message.entity';
import { ChatMessages } from '../../../src/pomodoro/domain/chat-messages';
import { Room } from '../../../src/pomodoro/domain/room.entity';
import { Participant } from '../../../src/pomodoro/domain/participant.entity';
import { Timer } from '../../../src/pomodoro/domain/timer.entity';
import { Stay } from '../../../src/pomodoro/domain/stay';
import { TimerRun } from '../../../src/pomodoro/domain/timer-run';

const ROOM_ID = 'room-1';
const PARTICIPANT_ID = 'participant-1';
const ROOM_CAPACITY = 4;
const JOINED_AT = '2026-09-02T00:00:00.000Z';
const LEFT_AT = new Date('2026-09-02T01:00:00.000Z');
const FIVE_MINUTES_AFTER_LEFT = new Date('2026-09-02T01:05:00.000Z');
const FIVE_MINUTES_SEC = 300;
const RESET_AT = new Date('2026-10-17T09:30:00.000Z');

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

function runningTimer(timerStartedAt: string, remainingTimeSec: number): Timer {
  return Timer.restore({
    status: 'RUNNING',
    focusTimeSec: FOCUS_DURATION_SECONDS,
    breakTimeSec: BREAK_DURATION_SECONDS,
    totalCycle: CYCLE_COUNT,
    timerStartedAt,
    remainingTimeSec,
  });
}

function pausedTimer(remainingTimeSec: number): Timer {
  return Timer.restore({
    status: 'PAUSED',
    focusTimeSec: FOCUS_DURATION_SECONDS,
    breakTimeSec: BREAK_DURATION_SECONDS,
    totalCycle: CYCLE_COUNT,
    timerStartedAt: null,
    remainingTimeSec,
  });
}

function restoreRoom(props: {
  mode: RoomMode;
  currentCycle: number;
  timer: Timer;
  participants?: Participant[];
  chatMessages?: ChatMessages;
  leftParticipants?: Participant[];
  emptiedAt?: Date;
}): Room {
  return Room.restore({
    roomId: ROOM_ID,
    capacity: ROOM_CAPACITY,
    ...props,
    participants: props.participants ?? [
      Participant.create(PARTICIPANT_ID, '케첩', JOINED_AT),
    ],
  });
}

function restoreParticipant(id: string, completedCycles: number): Participant {
  return Participant.restore({
    id,
    nickname: '케첩',
    statusMessage: '',
    completedCycles,
    joinedAt: JOINED_AT,
  });
}

function restoreParticipantWith(props: {
  id: string;
  nickname: string;
  statusMessage?: string;
  completedCycles?: number;
  joinedAt?: string;
}): Participant {
  return Participant.restore({
    statusMessage: '',
    completedCycles: 0,
    joinedAt: JOINED_AT,
    ...props,
  });
}

const FIRST_CANDIDATE = () => 0;

describe('Room', () => {
  it('방 생성 시 기본 모드는 IDLE 이다.', () => {
    // given
    const roomId = 'roomId';

    // when
    const room = Room.create(roomId);

    // then
    expect(room.roomId).toBe(roomId);
    expect(room.participants.size).toBe(0);
    expect(room.mode).toBe(ROOM_MODE.IDLE);
  });

  it('방 생성 시 기본 사이클은 0이다.', () => {
    // given
    const roomId = 'roomId';

    // when
    const room = Room.create(roomId);

    // then
    expect(room.roomId).toBe(roomId);
    expect(room.participants.size).toBe(0);
    expect(room.currentCycle).toBe(0);
  });

  it('방 생성 시 타이머는 IDLE 상태의 기본값(집중 25분, 휴식 5분)으로 초기화된다.', () => {
    // given
    const roomId = 'roomId';

    // when
    const room = Room.create(roomId);

    // then
    expect(room.timer.status).toBe('IDLE');
    expect(room.timer.focusTimeSec).toBe(1500);
    expect(room.timer.breakTimeSec).toBe(300);
    expect(room.timer.timerStartedAt).toBeNull();
    expect(room.timer.remainingTimeSec).toBe(room.timer.focusTimeSec);
  });

  it('방에 있는 참가자는 퇴장시키면 참가자 목록에서 제거된다.', () => {
    // given
    const room = Room.create('room-1');
    const participant = Participant.create(
      'participant-1',
      'name',
      new Date().toISOString(),
    );
    room.join(participant);

    // when
    room.leave(participant.id, LEFT_AT);

    // then
    expect(room.participants.size).toBe(0);
  });

  describe('enter', () => {
    it('퇴장해 기억된 참여자가 같은 ID로 다시 들어오면 닉네임·상태 메시지·마친 바퀴 수·처음 입장 시각이 그대로다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [],
        leftParticipants: [
          restoreParticipantWith({
            id: 'left-1',
            nickname: '사과',
            statusMessage: '집중 중',
            completedCycles: 2,
            joinedAt: '2026-09-02T00:00:00.000Z',
          }),
        ],
      });

      // when
      const result = room.enter('left-1', LEFT_AT, FIRST_CANDIDATE);

      // then
      expect(result).toMatchObject({
        isRestored: true,
        isNicknameChanged: false,
      });
      expect(room.participants.get('left-1')).toMatchObject({
        nickname: '사과',
        statusMessage: '집중 중',
        completedCycles: 2,
        joinedAt: '2026-09-02T00:00:00.000Z',
      });
    });

    it('참여 중 3명과 기억된 참여자 1명이 있는 방에 새 참여자가 들어올 수 있다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [
          restoreParticipantWith({ id: 'p-1', nickname: '케첩' }),
          restoreParticipantWith({ id: 'p-2', nickname: '마요' }),
          restoreParticipantWith({ id: 'p-3', nickname: '머스터드' }),
        ],
        leftParticipants: [
          restoreParticipantWith({ id: 'left-1', nickname: '사과' }),
        ],
      });

      // when
      const result = room.enter('new-1', LEFT_AT, FIRST_CANDIDATE);

      // then
      expect(result.isRestored).toBe(false);
      expect(room.participants.size).toBe(4);
    });

    it('4명이 참여 중인 방에는 기억된 참여자도 다시 들어올 수 없다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [
          restoreParticipantWith({ id: 'p-1', nickname: '케첩' }),
          restoreParticipantWith({ id: 'p-2', nickname: '마요' }),
          restoreParticipantWith({ id: 'p-3', nickname: '머스터드' }),
          restoreParticipantWith({ id: 'p-4', nickname: '바질' }),
        ],
        leftParticipants: [
          restoreParticipantWith({ id: 'left-1', nickname: '사과' }),
        ],
      });

      // when & then
      expect(() => room.enter('left-1', LEFT_AT, FIRST_CANDIDATE)).toThrow(
        BadRequestException,
      );
    });

    it('기억된 참여자가 정원 때문에 다시 들어오지 못해도 기억은 남는다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [
          restoreParticipantWith({ id: 'p-1', nickname: '케첩' }),
          restoreParticipantWith({ id: 'p-2', nickname: '마요' }),
          restoreParticipantWith({ id: 'p-3', nickname: '머스터드' }),
          restoreParticipantWith({ id: 'p-4', nickname: '바질' }),
        ],
        leftParticipants: [
          restoreParticipantWith({ id: 'left-1', nickname: '사과' }),
        ],
      });

      // when
      expect(() => room.enter('left-1', LEFT_AT, FIRST_CANDIDATE)).toThrow(
        BadRequestException,
      );

      // then
      expect(room.hasLeftParticipant('left-1')).toBe(true);
    });

    it('돌아온 참여자의 닉네임을 다른 참여자가 쓰고 있으면 새 랜덤 닉네임을 받고, 상태 메시지·마친 바퀴 수·처음 입장 시각은 그대로다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [restoreParticipantWith({ id: 'p-1', nickname: '사과' })],
        leftParticipants: [
          restoreParticipantWith({
            id: 'left-1',
            nickname: '사과',
            statusMessage: '집중 중',
            completedCycles: 2,
            joinedAt: '2026-09-02T00:00:00.000Z',
          }),
        ],
      });

      // when
      const result = room.enter('left-1', LEFT_AT, FIRST_CANDIDATE);

      // then
      expect(result).toMatchObject({
        isRestored: true,
        isNicknameChanged: true,
      });
      expect(room.participants.get('left-1')).toMatchObject({
        nickname: '졸린토마토',
        statusMessage: '집중 중',
        completedCycles: 2,
        joinedAt: '2026-09-02T00:00:00.000Z',
      });
    });

    it('새 참여자의 랜덤 닉네임은 참여 중인 참여자와 기억된 참여자의 닉네임을 모두 피한다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [
          restoreParticipantWith({ id: 'p-1', nickname: '졸린토마토' }),
        ],
        leftParticipants: [
          restoreParticipantWith({ id: 'left-1', nickname: '배고픈토마토' }),
        ],
      });

      // when
      const result = room.enter('new-1', LEFT_AT, FIRST_CANDIDATE);

      // then
      expect(result.participant.nickname).toBe('느긋한토마토');
    });

    it('참여 중인 참여자와 기억된 참여자가 랜덤 닉네임 후보를 모두 쓰고 있으면 참여 중인 참여자의 닉네임만 피한다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [
          restoreParticipantWith({ id: 'p-1', nickname: '졸린토마토' }),
          restoreParticipantWith({ id: 'p-2', nickname: '배고픈토마토' }),
          restoreParticipantWith({ id: 'p-3', nickname: '느긋한토마토' }),
        ],
        leftParticipants: [
          restoreParticipantWith({ id: 'left-1', nickname: '즐거운토마토' }),
          restoreParticipantWith({ id: 'left-2', nickname: '멋진토마토' }),
        ],
      });

      // when
      const result = room.enter('new-1', LEFT_AT, FIRST_CANDIDATE);

      // then
      expect(result.participant.nickname).toBe('즐거운토마토');
    });
  });

  describe('isEmpty', () => {
    it('참여자가 없는 방은 비어 있다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [],
      });

      // when
      const empty = room.isEmpty();

      // then
      expect(empty).toBe(true);
    });

    it('기억된 참여자만 남은 방은 비어 있다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [],
        leftParticipants: [
          restoreParticipantWith({ id: 'left-1', nickname: '사과' }),
        ],
      });

      // when
      const empty = room.isEmpty();

      // then
      expect(empty).toBe(true);
    });

    it('참여자가 한 명이라도 있는 방은 비어 있지 않다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [restoreParticipant(PARTICIPANT_ID, 0)],
      });

      // when
      const empty = room.isEmpty();

      // then
      expect(empty).toBe(false);
    });
  });

  describe('secondsSinceEmptied', () => {
    it('마지막 참여자가 퇴장하면 그 시각부터 빈 방이 된 시간을 잰다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [restoreParticipant(PARTICIPANT_ID, 0)],
      });

      // when
      room.leave(PARTICIPANT_ID, LEFT_AT);

      // then
      expect(room.secondsSinceEmptied(FIVE_MINUTES_AFTER_LEFT)).toBe(
        FIVE_MINUTES_SEC,
      );
    });

    it('참여자가 남아 있으면 퇴장해도 빈 방이 된 시간을 재지 않는다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [
          restoreParticipant(PARTICIPANT_ID, 0),
          restoreParticipant('participant-2', 0),
        ],
      });

      // when
      room.leave(PARTICIPANT_ID, LEFT_AT);

      // then
      expect(room.secondsSinceEmptied(FIVE_MINUTES_AFTER_LEFT)).toBeUndefined();
    });

    it('이미 빈 방에 늦은 퇴장이 와도 빈 방이 된 시각은 바뀌지 않는다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [],
        emptiedAt: LEFT_AT,
      });

      // when
      room.leave(PARTICIPANT_ID, FIVE_MINUTES_AFTER_LEFT);

      // then
      expect(room.secondsSinceEmptied(FIVE_MINUTES_AFTER_LEFT)).toBe(
        FIVE_MINUTES_SEC,
      );
    });

    it('빈 방에 다시 입장하면 빈 방이 된 시각이 지워진다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [],
        emptiedAt: LEFT_AT,
      });

      // when
      room.join(restoreParticipant(PARTICIPANT_ID, 0));

      // then
      expect(room.secondsSinceEmptied(FIVE_MINUTES_AFTER_LEFT)).toBeUndefined();
    });
  });

  describe('wasEmptiedByLeaving', () => {
    it('퇴장으로 빈 방이 된 방은 입장한 적 있는 방이다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [],
        emptiedAt: LEFT_AT,
      });

      // when
      const emptiedByLeaving = room.wasEmptiedByLeaving();

      // then
      expect(emptiedByLeaving).toBe(true);
    });

    it('만든 뒤 아무도 입장하지 않은 방은 퇴장으로 빈 방이 된 방이 아니다', () => {
      // when
      const room = Room.create(ROOM_ID);

      // then
      expect(room.wasEmptiedByLeaving()).toBe(false);
    });
  });

  it('참가자는 방의 정원이 비어있으면 방에 참가할 수 있다.', () => {
    // given
    const roomId = 'roomId';
    const participantId = 'A';
    const nickname = '케첩';
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const room = Room.create(roomId);
    const participant = Participant.create(participantId, nickname, joinedAt);

    // when
    room.join(participant);

    // then
    const expectedSize = 1;
    expect(room.participants.size).toBe(expectedSize);
    expect(room.participants.get(participantId)).toBe(participant);
  });

  it('방의 정원이 모두 찼을 때 새로운 참가자가 입장하면 예외가 발생한다.', () => {
    // given
    const roomId = 'roomId';
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const room = Room.create(roomId);
    const participant1 = Participant.create('1', 'name1', joinedAt);
    const participant2 = Participant.create('2', 'name2', joinedAt);
    const participant3 = Participant.create('3', 'name3', joinedAt);
    const participant4 = Participant.create('4', 'name4', joinedAt);
    room.join(participant1);
    room.join(participant2);
    room.join(participant3);
    room.join(participant4);

    const newParticipant = Participant.create('5', 'name5', joinedAt);

    // when & then
    expect(() => room.join(newParticipant)).toThrow(BadRequestException);
  });

  it('정원이 찬 방에서 참가자가 나가면 새 참가자가 들어올 수 있다 (CAP-02)', () => {
    // given
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const room = Room.create('roomId');
    room.join(Participant.create('1', 'name1', joinedAt));
    room.join(Participant.create('2', 'name2', joinedAt));
    room.join(Participant.create('3', 'name3', joinedAt));
    room.join(Participant.create('4', 'name4', joinedAt));
    const newParticipant = Participant.create('5', 'name5', joinedAt);

    // when
    room.leave('1', LEFT_AT);
    room.join(newParticipant);

    // then
    const expectedSize = 4;
    expect(room.participants.size).toBe(expectedSize);
    expect(room.participants.get('5')).toBe(newParticipant);
  });

  it('같은 방의 다른 참가자가 쓰지 않는 닉네임이면 변경할 수 있다.', () => {
    // given
    const roomId = 'roomId';
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const participantId = 'A';
    const room = Room.create(roomId);
    room.join(Participant.create(participantId, '케첩', joinedAt));
    room.join(Participant.create('B', '머스타드', joinedAt));
    const newNickname = '마요';

    // when
    room.changeNickname(participantId, newNickname);

    // then
    const expectedNickname = '마요';
    expect(room.participants.get(participantId)?.nickname).toBe(
      expectedNickname,
    );
  });

  it('같은 방의 다른 참가자가 쓰는 닉네임으로는 변경할 수 없다.', () => {
    // given
    const roomId = 'roomId';
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const participantId = 'A';
    const room = Room.create(roomId);
    room.join(Participant.create(participantId, '케첩', joinedAt));
    room.join(Participant.create('B', '머스타드', joinedAt));
    const newNickname = '머스타드';

    // when & then
    const expectedMessage = '이미 사용 중인 닉네임입니다.';
    expect(() => room.changeNickname(participantId, newNickname)).toThrow(
      expectedMessage,
    );
  });

  it('본인의 현재 닉네임으로 변경하는 경우 중복으로 처리하지 않는다.', () => {
    // given
    const roomId = 'roomId';
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const participantId = 'A';
    const room = Room.create(roomId);
    room.join(Participant.create(participantId, '케첩', joinedAt));
    room.join(Participant.create('B', '머스타드', joinedAt));
    const newNickname = '케첩';

    // when
    room.changeNickname(participantId, newNickname);

    // then
    const expectedNickname = '케첩';
    expect(room.participants.get(participantId)?.nickname).toBe(
      expectedNickname,
    );
  });

  it('중복된 닉네임 변경이 거절되면 두 참가자의 닉네임이 그대로 유지된다.', () => {
    // given
    const roomId = 'roomId';
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const requesterId = 'A';
    const ownerId = 'B';
    const room = Room.create(roomId);
    room.join(Participant.create(requesterId, '케첩', joinedAt));
    room.join(Participant.create(ownerId, '머스타드', joinedAt));
    const newNickname = '머스타드';

    // when
    expect(() => room.changeNickname(requesterId, newNickname)).toThrow(
      BadRequestException,
    );

    // then
    const expectedRequesterNickname = '케첩';
    const expectedOwnerNickname = '머스타드';
    expect(room.participants.get(requesterId)?.nickname).toBe(
      expectedRequesterNickname,
    );
    expect(room.participants.get(ownerId)?.nickname).toBe(
      expectedOwnerNickname,
    );
  });

  it('방에 없는 참가자의 닉네임은 변경할 수 없다.', () => {
    // given
    const roomId = 'roomId';
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const room = Room.create(roomId);
    room.join(Participant.create('A', '케첩', joinedAt));
    const unknownParticipantId = 'Z';
    const newNickname = '마요';

    // when & then
    const expectedMessage = '방에 존재하지 않는 참가자입니다.';
    expect(() =>
      room.changeNickname(unknownParticipantId, newNickname),
    ).toThrow(expectedMessage);
  });

  it('다른 방의 참가자가 쓰는 닉네임으로는 변경할 수 있다.', () => {
    // given
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const participantId = 'B';
    const room1 = Room.create('roomId1');
    room1.join(Participant.create('A', '케첩', joinedAt));
    const room2 = Room.create('roomId2');
    room2.join(Participant.create(participantId, '머스타드', joinedAt));
    const newNickname = '케첩';

    // when
    room2.changeNickname(participantId, newNickname);

    // then
    const expectedNickname = '케첩';
    expect(room2.participants.get(participantId)?.nickname).toBe(
      expectedNickname,
    );
  });

  it('대소문자가 다른 닉네임은 다른 닉네임으로 취급한다.', () => {
    // given
    const roomId = 'roomId';
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const participantId = 'A';
    const room = Room.create(roomId);
    room.join(Participant.create(participantId, 'ketchup', joinedAt));
    room.join(Participant.create('B', 'mustard', joinedAt));
    const newNickname = 'Mustard';

    // when
    room.changeNickname(participantId, newNickname);

    // then
    const expectedNickname = 'Mustard';
    expect(room.participants.get(participantId)?.nickname).toBe(
      expectedNickname,
    );
  });

  it('앞뒤 공백만 다른 닉네임은 다른 닉네임으로 취급한다', () => {
    // given
    const roomId = 'roomId';
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const participantId = 'A';
    const room = Room.create(roomId);
    room.join(
      Participant.restore({
        id: participantId,
        nickname: 'ketchup',
        statusMessage: '',
        completedCycles: 0,
        joinedAt,
      }),
    );
    room.join(
      Participant.restore({
        id: 'B',
        nickname: '토마토',
        statusMessage: '',
        completedCycles: 0,
        joinedAt,
      }),
    );
    const newNickname = '토마토 ';

    // when
    room.changeNickname(participantId, newNickname);

    // then
    expect(room.participants.get(participantId)?.nickname).toBe(newNickname);
  });

  it('방의 참가자는 상태메시지를 변경할 수 있다.', () => {
    // given
    const roomId = 'roomId';
    const joinedAt = '2026-09-02T00:00:00.000Z';
    const participantId = 'A';
    const room = Room.create(roomId);
    room.join(Participant.create(participantId, '케첩', joinedAt));
    const newStatusMessage = '집중 중';

    // when
    room.changeStatusMessage(participantId, newStatusMessage);

    // then
    const expectedStatusMessage = '집중 중';
    expect(room.participants.get(participantId)?.statusMessage).toBe(
      expectedStatusMessage,
    );
  });

  describe('openGiftBox', () => {
    function restoreWearingParticipant(wearable: Wearable | null): Participant {
      return Participant.restore({
        id: PARTICIPANT_ID,
        nickname: '케첩',
        statusMessage: '',
        completedCycles: 0,
        joinedAt: JOINED_AT,
        wearable,
      });
    }

    it.each([
      { pickedIndex: 0, expected: WEARABLE.TREE },
      { pickedIndex: 1, expected: WEARABLE.SNOWMAN },
      { pickedIndex: 2, expected: WEARABLE.SANTA },
      { pickedIndex: 3, expected: WEARABLE.RUDOLPH },
    ])(
      '옷을 입지 않았으면 옷 4가지 중 $pickedIndex번째가 뽑혀 토마토가 $expected 옷을 입는다',
      ({ pickedIndex, expected }) => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
          participants: [restoreWearingParticipant(null)],
        });
        const candidateCounts: number[] = [];
        const pickIndex = (bound: number) => {
          candidateCounts.push(bound);
          return pickedIndex;
        };

        // when
        const wearable = room.openGiftBox(PARTICIPANT_ID, pickIndex);

        // then
        expect(candidateCounts).toEqual([4]);
        expect(wearable).toBe(expected);
        expect(room.participants.get(PARTICIPANT_ID)?.wearable).toBe(expected);
      },
    );

    it.each([
      { pickedIndex: 0, expected: WEARABLE.TREE },
      { pickedIndex: 1, expected: WEARABLE.SNOWMAN },
      { pickedIndex: 2, expected: WEARABLE.RUDOLPH },
    ])(
      '산타 옷을 입고 있으면 산타를 뺀 3가지 중 $pickedIndex번째가 뽑혀 $expected 옷으로 갈아입는다',
      ({ pickedIndex, expected }) => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
          participants: [restoreWearingParticipant(WEARABLE.SANTA)],
        });
        const candidateCounts: number[] = [];
        const pickIndex = (bound: number) => {
          candidateCounts.push(bound);
          return pickedIndex;
        };

        // when
        room.openGiftBox(PARTICIPANT_ID, pickIndex);

        // then
        expect(candidateCounts).toEqual([3]);
        expect(room.participants.get(PARTICIPANT_ID)?.wearable).toBe(expected);
      },
    );

    it('방에 없는 참가자는 선물 상자를 열 수 없다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [restoreWearingParticipant(null)],
      });
      const unknownParticipantId = 'unknown';

      // when & then
      expect(() => room.openGiftBox(unknownParticipantId, () => 0)).toThrow(
        NotFoundException,
      );
    });
  });

  describe('startPomodoro', () => {
    it('대기 상태에서 다음 세트를 시작해도 참여자의 마친 바퀴 수는 그대로다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [restoreParticipant(PARTICIPANT_ID, 4)],
      });

      // when
      room.startPomodoro(
        PARTICIPANT_ID,
        new Date('2026-10-17T09:00:00.000Z'),
        () => true,
      );

      // then
      expect(room.participants.get(PARTICIPANT_ID)?.completedCycles).toBe(4);
    });

    it('대기 중인 방에서 시작하면 1회차 집중이 지금 시각부터 집중 시간만큼 진행된다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
      });
      const now = new Date('2026-10-17T09:00:00.000Z');

      // when
      room.startPomodoro(PARTICIPANT_ID, now, () => true);

      // then
      expect(room.mode).toBe(ROOM_MODE.FOCUS);
      expect(room.currentCycle).toBe(1);
      expect(room.timer.status).toBe('RUNNING');
      expect(room.timer.timerStartedAt).toBe('2026-10-17T09:00:00.000Z');
      expect(room.timer.remainingTimeSec).toBe(FOCUS_DURATION_SECONDS);
    });

    it.each([
      {
        mode: ROOM_MODE.FOCUS,
        createTimer: () =>
          runningTimer('2026-10-17T09:00:00.000Z', FOCUS_DURATION_SECONDS),
      },
      {
        mode: ROOM_MODE.BREAK,
        createTimer: () =>
          runningTimer('2026-10-17T09:25:00.000Z', FOCUS_DURATION_SECONDS),
      },
      { mode: ROOM_MODE.FOCUS, createTimer: () => pausedTimer(600) },
    ])(
      '$mode 상태의 방은 진행 중이든 일시정지 중이든 뽀모도로를 시작할 수 없다',
      ({ mode, createTimer }) => {
        // given
        const room = restoreRoom({
          mode,
          currentCycle: 2,
          timer: createTimer(),
        });
        const now = new Date('2026-10-17T09:30:00.000Z');

        // when & then
        expect(() =>
          room.startPomodoro(PARTICIPANT_ID, now, () => true),
        ).toThrow(ConflictException);
        expect(room.mode).toBe(mode);
        expect(room.currentCycle).toBe(2);
        expect(room.timer).toEqual(createTimer());
      },
    );

    it('방에 없는 참가자는 뽀모도로를 시작할 수 없다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
      });
      const unknownParticipantId = 'unknown-participant';
      const now = new Date('2026-10-17T09:00:00.000Z');

      // when & then
      expect(() =>
        room.startPomodoro(unknownParticipantId, now, () => true),
      ).toThrow(NotFoundException);
    });
  });

  describe('pausePomodoro', () => {
    it('진행 중인 방을 일시정지하면 모드와 회차는 그대로이고 타이머가 그 순간의 남은 시간에서 멈춘다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.FOCUS,
        currentCycle: 2,
        timer: runningTimer('2026-10-17T09:00:00.000Z', FOCUS_DURATION_SECONDS),
      });
      const now = new Date('2026-10-17T09:10:00.000Z');

      // when
      room.pausePomodoro(PARTICIPANT_ID, now);

      // then
      expect(room.mode).toBe(ROOM_MODE.FOCUS);
      expect(room.currentCycle).toBe(2);
      expect(room.timer).toEqual(pausedTimer(FOCUS_DURATION_SECONDS - 600));
    });

    it.each([
      { now: '2026-10-17T09:15:00.500Z', expected: 600 },
      { now: '2026-10-17T09:24:59.999Z', expected: 1 },
    ])(
      '남은 시간에 1초 미만이 있으면 화면에 보이던 초(올림)에서 멈춘다 (now: $now → $expected초)',
      ({ now, expected }) => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.FOCUS,
          currentCycle: 1,
          timer: runningTimer(
            '2026-10-17T09:00:00.000Z',
            FOCUS_DURATION_SECONDS,
          ),
        });

        // when
        room.pausePomodoro(PARTICIPANT_ID, new Date(now));

        // then
        expect(room.timer).toEqual(pausedTimer(expected));
      },
    );

    it('단계 종료 예정 시각이 된 방은 일시정지할 수 없다', () => {
      // given
      const timer = runningTimer(
        '2026-10-17T09:00:00.000Z',
        FOCUS_DURATION_SECONDS,
      );
      const room = restoreRoom({
        mode: ROOM_MODE.FOCUS,
        currentCycle: 1,
        timer,
      });
      const now = new Date('2026-10-17T09:25:00.000Z');

      // when & then
      expect(() => room.pausePomodoro(PARTICIPANT_ID, now)).toThrow(
        ConflictException,
      );
      expect(room.timer).toEqual(timer);
    });

    it.each([
      { status: 'IDLE', mode: ROOM_MODE.IDLE, createTimer: idleTimer },
      {
        status: 'PAUSED',
        mode: ROOM_MODE.FOCUS,
        createTimer: () => pausedTimer(600),
      },
    ])(
      '$status 상태의 타이머는 일시정지할 수 없다',
      ({ mode, createTimer }) => {
        // given
        const room = restoreRoom({
          mode,
          currentCycle: 1,
          timer: createTimer(),
        });
        const now = new Date('2026-10-17T09:10:00.000Z');

        // when & then
        expect(() => room.pausePomodoro(PARTICIPANT_ID, now)).toThrow(
          ConflictException,
        );
        expect(room.timer).toEqual(createTimer());
      },
    );

    it('방에 없는 참가자는 일시정지할 수 없다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.FOCUS,
        currentCycle: 1,
        timer: runningTimer('2026-10-17T09:00:00.000Z', FOCUS_DURATION_SECONDS),
      });
      const now = new Date('2026-10-17T09:10:00.000Z');

      // when & then
      expect(() => room.pausePomodoro('unknown-participant', now)).toThrow(
        NotFoundException,
      );
    });
  });

  describe('resumePomodoro', () => {
    it('일시정지 중인 방을 재개하면 모드와 회차는 그대로이고 지금부터 멈춘 남은 시간 뒤에 단계가 끝난다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.BREAK,
        currentCycle: 2,
        timer: pausedTimer(120),
      });
      const now = new Date('2026-10-17T10:00:00.000Z');

      // when
      room.resumePomodoro(PARTICIPANT_ID, now, () => true);

      // then
      expect(room.mode).toBe(ROOM_MODE.BREAK);
      expect(room.currentCycle).toBe(2);
      expect(room.timer).toEqual(runningTimer('2026-10-17T10:00:00.000Z', 120));
      expect(room.timer.scheduledEndAt()).toEqual(
        new Date('2026-10-17T10:02:00.000Z'),
      );
    });

    it.each([
      { status: 'IDLE', mode: ROOM_MODE.IDLE, createTimer: idleTimer },
      {
        status: 'RUNNING',
        mode: ROOM_MODE.FOCUS,
        createTimer: () =>
          runningTimer('2026-10-17T09:00:00.000Z', FOCUS_DURATION_SECONDS),
      },
    ])('$status 상태의 타이머는 재개할 수 없다', ({ mode, createTimer }) => {
      // given
      const room = restoreRoom({
        mode,
        currentCycle: 1,
        timer: createTimer(),
      });
      const now = new Date('2026-10-17T09:10:00.000Z');

      // when & then
      expect(() =>
        room.resumePomodoro(PARTICIPANT_ID, now, () => true),
      ).toThrow(ConflictException);
      expect(room.timer).toEqual(createTimer());
    });

    it('방에 없는 참가자는 재개할 수 없다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.FOCUS,
        currentCycle: 1,
        timer: pausedTimer(600),
      });
      const now = new Date('2026-10-17T09:10:00.000Z');

      // when & then
      expect(() =>
        room.resumePomodoro('unknown-participant', now, () => true),
      ).toThrow(NotFoundException);
    });
  });

  describe('finishFocus', () => {
    it('집중이 끝나는 것만으로는 참여자의 마친 바퀴 수가 늘지 않는다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.FOCUS,
        currentCycle: 1,
        timer: runningTimer('2026-10-17T09:00:00.000Z', FOCUS_DURATION_SECONDS),
        participants: [restoreParticipant(PARTICIPANT_ID, 0)],
      });

      // when
      room.finishFocus();

      // then
      expect(room.participants.get(PARTICIPANT_ID)?.completedCycles).toBe(0);
    });

    it('집중이 끝나면 같은 회차의 휴식이 집중 종료 예정 시각부터 시작된다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.FOCUS,
        currentCycle: 2,
        timer: runningTimer('2026-10-17T09:00:00.000Z', FOCUS_DURATION_SECONDS),
      });

      // when
      room.finishFocus();

      // then
      expect(room.mode).toBe(ROOM_MODE.BREAK);
      expect(room.currentCycle).toBe(2);
      expect(room.timer.status).toBe('RUNNING');
      expect(room.timer.timerStartedAt).toBe('2026-10-17T09:25:00.000Z');
      expect(room.timer.remainingTimeSec).toBe(BREAK_DURATION_SECONDS);
    });
  });

  describe('finishBreak', () => {
    it.each([{ cycle: 1 }, { cycle: CYCLE_COUNT }])(
      '$cycle회차 휴식이 끝나면 방에 있는 참여자마다 마친 바퀴 수가 1씩 늘어난다',
      ({ cycle }) => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.BREAK,
          currentCycle: cycle,
          timer: runningTimer(
            '2026-10-17T09:25:00.000Z',
            BREAK_DURATION_SECONDS,
          ),
          participants: [
            restoreParticipant('participant-a', 0),
            restoreParticipant('participant-b', 2),
          ],
        });

        // when
        room.finishBreak();

        // then
        expect(room.participants.get('participant-a')?.completedCycles).toBe(1);
        expect(room.participants.get('participant-b')?.completedCycles).toBe(3);
      },
    );

    it('휴식이 끝나면 퇴장해 기억된 참여자의 마친 바퀴 수도 1 늘어난다', () => {
      // given
      const leftParticipant = restoreParticipantWith({
        id: 'left-1',
        nickname: '사과',
        completedCycles: 1,
      });
      const room = restoreRoom({
        mode: ROOM_MODE.BREAK,
        currentCycle: 1,
        timer: runningTimer('2026-10-17T09:25:00.000Z', BREAK_DURATION_SECONDS),
        participants: [],
        leftParticipants: [leftParticipant],
      });

      // when
      room.finishBreak();

      // then
      expect(leftParticipant.completedCycles).toBe(2);
    });

    it('마지막 회차 전의 휴식이 끝나면 다음 회차 집중이 시작된다 (3회차 휴식 → 4회차 집중)', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.BREAK,
        currentCycle: 3,
        timer: runningTimer('2026-10-17T09:25:00.000Z', BREAK_DURATION_SECONDS),
      });

      // when
      room.finishBreak();

      // then
      expect(room.mode).toBe(ROOM_MODE.FOCUS);
      expect(room.currentCycle).toBe(4);
      expect(room.timer.status).toBe('RUNNING');
      expect(room.timer.timerStartedAt).toBe('2026-10-17T09:30:00.000Z');
      expect(room.timer.remainingTimeSec).toBe(FOCUS_DURATION_SECONDS);
    });

    it('마지막 회차 휴식이 끝나면 방은 대기 상태로 돌아가고 회차와 타이머가 처음 상태가 된다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.BREAK,
        currentCycle: CYCLE_COUNT,
        timer: runningTimer('2026-10-17T10:55:00.000Z', BREAK_DURATION_SECONDS),
      });

      // when
      room.finishBreak();

      // then
      expect(room.mode).toBe(ROOM_MODE.IDLE);
      expect(room.currentCycle).toBe(0);
      expect(room.timer.status).toBe('IDLE');
      expect(room.timer.timerStartedAt).toBeNull();
      expect(room.timer.remainingTimeSec).toBe(FOCUS_DURATION_SECONDS);
    });
  });

  describe('finishFocus / finishBreak', () => {
    const focusTimer = () =>
      runningTimer('2026-10-17T09:00:00.000Z', FOCUS_DURATION_SECONDS);
    const breakTimer = () =>
      runningTimer('2026-10-17T09:25:00.000Z', BREAK_DURATION_SECONDS);

    it.each([
      {
        phase: '집중 종료',
        mode: ROOM_MODE.BREAK,
        currentCycle: 1,
        createTimer: breakTimer,
        finish: (room: Room) => room.finishFocus(),
      },
      {
        phase: '집중 종료',
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        createTimer: idleTimer,
        finish: (room: Room) => room.finishFocus(),
      },
      {
        phase: '휴식 종료',
        mode: ROOM_MODE.FOCUS,
        currentCycle: 1,
        createTimer: focusTimer,
        finish: (room: Room) => room.finishBreak(),
      },
      {
        phase: '휴식 종료',
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        createTimer: idleTimer,
        finish: (room: Room) => room.finishBreak(),
      },
    ])(
      '현재 단계가 아닌 단계의 종료는 받아들이지 않는다 ($phase@$mode)',
      ({ mode, currentCycle, createTimer, finish }) => {
        // given
        const room = restoreRoom({ mode, currentCycle, timer: createTimer() });

        // when & then
        expect(() => finish(room)).toThrow(ConflictException);
        expect(room.mode).toBe(mode);
        expect(room.timer).toEqual(createTimer());
      },
    );
  });

  describe('resetPomodoro', () => {
    // 시간 설정이 유지되는지 보려고 기본값과 다른 집중 30분·휴식 10분으로 둔다
    const customTimer = (
      status: 'RUNNING' | 'PAUSED',
      timerStartedAt: string | null,
      remainingTimeSec: number,
    ) =>
      Timer.restore({
        status,
        focusTimeSec: 1800,
        breakTimeSec: 600,
        totalCycle: CYCLE_COUNT,
        timerStartedAt,
        remainingTimeSec,
      });

    it.each([
      {
        state: '집중 진행 중',
        mode: ROOM_MODE.FOCUS,
        currentCycle: 2,
        timer: () => customTimer('RUNNING', '2026-10-17T09:00:00.000Z', 1800),
      },
      {
        state: '휴식 진행 중',
        mode: ROOM_MODE.BREAK,
        currentCycle: 2,
        timer: () => customTimer('RUNNING', '2026-10-17T09:30:00.000Z', 600),
      },
      {
        state: '일시정지 중',
        mode: ROOM_MODE.FOCUS,
        currentCycle: 3,
        timer: () => customTimer('PAUSED', null, 900),
      },
    ])(
      '$state에 리셋하면 대기 상태가 되고 회차가 0, 남은 시간은 설정된 집중 시간이며 집중·휴식 시간은 그대로다',
      ({ mode, currentCycle, timer }) => {
        // given
        const room = restoreRoom({ mode, currentCycle, timer: timer() });

        // when
        room.resetPomodoro(PARTICIPANT_ID, RESET_AT);

        // then
        expect(room.mode).toBe(ROOM_MODE.IDLE);
        expect(room.currentCycle).toBe(0);
        expect(room.timer.status).toBe('IDLE');
        expect(room.timer.timerStartedAt).toBeNull();
        expect(room.timer.remainingTimeSec).toBe(1800);
        expect(room.timer.focusTimeSec).toBe(1800);
        expect(room.timer.breakTimeSec).toBe(600);
      },
    );

    it('대기 중에는 리셋할 수 없다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
      });

      // when & then
      expect(() => room.resetPomodoro(PARTICIPANT_ID, RESET_AT)).toThrow(
        ConflictException,
      );
    });

    it('방 참여자가 아니면 리셋할 수 없다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.FOCUS,
        currentCycle: 1,
        timer: runningTimer('2026-10-17T09:00:00.000Z', FOCUS_DURATION_SECONDS),
      });

      // when & then
      expect(() => room.resetPomodoro('stranger', RESET_AT)).toThrow(
        NotFoundException,
      );
      expect(room.mode).toBe(ROOM_MODE.FOCUS);
    });

    it('리셋해도 참여자의 토마토 단계(마친 바퀴)는 그대로다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.BREAK,
        currentCycle: CYCLE_COUNT,
        timer: runningTimer('2026-10-17T10:55:00.000Z', BREAK_DURATION_SECONDS),
        participants: [restoreParticipant(PARTICIPANT_ID, 2)],
      });

      // when
      room.resetPomodoro(PARTICIPANT_ID, RESET_AT);

      // then
      expect(room.participants.get(PARTICIPANT_ID)?.completedCycles).toBe(2);
    });
  });

  describe('changeTimerDuration', () => {
    it.each([
      {
        state: '집중 중',
        mode: ROOM_MODE.FOCUS,
        timer: () =>
          runningTimer('2026-10-17T09:00:00.000Z', FOCUS_DURATION_SECONDS),
      },
      {
        state: '휴식 중',
        mode: ROOM_MODE.BREAK,
        timer: () =>
          runningTimer('2026-10-17T09:25:00.000Z', BREAK_DURATION_SECONDS),
      },
      {
        state: '일시정지 중',
        mode: ROOM_MODE.FOCUS,
        timer: () => pausedTimer(600),
      },
    ])('$state에는 시간을 바꿀 수 없다', ({ mode, timer }) => {
      // given
      const room = restoreRoom({
        mode,
        currentCycle: 1,
        timer: timer(),
      });

      // when & then
      expect(() => room.changeTimerDuration(PARTICIPANT_ID, 30, 10)).toThrow(
        ConflictException,
      );
      expect(room.timer).toEqual(timer());
    });

    it('시간을 바꾼 뒤 마지막 회차 휴식이 끝나 대기로 돌아가도 바꾼 시간이 유지된다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.BREAK,
        currentCycle: CYCLE_COUNT,
        timer: Timer.restore({
          status: 'RUNNING',
          focusTimeSec: 1800,
          breakTimeSec: 600,
          totalCycle: CYCLE_COUNT,
          timerStartedAt: '2026-10-17T09:25:00.000Z',
          remainingTimeSec: 600,
        }),
      });

      // when
      room.finishBreak();

      // then
      expect(room.mode).toBe(ROOM_MODE.IDLE);
      expect(room.timer.focusTimeSec).toBe(1800);
      expect(room.timer.breakTimeSec).toBe(600);
    });
  });

  describe('remainingSecondsInPhase', () => {
    it.each([
      { now: '2026-10-17T09:20:00.000Z', expected: 300 },
      { now: '2026-10-17T09:26:00.000Z', expected: 0 },
    ])(
      '현재 단계 종료까지 남은 시간은 종료 예정 시각에서 지금을 뺀 값이고, 이미 지났으면 0이다 (now: $now → $expected초)',
      ({ now, expected }) => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.FOCUS,
          currentCycle: 1,
          timer: runningTimer(
            '2026-10-17T09:00:00.000Z',
            FOCUS_DURATION_SECONDS,
          ),
        });

        // when
        const seconds = room.remainingSecondsInPhase(new Date(now));

        // then
        expect(seconds).toBe(expected);
      },
    );
  });

  describe('sendChatMessage', () => {
    it('메시지에는 보낸 참여자의 ID와 보낸 순간의 닉네임이 담긴다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [
          Participant.restore({
            id: PARTICIPANT_ID,
            nickname: '사과',
            statusMessage: '',
            completedCycles: 0,
            joinedAt: JOINED_AT,
          }),
        ],
      });

      // when
      const { message } = room.sendChatMessage(PARTICIPANT_ID, {
        clientMessageId: '00000000-0000-4000-8000-000000000001',
        content: '안녕하세요',
        sentAt: '2026-09-02T00:10:00.000Z',
      });

      // then
      expect(message).toMatchObject({
        senderId: PARTICIPANT_ID,
        nickname: '사과',
      });
    });

    it('방에 없는 참여자는 메시지를 보낼 수 없다', () => {
      // given
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
      });

      // when & then
      expect(() =>
        room.sendChatMessage('participant-not-in-room', {
          clientMessageId: '00000000-0000-4000-8000-000000000001',
          content: '안녕하세요',
          sentAt: '2026-09-02T00:10:00.000Z',
        }),
      ).toThrow(NotFoundException);
    });
  });

  describe('chatMessagesSinceJoined', () => {
    it('다른 참여자가 아니라 자기가 입장한 시각 뒤의 메시지만 받는다', () => {
      // given
      const earlyParticipant = Participant.restore({
        id: 'participant-early',
        nickname: '케첩',
        statusMessage: '',
        completedCycles: 0,
        joinedAt: '2026-09-02T00:00:00.000Z',
      });
      const lateParticipant = Participant.restore({
        id: 'participant-late',
        nickname: '사과',
        statusMessage: '',
        completedCycles: 0,
        joinedAt: '2026-09-02T00:05:00.000Z',
      });
      const chatMessages = ChatMessages.restore({
        messages: [
          ChatMessage.restore({
            id: 1,
            senderId: earlyParticipant.id,
            clientMessageId: '00000000-0000-4000-8000-000000000001',
            nickname: earlyParticipant.nickname,
            content: '먼저 왔어요',
            sentAt: '2026-09-02T00:01:00.000Z',
          }),
          ChatMessage.restore({
            id: 2,
            senderId: earlyParticipant.id,
            clientMessageId: '00000000-0000-4000-8000-000000000002',
            nickname: earlyParticipant.nickname,
            content: '어서 오세요',
            sentAt: '2026-09-02T00:06:00.000Z',
          }),
        ],
        nextId: 3,
      });
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [earlyParticipant, lateParticipant],
        chatMessages,
      });

      // when
      const messages = room.chatMessagesSinceJoined(lateParticipant.id);

      // then
      expect(messages.map(({ id }) => id)).toEqual([2]);
    });

    it('퇴장했다 돌아온 참여자는 나가 있던 동안 온 메시지도 받는다', () => {
      // given
      const leftParticipant = restoreParticipantWith({
        id: 'left-1',
        nickname: '사과',
        joinedAt: '2026-09-02T00:00:00.000Z',
      });
      const room = restoreRoom({
        mode: ROOM_MODE.IDLE,
        currentCycle: 0,
        timer: idleTimer(),
        participants: [restoreParticipantWith({ id: 'p-1', nickname: '케첩' })],
        leftParticipants: [leftParticipant],
        chatMessages: ChatMessages.restore({
          messages: [
            ChatMessage.restore({
              id: 1,
              senderId: 'p-1',
              clientMessageId: '00000000-0000-4000-8000-000000000001',
              nickname: '케첩',
              content: '나간 사이에 보낸 말',
              sentAt: '2026-09-02T00:30:00.000Z',
            }),
          ],
          nextId: 2,
        }),
      });

      // when
      room.enter('left-1', LEFT_AT, FIRST_CANDIDATE);

      // then
      const messages = room.chatMessagesSinceJoined('left-1');
      expect(messages.map(({ id }) => id)).toEqual([1]);
    });
  });

  describe('분석: 타이머 사용과 진행 기록', () => {
    const T0 = new Date('2026-10-17T09:00:00.000Z');
    const MS = 1000;

    function participantWithStay(
      id: string,
      stayProps: {
        deviceId?: string | null;
        hasUsedTimer?: boolean;
        flowingSince?: Date;
        flowingMs?: number;
      } = {},
    ): Participant {
      return Participant.restore({
        id,
        nickname: id,
        statusMessage: '',
        completedCycles: 0,
        joinedAt: JOINED_AT,
        stay: Stay.restore({
          deviceId: null,
          enteredAt: T0,
          ...stayProps,
        }),
      });
    }

    function timerRunStartedBy(starterId: string, max = 1): TimerRun {
      return TimerRun.restore({
        startedAt: T0,
        starterId,
        starterDeviceId: `device-${starterId}`,
        participantCountAtStart: 1,
        maxParticipantCount: max,
      });
    }

    describe('startPomodoro', () => {
      it('타이머를 시작하면 연결 중인 참여자만 타이머 사용으로 세고 시작한 사람과 나머지의 계기를 나눈다', () => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
          participants: ['A', 'B', 'C'].map((id) => participantWithStay(id)),
        });
        const isConnected = (id: string) => id !== 'C';

        // when
        const uses = room.startPomodoro('A', T0, isConnected);

        // then
        const expected = [
          { id: 'A', trigger: TIMER_USE_TRIGGER.STARTED_SELF },
          { id: 'B', trigger: TIMER_USE_TRIGGER.STARTED_BY_OTHER },
        ];
        expect(
          uses.map(({ participant, trigger }) => ({
            id: participant.id,
            trigger,
          })),
        ).toEqual(expected);
      });

      it.each([
        {
          situation: '완주 후 재시작',
          end: (room: Room) => room.finishBreak(),
        },
        {
          situation: '리셋 후 재시작',
          end: (room: Room) => room.resetPomodoro('A', T0),
        },
      ])(
        '같은 입장 중 이미 타이머를 사용한 참여자는 $situation 다시 세지 않는다',
        ({ end }) => {
          // given
          const room = restoreRoom({
            mode: ROOM_MODE.BREAK,
            currentCycle: CYCLE_COUNT,
            timer: runningTimer(
              '2026-10-17T10:55:00.000Z',
              BREAK_DURATION_SECONDS,
            ),
            participants: [participantWithStay('A', { hasUsedTimer: true })],
            timerRun: timerRunStartedBy('A'),
          });

          // when
          end(room);
          const uses = room.startPomodoro('A', T0, () => true);

          // then
          expect(uses).toEqual([]);
        },
      );
    });

    describe('enter', () => {
      it('퇴장했다 다시 들어온 참여자는 새 입장으로 타이머 사용을 다시 세고 퇴장 후 지난 시간을 돌려준다', () => {
        // given
        const left = Participant.restore({
          id: 'left-1',
          nickname: '마요',
          statusMessage: '',
          completedCycles: 0,
          joinedAt: JOINED_AT,
          stay: Stay.restore({
            deviceId: 'device-old',
            enteredAt: T0,
            hasUsedTimer: true,
          }),
          leftAt: LEFT_AT,
        });
        const room = restoreRoom({
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
          participants: [],
          leftParticipants: [left],
        });

        // when
        const result = room.enter(
          'left-1',
          FIVE_MINUTES_AFTER_LEFT,
          FIRST_CANDIDATE,
          'device-new',
        );

        // then
        const expectedSecondsSinceLeft = FIVE_MINUTES_SEC;
        expect(result.secondsSinceLeft).toBe(expectedSecondsSinceLeft);
        expect(result.participant.stay.deviceId).toBe('device-new');
        expect(result.participant.stay.useTimer()).toBe(true);
      });
    });

    describe('useTimerOnConnect', () => {
      it('타이머가 흐르는 방에 연결하면 진행 중 입장으로 타이머 사용을 센다', () => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.FOCUS,
          currentCycle: 1,
          timer: runningTimer('2026-10-17T09:00:00.000Z', 1500),
          participants: [participantWithStay('A')],
        });

        // when
        const use = room.useTimerOnConnect('A');

        // then
        const expectedTrigger = TIMER_USE_TRIGGER.JOINED_RUNNING;
        expect(use?.trigger).toBe(expectedTrigger);
      });

      it('일시정지 중인 방에 연결하면 타이머 사용으로 세지 않는다', () => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.FOCUS,
          currentCycle: 1,
          timer: pausedTimer(900),
          participants: [participantWithStay('A')],
        });

        // when
        const use = room.useTimerOnConnect('A');

        // then
        expect(use).toBeUndefined();
      });
    });

    describe('resumePomodoro', () => {
      it('일시정지 중에 들어온 참여자는 재개할 때 타이머 사용으로 센다', () => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.FOCUS,
          currentCycle: 1,
          timer: pausedTimer(900),
          participants: [
            participantWithStay('A', { hasUsedTimer: true }),
            participantWithStay('B'),
          ],
        });

        // when
        const uses = room.resumePomodoro('A', T0, () => true);

        // then
        const expected = [{ id: 'B', trigger: TIMER_USE_TRIGGER.RESUMED }];
        expect(
          uses.map(({ participant, trigger }) => ({
            id: participant.id,
            trigger,
          })),
        ).toEqual(expected);
      });
    });

    describe('finishBreak', () => {
      const BREAK_STARTED_AT = '2026-10-17T10:55:00.000Z';

      it('마지막 회차 휴식이 끝나면 완주 사유로 진행 요약을 돌려준다', () => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.BREAK,
          currentCycle: CYCLE_COUNT,
          timer: runningTimer(BREAK_STARTED_AT, BREAK_DURATION_SECONDS),
          participants: [
            participantWithStay('A', { deviceId: 'device-A' }),
            participantWithStay('B', { deviceId: 'device-B' }),
          ],
          timerRun: timerRunStartedBy('A', 2),
        });

        // when
        const summary = room.finishBreak();

        // then
        const breakEndedAt =
          new Date(BREAK_STARTED_AT).getTime() + BREAK_DURATION_SECONDS * MS;
        expect(summary).toMatchObject({
          reason: RUN_END_REASON.COMPLETED,
          reachedCycle: CYCLE_COUNT,
          runSeconds: (breakEndedAt - T0.getTime()) / MS,
          participantCountAtEnd: 2,
          together: true,
        });
      });

      it('빈 방에서 마지막 회차가 끝나면 종료 인원이 0인 완주로 돌려준다', () => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.BREAK,
          currentCycle: CYCLE_COUNT,
          timer: runningTimer(BREAK_STARTED_AT, BREAK_DURATION_SECONDS),
          participants: [],
          timerRun: timerRunStartedBy('A'),
        });

        // when
        const summary = room.finishBreak();

        // then
        expect(summary).toMatchObject({
          reason: RUN_END_REASON.COMPLETED,
          participantCountAtEnd: 0,
        });
      });
    });

    describe('resetPomodoro', () => {
      it('리셋하면 리셋 사유와 리셋 직전 회차로 진행 요약을 돌려준다', () => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.FOCUS,
          currentCycle: 2,
          timer: runningTimer('2026-10-17T09:30:00.000Z', 1500),
          participants: [participantWithStay('A')],
          timerRun: timerRunStartedBy('A'),
        });

        // when
        const summary = room.resetPomodoro('A', RESET_AT);

        // then
        expect(summary).toMatchObject({
          reason: RUN_END_REASON.RESET,
          reachedCycle: 2,
        });
      });
    });

    describe('endRunOnDeletion', () => {
      it('진행 중에 빈 방이 삭제되면 빈 방이 된 시각까지의 진행 시간으로 방이 빔 요약을 돌려준다', () => {
        // given
        const emptiedAt = new Date('2026-10-17T09:20:00.000Z');
        const room = restoreRoom({
          mode: ROOM_MODE.FOCUS,
          currentCycle: 1,
          timer: runningTimer('2026-10-17T09:00:00.000Z', 1500),
          participants: [],
          emptiedAt,
          timerRun: timerRunStartedBy('A'),
        });

        // when
        const summary = room.endRunOnDeletion();

        // then
        const expectedRunSeconds = (emptiedAt.getTime() - T0.getTime()) / MS;
        expect(summary).toMatchObject({
          reason: RUN_END_REASON.ROOM_EMPTIED,
          runSeconds: expectedRunSeconds,
          participantCountAtEnd: 0,
        });
      });

      it('대기 방이 삭제되면 진행 요약이 없다', () => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
          participants: [],
          emptiedAt: LEFT_AT,
        });

        // when
        const summary = room.endRunOnDeletion();

        // then
        expect(summary).toBeUndefined();
      });
    });

    describe('leave', () => {
      it('참여 중이 아닌 참여자의 퇴장은 퇴장 결과를 돌려주지 않는다', () => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
          participants: [participantWithStay('A')],
        });

        // when
        const result = room.leave('stranger', LEFT_AT);

        // then
        expect(result).toBeUndefined();
      });

      it('퇴장하면 타이머가 흐른 동안 방에 있던 시간만 누적해 돌려준다(일시정지 구간 제외)', () => {
        // given
        const fiveMinutesMs = 300 * MS;
        const room = restoreRoom({
          mode: ROOM_MODE.FOCUS,
          currentCycle: 1,
          timer: pausedTimer(900),
          participants: [
            participantWithStay('A', { flowingMs: fiveMinutesMs }),
          ],
        });
        const leftAt = new Date('2026-10-17T09:20:00.000Z');

        // when
        const result = room.leave('A', leftAt);

        // then
        expect(result?.participant.stay.summarize(leftAt)).toMatchObject({
          staySeconds: 1200,
          timerRunningSeconds: 300,
        });
      });
    });

    describe('participantCount', () => {
      it('같은 기기 ID의 참여자는 인원을 한 번만 센다', () => {
        // given
        const room = restoreRoom({
          mode: ROOM_MODE.IDLE,
          currentCycle: 0,
          timer: idleTimer(),
          participants: [
            participantWithStay('A', { deviceId: 'device-1' }),
            participantWithStay('A-renewed', { deviceId: 'device-1' }),
            participantWithStay('B'),
          ],
        });

        // when
        const count = room.participantCount();

        // then
        expect(count).toBe(2);
      });
    });
  });
});
