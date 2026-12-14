import { CYCLE_COUNT } from '@pomodoro/shared';
import { DaySummary } from './day-summary';
import { FunnelStep, RoomFunnel } from './room-funnel';
import { KstDay } from './kst-day';
import { NotableReason, NotableRoom } from './notable-rooms';
import { WeekComparison } from './week-comparison';

// 디스코드 메시지 한도(코드포인트)
const MESSAGE_LIMIT = 2000;

const STEP_ROWS: Array<{ label: string; step: FunnelStep | undefined }> = [
  { label: '만든 방', step: undefined },
  { label: '들어옴', step: 'entered' },
  { label: '타이머 켬', step: 'timerStarted' },
  { label: '집중 끝냄', step: 'focusFinished' },
  { label: '완주', step: 'completed' },
];

const STEP_PHRASE: Record<FunnelStep, string> = {
  entered: '만든 방 중 사람이 들어온 비율',
  timerStarted: '들어온 방 중 타이머를 켠 비율',
  focusFinished: '타이머를 켠 방 중 집중을 끝낸 비율',
  completed: '집중을 끝낸 방 중 완주까지 간 비율',
};

interface RenderOptions {
  notableCount: number;
  showNotice: boolean;
  showDistribution: boolean;
}

// 디스코드로 보낼 메시지 문자열. 방 ID·참여자 ID는 요약에 없어서 들어갈 수 없다
export class SummaryMessage {
  private constructor(private readonly content: string) {}

  // 2,000자를 넘으면 눈에 띄는 방 → 안내 문구 → 완주 횟수별 방 수 순으로 줄이고, 그래도 넘으면 실패 한 줄이다
  static of(props: {
    summary: DaySummary;
    comparison: WeekComparison | undefined;
  }): SummaryMessage {
    const { summary, comparison } = props;
    const total = summary.notable().items().length;
    const attempts: RenderOptions[] = [
      ...Array.from({ length: total + 1 }, (_, index) => ({
        notableCount: total - index,
        showNotice: true,
        showDistribution: true,
      })),
      { notableCount: 0, showNotice: false, showDistribution: true },
      { notableCount: 0, showNotice: false, showDistribution: false },
    ];
    for (const options of attempts) {
      const text = render(summary, comparison, options);
      if ([...text].length <= MESSAGE_LIMIT) return new SummaryMessage(text);
    }
    return SummaryMessage.failed(summary.day(), '요약이 너무 길어요');
  }

  static failed(day: KstDay, reason: string): SummaryMessage {
    return new SummaryMessage(
      `⚠️ ${day.label()} 방 요약을 만들지 못했어요 (${reason})`,
    );
  }

  text(): string {
    return this.content;
  }
}

function render(
  summary: DaySummary,
  comparison: WeekComparison | undefined,
  options: RenderOptions,
): string {
  const funnel = summary.funnel();
  if (funnel.created() === 0) {
    return [
      `🍅 **${summary.day().label()} 어제 방 요약**`,
      '어제는 만든 방이 없어요',
      crowdSection(summary, undefined),
      options.showNotice ? noticeLine(summary) : undefined,
    ]
      .filter((part) => part !== undefined && part !== '')
      .join('\n\n');
  }
  const previous = comparison?.previous();
  const title = comparison
    ? `🍅 **${summary.day().label()} 어제 방 요약** · 지난주 ${previous!.day().weekdayName()}(${previous!.day().monthDay()})과 비교`
    : `🍅 **${summary.day().label()} 어제 방 요약**`;
  return [
    title,
    funnelSection(summary, comparison, options),
    shapeSection(summary, previous),
    crowdSection(summary, previous),
    options.notableCount > 0
      ? notableSection(summary, options.notableCount)
      : '',
    options.showNotice ? noticeLine(summary) : undefined,
  ]
    .filter((part) => part !== undefined && part !== '')
    .join('\n\n');
}

function percent(rate: number | undefined): string {
  return rate === undefined ? '—' : `${Math.round(rate * 100)}%`;
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function stepDiffText(diff: number | undefined): string {
  return diff === undefined ? '—' : `${signed(diff)}%p`;
}

// 이번 주 개수만 굵게 쓴다
function funnelCount(
  summary: DaySummary,
  step: FunnelStep | undefined,
  bold: boolean,
): string {
  const funnel = summary.funnel();
  const count = String(
    step === undefined ? funnel.created() : funnel.count(step),
  );
  const shown = bold ? `**${count}**` : count;
  return step === undefined
    ? shown
    : `${shown} (${percent(funnel.stepRate(step))})`;
}

// 디스코드 코드 블록은 한글 폭이 기기마다 달라 칸이 어긋난다. 칸을 맞추지 않는 줄 목록으로 쓴다
function funnelSection(
  summary: DaySummary,
  comparison: WeekComparison | undefined,
  options: RenderOptions,
): string {
  const previous = comparison?.previous();
  const heading = previous
    ? `**방은 이렇게 쓰였어요 (방 퍼널)** · ${summary.day().monthDay()} / 지난주 ${previous.day().monthDay()} · 지난주 대비`
    : '**방은 이렇게 쓰였어요 (방 퍼널)**';
  const rows = STEP_ROWS.map(({ label, step }) => {
    const now = `• ${label} ${funnelCount(summary, step, true)}`;
    if (!previous || !comparison) return now;
    const diff =
      step === undefined
        ? signed(comparison.createdDiff())
        : stepDiffText(comparison.stepDiffPp(step));
    return `${now} / ${funnelCount(previous, step, false)} · ${diff}`;
  });

  const funnel = summary.funnel();
  const notes: string[] = [];
  const distribution = funnel.completionDistribution();
  if (options.showDistribution && distribution.length > 0) {
    notes.push(
      `완주한 ${funnel.completed()}개 방 중 여러 번 돌린 방도 있어요: ${distribution
        .map(({ times, rooms }) => `${times}번 ${rooms}개`)
        .join(' · ')}`,
    );
  }
  notes.push(`아직 진행 중인 방 ${funnel.inProgress()}개`);

  const lines = [
    heading,
    ...rows,
    ...notes,
    ...funnelLegend(funnel, !!previous),
  ];
  const highlight = comparison?.highlight();
  if (highlight) {
    lines.push(
      '',
      `💡 만든 방은 ${highlight.created[0]} → ${highlight.created[1]}개였고, ${STEP_PHRASE[highlight.step]}은 ${highlight.rates[0]}% → ${highlight.rates[1]}%로 달라졌어요.`,
    );
  }
  return lines.join('\n');
}

// 퍼널 읽는 법. 디스코드 작은 글씨(-#)로 숫자보다 덜 눈에 띄게 쓴다. 예시는 그날 타이머 켬 비율이다
function funnelLegend(funnel: RoomFunnel, hasComparison: boolean): string[] {
  const rate = funnel.stepRate('timerStarted');
  const example =
    rate === undefined
      ? ''
      : ` (예: 타이머 켬 ${percent(rate)} = 들어온 방 중 ${percent(rate)}가 타이머를 켬)`;
  return [
    `-# 괄호 안의 %는 위 단계에서 넘어온 비율을 의미함${example}`,
    ...(hasComparison
      ? [
          '-# 각 줄 맨 끝 값은 "만든 방"만 지난주 대비 개수 차이, 나머지 줄은 지난주 대비 % 차이를 의미함',
        ]
      : []),
    `-# "집중 끝냄"은 집중을 1번 이상 끝낸 방, "완주"는 ${CYCLE_COUNT}회차까지 진행된 방을 의미함`,
  ];
}

// 60분 이상이면 '1시간 25분', 정확히 시간이면 '4시간'
function formatMinutes(minutes: number): string {
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded}분`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest === 0 ? `${hours}시간` : `${hours}시간 ${rest}분`;
}

function shapeSection(
  summary: DaySummary,
  previous: DaySummary | undefined,
): string {
  const shape = summary.shape();
  const lines = ['**방 안의 모습**'];

  const sizes = shape
    .togetherBySize()
    .map(({ people, rooms }) => `${people}명 ${rooms}`)
    .join(' · ');
  lines.push(
    `• 혼자 쓴 방 **${shape.aloneRooms()}개**, 함께 쓴 방 **${shape.togetherRooms()}개**${sizes ? ` (${sizes})` : ''}`,
  );

  const rate = shape.togetherPeopleRate();
  const previousRate = previous?.shape().togetherPeopleRate();
  const rateText =
    rate === undefined
      ? ''
      : previousRate === undefined
        ? ` (함께 ${percent(rate)})`
        : ` (함께 ${percent(rate)} · 지난주의 함께 ${percent(previousRate)})`;
  lines.push(
    `• 1분 이상 머문 사람으로 보면 **${shape.alonePeople()}명**이 혼자, **${shape.togetherPeople()}명**이 함께 썼어요.${rateText}`,
  );

  // 머문 시간은 사람이 들어온 방, 집중 수는 집중을 끝낸 방에서 잰다. 세는 방이 달라 한 문장에 묶지 않는다
  const stayed = shape.medianStayedMinutes();
  if (stayed !== undefined) {
    lines.push(
      `• 방 하나에서 보통(중앙값) **${formatMinutes(stayed)}** 정도 머물렀어요.`,
    );
  }
  const focus = shape.medianFocusFinished();
  if (focus !== undefined) {
    lines.push(
      `• 집중을 끝낸 방은 보통(중앙값) 집중을 **${Math.round(focus)}번** 마쳤어요.`,
    );
  }

  lines.push(
    `• **${shape.customDurationRooms()}개** 방이 커스텀한 시간으로 타이머를 켰어요.${previous ? ` (지난주 ${previous.shape().customDurationRooms()}개)` : ''}`,
  );

  const forCustom = shape.resetForCustomRooms();
  lines.push(
    `• **${shape.resetRooms()}개** 방이 타이머를 초기화했어요.${forCustom > 0 ? ` 그중 ${forCustom}개는 초기화 직후 시간을 바꿔, 커스텀을 위해 초기화한 것으로 추측돼요.` : ''}`,
  );

  const previousShape = previous?.shape();
  lines.push(
    `• 채팅이 오간 방 **${shape.chatRooms()}개** · 총 **${shape.chats()}건**${previousShape ? ` (지난주 ${previousShape.chatRooms()}개 · ${previousShape.chats()}건)` : ''}`,
  );

  // 이벤트 기간에만 쓰이는 기능이라 연 사람이 없으면 줄을 빼고, 지난주와 비교하지 않는다
  if (shape.giftBoxPeople() > 0) {
    lines.push(
      `• 🎁 선물 상자를 연 사람 **${shape.giftBoxPeople()}명** · 총 **${shape.giftBoxOpens()}번**`,
    );
  }
  return lines.join('\n');
}

function crowdSection(
  summary: DaySummary,
  previous: DaySummary | undefined,
): string {
  const crowd = summary.crowd();
  const lines = ['**그날 얼마나 붐볐나**'];
  const hour = crowd.busiestHour();
  if (hour !== undefined) {
    const previousHour = previous?.crowd().busiestHour();
    const changed = previousHour !== undefined && previousHour !== hour;
    lines.push(
      `• **${hourRange(hour)}**에 방이 가장 많이 만들어졌어요.${changed ? ` (지난주 ${hourRange(previousHour)})` : ''}`,
    );
  }
  lines.push(
    `• 다녀간 사람 약 **${crowd.visitors()}명** · 가장 많을 때 동시에 **${crowd.peakConcurrent()}명**`,
  );
  return lines.join('\n');
}

function hourRange(hour: number): string {
  return `${hour}~${hour + 1}시`;
}

function notableSection(summary: DaySummary, count: number): string {
  return [
    '**눈에 띄는 방**',
    ...summary
      .notable()
      .items()
      .slice(0, count)
      .map((room) => `• ${notableLine(room)}`),
  ].join('\n');
}

function notableLine(room: NotableRoom): string {
  const reasons = room.reasons.flatMap((reason) => reasonText(reason) ?? []);
  const people = Math.max(room.people, 1);
  return `${room.createdHour}시에 만든 방: ${people}명이 ${formatMinutes(room.stayedMinutes)} 동안 ${reasons.length > 0 ? reasons.join(' · ') : '함께했어요'}`;
}

// 인원은 문장에 늘 들어가므로 따로 적지 않는다
function reasonText(reason: NotableReason): string | undefined {
  switch (reason.kind) {
    case 'chats':
      return `채팅 ${reason.value}건`;
    case 'completions':
      return `완주 ${reason.value}회`;
    case 'midnight':
      return '자정 넘김';
    default:
      return undefined;
  }
}

// 배포와 장애 재시작은 로그로 구분할 수 없어 "배포"라고 쓰지 않는다
function noticeLine(summary: DaySummary): string | undefined {
  const restarts = summary.serverRestartsOn();
  if (restarts.length === 0) return undefined;
  const hours = [
    ...new Set(restarts.map((at) => `${summary.day().hourOf(at)}시`)),
  ];
  return `*${hours.join(' · ')}에 서버가 다시 시작돼 진행 중이던 방이 초기화됐어요*`;
}
