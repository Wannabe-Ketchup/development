import { describe, expect, it } from 'vitest';
import {
  breakFinished,
  created,
  deleted,
  DEFAULTS,
  durationChanged,
  entered,
  focusStarted,
  kst,
  left,
  reset,
  timelineOf,
} from '../support/builders';

describe('RoomTimeline', () => {
  it('서버가 다시 시작되면 그때 있던 방은 끝난 방이 된다', () => {
    // given
    const events = [
      created('2026-12-03T10:00:00'),
      entered('2026-12-03T10:00:30', 'p-1'),
    ];
    const serverStarts = [kst('2026-12-03T10:30:00')];

    // when
    const timeline = timelineOf(events, { serverStarts });

    // then
    expect(timeline.isInProgress()).toBe(false);
    expect(timeline.endedAt()).toEqual(kst('2026-12-03T10:30:00'));
    expect(timeline.stays()[0].totalSeconds()).toBe(29 * 60 + 30);
  });

  it('입장 없이 남은 퇴장 로그는 인원을 줄이지 않는다', () => {
    // given
    const events = [
      created('2026-12-03T10:00:00'),
      entered('2026-12-03T10:00:00', 'p-1'),
      entered('2026-12-03T10:00:00', 'p-2'),
      left('2026-12-03T10:01:00', 'p-3'),
    ];

    // when
    const timeline = timelineOf(events, { asOf: '2026-12-03T10:10:00' });

    // then
    expect(timeline.maxCountedPeople()).toBe(2);
  });

  it.each([
    {
      sec: 59,
      counted: '들어가지 않는다',
      expected: 0,
      visits: [['10:00:00', '10:00:59']],
    },
    {
      sec: 60,
      counted: '들어간다',
      expected: 1,
      visits: [['10:00:00', '10:01:00']],
    },
    {
      sec: 70,
      counted: '들어간다(30초 + 40초)',
      expected: 1,
      visits: [
        ['10:00:00', '10:00:30'],
        ['10:05:00', '10:05:40'],
      ],
    },
  ])(
    '머문 시간이 합쳐서 $sec초인 사람은 인원에 $counted',
    ({ expected, visits }) => {
      // given
      const events = [
        created('2026-12-03T10:00:00'),
        ...visits.flatMap(([from, to]) => [
          entered(`2026-12-03T${from}`, 'p-1'),
          left(`2026-12-03T${to}`, 'p-1'),
        ]),
      ];

      // when
      const timeline = timelineOf(events);

      // then
      expect(timeline.countedPeople()).toBe(expected);
    },
  );

  it('들어온 사람이 모두 1분 미만이면 혼자 쓴 방이다', () => {
    // given
    const events = [
      created('2026-12-03T10:00:00'),
      entered('2026-12-03T10:00:00', 'p-1'),
      entered('2026-12-03T10:00:10', 'p-2'),
      left('2026-12-03T10:00:30', 'p-1'),
      left('2026-12-03T10:00:40', 'p-2'),
    ];

    // when
    const timeline = timelineOf(events);

    // then
    expect(timeline.maxCountedPeople()).toBe(1);
  });

  it('기본값으로 되돌린 뒤 켠 방은 커스텀이 아니다', () => {
    // given
    const events = [
      created('2026-12-03T10:00:00'),
      durationChanged('2026-12-03T10:01:00', 2100, 300),
      durationChanged('2026-12-03T10:02:00', 1500, 300),
      focusStarted('2026-12-03T10:03:00', 1500),
    ];

    // when
    const timeline = timelineOf(events);

    // then
    expect(timeline.usedCustomDuration(DEFAULTS)).toBe(false);
  });

  it('휴식 시간만 바꿔 켜도 커스텀이다', () => {
    // given
    const events = [
      created('2026-12-03T10:00:00'),
      durationChanged('2026-12-03T10:01:00', 1500, 600),
      focusStarted('2026-12-03T10:03:00', 1500),
    ];

    // when
    const timeline = timelineOf(events);

    // then
    expect(timeline.usedCustomDuration(DEFAULTS)).toBe(true);
  });

  it('두 번째로 켤 때만 커스텀이어도 커스텀 방이다', () => {
    // given
    const events = [
      created('2026-12-03T10:00:00'),
      focusStarted('2026-12-03T10:01:00', 1500),
      reset('2026-12-03T10:05:00'),
      durationChanged('2026-12-03T11:00:00', 2100, 300),
      focusStarted('2026-12-03T11:01:00', 2100),
    ];

    // when
    const timeline = timelineOf(events);

    // then
    expect(timeline.usedCustomDuration(DEFAULTS)).toBe(true);
  });

  it.each([
    { sec: 60, result: '이다', changeAt: '10:06:00', expected: true },
    { sec: 61, result: '이 아니다', changeAt: '10:06:01', expected: false },
  ])(
    '초기화 후 $sec초 뒤 시간을 바꾸면 커스텀을 위한 초기화$result',
    ({ changeAt, expected }) => {
      // given
      const events = [
        created('2026-12-03T10:00:00'),
        reset('2026-12-03T10:05:00'),
        durationChanged(`2026-12-03T${changeAt}`, 2100, 300),
      ];

      // when
      const timeline = timelineOf(events);

      // then
      expect(timeline.wasResetForCustom()).toBe(expected);
    },
  );

  it('머문 시간은 생성부터 마지막 퇴장까지다', () => {
    // given
    const events = [
      created('2026-12-03T10:00:00'),
      entered('2026-12-03T10:00:00', 'p-1'),
      left('2026-12-03T10:48:00', 'p-1'),
      deleted('2026-12-03T11:18:00'),
    ];

    // when
    const timeline = timelineOf(events);

    // then
    expect(timeline.stayedMinutes()).toBe(48);
  });

  it('생성과 마지막 퇴장 사이에 KST 자정이 있으면 자정을 넘긴 방이다', () => {
    // given
    const events = [
      created('2026-12-03T23:30:00'),
      entered('2026-12-03T23:30:00', 'p-1'),
      left('2026-12-04T00:20:00', 'p-1'),
      breakFinished('2026-12-04T00:10:00', 1),
      deleted('2026-12-04T00:50:00'),
    ];

    // when
    const timeline = timelineOf(events);

    // then
    expect(timeline.crossedMidnight()).toBe(true);
  });
});
