import { describe, expect, it } from 'vitest';
import { Crowd } from '../../src/domain/crowd';
import { DaySummary } from '../../src/domain/day-summary';
import { KstDay } from '../../src/domain/kst-day';
import { NotableRooms } from '../../src/domain/notable-rooms';
import { RoomFunnel } from '../../src/domain/room-funnel';
import { RoomLogEvents } from '../../src/domain/room-log-events';
import { RoomShape } from '../../src/domain/room-shape';
import { SummaryMessage } from '../../src/domain/summary-message';
import { WeekComparison } from '../../src/domain/week-comparison';
import {
  created,
  DEFAULTS,
  entered,
  funnelValues,
  kst,
  left,
} from '../support/builders';
import {
  GOLDEN_WITH_COMPARISON,
  GOLDEN_WITHOUT_COMPARISON,
} from '../support/golden-messages';

// 문서 예시의 숫자를 그대로 가진 하루 요약. 로그에서 같은 숫자를 만들어 내는 대신 값을 직접 넣는다
const exampleWeek = () =>
  DaySummary.restore({
    day: KstDay.of('2026-12-03'),
    funnel: RoomFunnel.restore(
      funnelValues({
        created: 30,
        entered: 28,
        timerStarted: 19,
        focusFinished: 14,
        completed: 5,
        completionDistribution: [
          { times: 3, rooms: 1 },
          { times: 2, rooms: 1 },
        ],
        inProgress: 1,
      }),
    ),
    shape: RoomShape.restore({
      aloneRooms: 22,
      togetherBySize: [
        { people: 2, rooms: 4 },
        { people: 3, rooms: 1 },
        { people: 4, rooms: 1 },
      ],
      alonePeople: 24,
      togetherPeople: 14,
      medianFocusFinished: 2,
      medianStayedMinutes: 48,
      customDurationRooms: 5,
      resetRooms: 6,
      resetForCustomRooms: 2,
      chatRooms: 4,
      chats: 230,
      giftBoxPeople: 0,
      giftBoxOpens: 0,
    }),
    crowd: Crowd.restore({ busiestHour: 10, visitors: 35, peakConcurrent: 7 }),
    notable: NotableRooms.restore([
      {
        createdHour: 14,
        people: 5,
        stayedMinutes: 240,
        reasons: [
          { kind: 'people', value: 5 },
          { kind: 'chats', value: 200 },
        ],
      },
    ]),
    serverRestarts: [],
  });

const exampleNextWeek = () =>
  DaySummary.restore({
    day: KstDay.of('2026-12-10'),
    funnel: RoomFunnel.restore(
      funnelValues({
        created: 38,
        entered: 36,
        timerStarted: 28,
        focusFinished: 21,
        completed: 5,
        completionDistribution: [{ times: 2, rooms: 1 }],
        inProgress: 0,
      }),
    ),
    shape: RoomShape.restore({
      aloneRooms: 27,
      togetherBySize: [
        { people: 2, rooms: 6 },
        { people: 3, rooms: 2 },
        { people: 4, rooms: 1 },
      ],
      alonePeople: 29,
      togetherPeople: 21,
      medianFocusFinished: 2,
      medianStayedMinutes: 51,
      customDurationRooms: 11,
      resetRooms: 7,
      resetForCustomRooms: 4,
      chatRooms: 7,
      chats: 96,
      giftBoxPeople: 12,
      giftBoxOpens: 30,
    }),
    crowd: Crowd.restore({ busiestHour: 21, visitors: 44, peakConcurrent: 9 }),
    notable: NotableRooms.restore([
      {
        createdHour: 20,
        people: 4,
        stayedMinutes: 180,
        reasons: [
          { kind: 'people', value: 4 },
          { kind: 'completions', value: 2 },
        ],
      },
    ]),
    serverRestarts: [],
  });

function withNotice(summary: DaySummary, restarts: Date[]): DaySummary {
  return DaySummary.restore({
    day: summary.day(),
    funnel: summary.funnel(),
    shape: summary.shape(),
    crowd: summary.crowd(),
    notable: summary.notable(),
    serverRestarts: restarts,
  });
}

describe('SummaryMessage', () => {
  describe('of', () => {
    it('비교가 없을 때 문서 예시와 같은 메시지를 만든다', () => {
      // given
      const summary = exampleWeek();

      // when
      const message = SummaryMessage.of({ summary, comparison: undefined });

      // then
      expect(message.text()).toBe(GOLDEN_WITHOUT_COMPARISON);
    });

    it('비교가 있을 때 문서 예시와 같은 메시지를 만든다', () => {
      // given
      const comparison = WeekComparison.restore({
        thisWeek: exampleNextWeek(),
        lastWeek: exampleWeek(),
      });

      // when
      const message = SummaryMessage.of({
        summary: exampleNextWeek(),
        comparison,
      });

      // then
      expect(message.text()).toBe(GOLDEN_WITH_COMPARISON);
    });

    it('만든 방이 없으면 퍼널 없이 한 줄과 붐빈 정도만 쓴다', () => {
      // given
      const summary = DaySummary.restore({
        day: KstDay.of('2026-12-03'),
        funnel: RoomFunnel.restore(funnelValues()),
        shape: exampleWeek().shape(),
        crowd: Crowd.restore({
          busiestHour: undefined,
          visitors: 3,
          peakConcurrent: 2,
        }),
        notable: NotableRooms.restore([]),
        serverRestarts: [],
      });

      // when
      const message = SummaryMessage.of({ summary, comparison: undefined });

      // then
      expect(message.text()).toBe(
        [
          '🍅 **12/3(목) 어제 방 요약**',
          '',
          '어제는 만든 방이 없어요',
          '',
          '**그날 얼마나 붐볐나**',
          '• 다녀간 사람 약 **3명** · 가장 많을 때 동시에 **2명**',
        ].join('\n'),
      );
    });

    it('2,000자를 넘으면 눈에 띄는 방부터 줄인다', () => {
      // given: 완주 횟수별 방 수가 길어 눈에 띄는 방 3개를 넣으면 한도를 넘는다
      const base = exampleWeek();
      const summary = DaySummary.restore({
        day: base.day(),
        funnel: RoomFunnel.restore(
          funnelValues({
            created: 200,
            entered: 190,
            timerStarted: 150,
            focusFinished: 120,
            completed: 100,
            completionDistribution: Array.from({ length: 135 }, (_, index) => ({
              times: 135 - index + 1,
              rooms: 1,
            })),
          }),
        ),
        shape: base.shape(),
        crowd: base.crowd(),
        notable: NotableRooms.restore(
          Array.from({ length: 135 }, (_, index) => ({
            createdHour: 10 + index,
            people: 5,
            stayedMinutes: 240,
            reasons: [
              { kind: 'people' as const, value: 5 },
              { kind: 'chats' as const, value: 200 },
              { kind: 'completions' as const, value: 3 },
              { kind: 'midnight' as const },
            ],
          })),
        ),
        serverRestarts: [],
      });

      // when
      const text = SummaryMessage.of({ summary, comparison: undefined }).text();

      // then
      expect([...text].length).toBeLessThanOrEqual(2000);
      expect(text).not.toContain('눈에 띄는 방');
      expect(text).toContain('여러 번 돌린 방도 있어요');
    });

    it('서버가 다시 시작된 날은 그 시각을 안내 문구로 쓴다', () => {
      // given
      const summary = withNotice(exampleWeek(), [
        kst('2026-12-03T03:10:00'),
        kst('2026-12-03T14:20:00'),
      ]);

      // when
      const text = SummaryMessage.of({ summary, comparison: undefined }).text();

      // then
      expect(
        text.endsWith(
          '*3시 · 14시에 서버가 다시 시작돼 진행 중이던 방이 초기화됐어요*',
        ),
      ).toBe(true);
    });

    it('메시지에 방 ID와 참여자 ID가 들어가지 않는다', () => {
      // given
      const day = KstDay.of('2026-12-03');
      const events = RoomLogEvents.restore([
        created('2026-12-03T10:00:00', 'room-secret-1'),
        entered('2026-12-03T10:00:00', 'participant-secret-1', 'room-secret-1'),
        left('2026-12-03T10:30:00', 'participant-secret-1', 'room-secret-1'),
      ]);

      // when: 로그에서 요약을 만들어 메시지로 바꾸는 전체 흐름을 본다
      const summary = DaySummary.of({
        events,
        day,
        asOf: kst('2026-12-04T09:00:00'),
        defaults: DEFAULTS,
      });
      const text = SummaryMessage.of({ summary, comparison: undefined }).text();

      // then
      expect(text).not.toMatch(/secret/);
    });
  });
});
