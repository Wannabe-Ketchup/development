import type { Page } from '@playwright/test';
import type {
  ChatMessage,
  MusicPlaylistResponse,
  OpenGiftBoxResponse,
  Room,
  SendChatMessageRequest,
  SseEventDataMap,
} from '@pomodoro/shared';

interface ParticipantSetup {
  id: string;
  nickname: string;
  statusMessage: string;
}

interface RoomWithSelfSetup {
  self: Omit<ParticipantSetup, 'id'>;
  others: Omit<ParticipantSetup, 'id'>[];
}

const DEFAULT_TIMER = {
  status: 'IDLE' as const,
  focusTimeSec: 1500,
  breakTimeSec: 300,
  totalCycle: 4,
  timerStartedAt: null,
  remainingTimeSec: 1500,
};

export async function mockCreateRoom(
  page: Page,
  options?: { roomId?: string; pending?: boolean },
) {
  await page.route('**/api/pomodoro/room', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    if (options?.pending) return; // never fulfill — keeps request pending
    await route.fulfill({ json: { roomId: options?.roomId ?? 'new-room-id' } });
  });
}

export async function mockExistsRoom(
  page: Page,
  options?: { exists?: boolean },
) {
  await page.route('**/api/pomodoro/room/*/exists', async (route) => {
    await route.fulfill({ json: { exists: options?.exists ?? true } });
  });
}

export async function mockInviteCode(
  page: Page,
  options?: { inviteCode?: string },
) {
  await page.route('**/api/pomodoro/room/*/invite-code', async (route) => {
    await route.fulfill({
      json: { inviteCode: options?.inviteCode ?? 'ABC234' },
    });
  });
}

export async function mockRoomWith(page: Page, setup: RoomWithSelfSetup) {
  const SELF_ID = 'self-p1';

  const participants: Room['participants'] = [
    {
      id: SELF_ID,
      nickname: setup.self.nickname,
      statusMessage: setup.self.statusMessage,
      completedCycles: 1,
      wearable: null,
    },
    ...setup.others.map((o, i) => ({
      id: `other-p${i + 2}`,
      nickname: o.nickname,
      statusMessage: o.statusMessage,
      completedCycles: 1,
      wearable: null,
    })),
  ];

  const room: Room = {
    roomId: 'test-room',
    participants,
    timer: DEFAULT_TIMER,
    mode: 'IDLE',
    currentCycle: 1,
  };

  await page.route('**/api/pomodoro/room/*/participant', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fulfill({
      json: {
        participant: { id: SELF_ID, nickname: setup.self.nickname },
        room,
        isRestored: false,
        isNicknameChanged: false,
      },
    });
  });

  // SSE hangs so sseStatus stays 'connecting' — no error overlay
  await page.route('**/api/sse/pomodoro/**', async (_route) => {
    // Never fulfill: EventSource stays open without triggering onerror
  });
}

export async function mockEnterRoomOnly(page: Page) {
  const room: Room = {
    roomId: 'test-room',
    participants: [
      {
        id: 'self-p1',
        nickname: '토마토1',
        statusMessage: '',
        completedCycles: 1,
        wearable: null,
      },
    ],
    timer: DEFAULT_TIMER,
    mode: 'IDLE',
    currentCycle: 1,
  };

  await page.route('**/api/pomodoro/room/*/participant', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fulfill({
      json: {
        participant: { id: 'self-p1', nickname: '토마토1' },
        room,
        isRestored: false,
        isNicknameChanged: false,
      },
    });
  });

  await page.route('**/api/sse/pomodoro/**', async (_route) => {});
}

// 테스트가 끝나기 전에 곡이 끝나 재생이 멈추지 않을 만큼 긴 무음
const SILENT_TRACK_SECONDS = 60;
const SILENT_TRACK_SAMPLE_RATE = 8000;
// 8비트 모노 PCM WAV. 8비트 PCM의 무음은 128이다
const SILENT_TRACK_WAV = (() => {
  const dataSize = SILENT_TRACK_SECONDS * SILENT_TRACK_SAMPLE_RATE;
  const wav = Buffer.alloc(44 + dataSize, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SILENT_TRACK_SAMPLE_RATE, 24);
  wav.writeUInt32LE(SILENT_TRACK_SAMPLE_RATE, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);
  return wav;
})();

/**
 * 재생목록 API와 곡 파일을 가로챈다. 곡은 모두 무음 WAV로 응답한다.
 */
export async function mockMusicPlaylist(page: Page) {
  const playlist: MusicPlaylistResponse = {
    urls: ['/e2e-music/track-1.wav', '/e2e-music/track-2.wav'],
  };
  await page.route('**/api/music/playlist', async (route) => {
    await route.fulfill({ json: playlist });
  });
  await page.route('**/e2e-music/*', async (route) => {
    await route.fulfill({ contentType: 'audio/wav', body: SILENT_TRACK_WAV });
  });
}

/**
 * 입장 API + SSE room_state 이벤트를 즉시 전송해 isConfirmed=true 상태를 만든다.
 * canShowTour 조건(SSE 연결 완료)을 충족시켜 How to use 버튼이 렌더되도록 한다.
 *
 * route.fulfill()로 SSE body를 전송하면 연결이 즉시 닫히고, EventSource는
 * onerror 발화 후 재연결을 시도한다. sseStatus가 'error'가 되어 버튼이 숨겨지는
 * 문제를 막으려면 브라우저 수준에서 EventSource를 교체해야 한다.
 * addInitScript로 페이지 로드 전에 fake EventSource를 주입해, SSE URL에 대해
 * 연결을 유지하면서 room_state 이벤트를 즉시 발화하고 onerror를 발화하지 않는다.
 */
export async function mockRoomWithSSEConnected(
  page: Page,
  options?: { roomOverrides?: Partial<Room> },
) {
  const SELF_ID = 'self-p1';

  const room: Room = {
    roomId: 'test-room',
    participants: [
      {
        id: SELF_ID,
        nickname: '토마토1',
        statusMessage: '',
        completedCycles: 1,
        wearable: null,
      },
    ],
    timer: DEFAULT_TIMER,
    mode: 'IDLE',
    currentCycle: 1,
    ...options?.roomOverrides,
  };

  await page.route('**/api/pomodoro/room/*/participant', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fulfill({
      json: {
        participant: { id: SELF_ID, nickname: '토마토1' },
        room,
        isRestored: false,
        isNicknameChanged: false,
      },
    });
  });

  await mockInviteCode(page);

  // SSE URL(/api/sse/pomodoro/*)에 대해 fake EventSource를 주입한다.
  // fake EventSource는 연결을 닫지 않고(onerror 미발화), onopen + room_state 이벤트를 즉시 발화한다.
  // 이렇게 해야 isConfirmed=true, sseStatus!='error' 상태가 유지되어
  // canShowTour 조건을 충족한다.
  const roomJson = JSON.stringify(room);
  await page.addInitScript((roomData: string) => {
    const OriginalEventSource = window.EventSource;
    const SSE_PATTERN = /\/api\/sse\/pomodoro\//;

    // SSE 에러 트리거 함수 목록 (window.__triggerSSEError()로 호출)
    const errorTriggers: Array<() => void> = [];
    (window as unknown as Record<string, unknown>).__triggerSSEError = () => {
      errorTriggers.forEach((fn) => fn());
    };

    // 서버가 보낸 것처럼 SSE 이벤트를 발화한다 (window.__emitSSE(type, data)로 호출)
    const emitters: Array<(type: string, data: string) => void> = [];
    (window as unknown as Record<string, unknown>).__emitSSE = (
      type: string,
      data: string,
    ) => {
      emitters.forEach((fn) => fn(type, data));
    };

    class FakeSSEEventSource extends EventTarget {
      static readonly CONNECTING = 0;
      static readonly OPEN = 1;
      static readonly CLOSED = 2;
      readonly CONNECTING = 0;
      readonly OPEN = 1;
      readonly CLOSED = 2;
      readyState: number = FakeSSEEventSource.OPEN;
      url: string;
      withCredentials = false;
      onopen: ((e: Event) => void) | null = null;
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror: ((e: Event) => void) | null = null;

      constructor(url: string) {
        super();
        this.url = url;
        // 즉시 open → room_state 이벤트 순서로 발화한다
        setTimeout(() => {
          const openEvent = new Event('open');
          if (this.onopen) this.onopen(openEvent);
          this.dispatchEvent(openEvent);

          const msgEvent = new MessageEvent('room_state', {
            data: roomData,
          });
          this.dispatchEvent(msgEvent);
        }, 0);

        // 에러 트리거 등록: __triggerSSEError() 호출 시 onerror 발화
        const triggerError = () => {
          this.readyState = FakeSSEEventSource.CLOSED;
          const errorEvent = new Event('error');
          if (this.onerror) this.onerror(errorEvent);
          this.dispatchEvent(errorEvent);
        };
        errorTriggers.push(triggerError);
        emitters.push((type, data) => {
          this.dispatchEvent(new MessageEvent(type, { data }));
        });
      }

      close() {
        this.readyState = FakeSSEEventSource.CLOSED;
      }
    }

    // SSE URL에 해당하는 경우에만 fake로 교체한다
    window.EventSource = class SmartEventSource {
      private inner: EventSource | FakeSSEEventSource;

      constructor(url: string, init?: EventSourceInit) {
        if (SSE_PATTERN.test(url)) {
          this.inner = new FakeSSEEventSource(url);
        } else {
          this.inner = new OriginalEventSource(url, init);
        }
        return this.inner as unknown as SmartEventSource;
      }
    } as unknown as typeof EventSource;
  }, roomJson);

  // SSE 네트워크 요청은 hanging으로 두어 실제 요청이 가지 않도록 한다
  // (addInitScript가 EventSource를 가로채므로 실제로는 요청 자체가 발생하지 않을 수 있음)
  await page.route('**/api/sse/pomodoro/**', async (_route) => {
    // hanging — never fulfill
  });
}

/**
 * 입장 API는 성공시키고 SSE를 즉시 abort해 sseStatus='error' 상태로 만든다.
 * How to use 버튼이 사라지고 sse-error 오버레이가 노출되어야 한다.
 */
export async function mockSSEError(page: Page) {
  const SELF_ID = 'self-p1';

  const room: Room = {
    roomId: 'test-room',
    participants: [
      {
        id: SELF_ID,
        nickname: '토마토1',
        statusMessage: '',
        completedCycles: 1,
        wearable: null,
      },
    ],
    timer: DEFAULT_TIMER,
    mode: 'IDLE',
    currentCycle: 1,
  };

  await page.route('**/api/pomodoro/room/*/participant', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fulfill({
      json: {
        participant: { id: SELF_ID, nickname: '토마토1' },
        room,
        isRestored: false,
        isNicknameChanged: false,
      },
    });
  });

  await page.route('**/api/sse/pomodoro/**', async (route) => {
    await route.abort('failed');
  });
}

/**
 * 서버가 퇴장시켜 SSE가 거절되는 상태. SSE를 처음 연결하기 전의 방 참여 POST(처음 입장)는 isRestored:false이고,
 * 그 뒤의 POST(다시 들어감)는 isRestored:true, isNicknameChanged:true, 새 닉네임 "토마토2"로 응답한다.
 * SSE는 처음 두 번(첫 연결과 게스트 로그인 뒤 재시도)을 거절하고 그 뒤는 room_state로 연결한다.
 * 반환한 객체의 rejoinCount는 SSE 연결을 시작한 뒤 불린 방 참여 POST 횟수다.
 */
export async function mockSSERejectedThenRestored(page: Page) {
  const SELF_ID = 'self-p1';
  const calls = { rejoinCount: 0, hasConnectedSse: false };

  const buildRoom = (nickname: string): Room => ({
    roomId: 'test-room',
    participants: [
      {
        id: SELF_ID,
        nickname,
        statusMessage: '',
        completedCycles: 1,
        wearable: null,
      },
    ],
    timer: DEFAULT_TIMER,
    mode: 'IDLE',
    currentCycle: 1,
  });

  await page.route('**/api/pomodoro/room/*/participant', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const isFirstEntry = !calls.hasConnectedSse;
    if (!isFirstEntry) calls.rejoinCount += 1;
    const nickname = isFirstEntry ? '토마토1' : '토마토2';
    await route.fulfill({
      json: {
        participant: { id: SELF_ID, nickname },
        room: buildRoom(nickname),
        isRestored: !isFirstEntry,
        isNicknameChanged: !isFirstEntry,
      },
    });
  });

  await page.route('**/api/auth/login/guest', async (route) => {
    await route.fulfill({ status: 200, json: {} });
  });

  await page.exposeFunction('__reportSseConnection', () => {
    calls.hasConnectedSse = true;
  });

  // 실제 SSE는 응답을 끝내면 브라우저가 다시 연결해 버리므로 EventSource를 대신한다
  await page.addInitScript(
    (roomData: string) => {
      const OriginalEventSource = window.EventSource;
      const SSE_PATTERN = /\/api\/sse\/pomodoro\//;
      const REJECTED_CONNECTION_COUNT = 2;
      let connectionCount = 0;

      class FakeSSEEventSource extends EventTarget {
        readyState = 1;
        withCredentials = false;
        onopen: ((e: Event) => void) | null = null;
        onerror: ((e: Event) => void) | null = null;

        constructor(readonly url: string) {
          super();
          connectionCount += 1;
          (
            window as unknown as Record<string, () => void>
          ).__reportSseConnection();
          const isRejected = connectionCount <= REJECTED_CONNECTION_COUNT;
          setTimeout(() => {
            if (isRejected) {
              this.readyState = 2;
              const errorEvent = new Event('error');
              this.onerror?.(errorEvent);
              this.dispatchEvent(errorEvent);
              return;
            }
            const openEvent = new Event('open');
            this.onopen?.(openEvent);
            this.dispatchEvent(openEvent);
            this.dispatchEvent(
              new MessageEvent('room_state', { data: roomData }),
            );
          }, 0);
        }

        close() {
          this.readyState = 2;
        }
      }

      window.EventSource = class SmartEventSource {
        constructor(url: string, init?: EventSourceInit) {
          return (SSE_PATTERN.test(url)
            ? new FakeSSEEventSource(url)
            : new OriginalEventSource(
                url,
                init,
              )) as unknown as SmartEventSource;
        }
      } as unknown as typeof EventSource;
    },
    JSON.stringify(buildRoom('토마토2')),
  );

  return calls;
}

/**
 * 타이머 설정 저장 요청(PUT)을 가로채 본문을 모으고 지정한 상태 코드로 응답한다.
 * 반환한 배열에 요청 본문이 쌓인다.
 */
export async function mockTimerDuration(
  page: Page,
  options?: { status?: number },
) {
  const requestBodies: unknown[] = [];
  await page.route(
    '**/api/pomodoro/room/*/participant/timer-duration',
    async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback();
      requestBodies.push(route.request().postDataJSON());
      await route.fulfill({ status: options?.status ?? 204 });
    },
  );
  return requestBodies;
}

/**
 * mockRoomWithSSEConnected로 연결한 가짜 SSE로 서버 이벤트를 보낸다.
 */
export async function emitSseEvent<T extends keyof SseEventDataMap>(
  page: Page,
  type: T,
  data: SseEventDataMap[T],
) {
  await page.evaluate(
    ([eventType, eventData]) => {
      (
        window as unknown as {
          __emitSSE: (type: string, data: string) => void;
        }
      ).__emitSSE(eventType, eventData);
    },
    [type, JSON.stringify(data)],
  );
}

/**
 * 타이머 조작 요청(start, reset 등)을 가로채 요청 횟수를 센다. 결과는 SSE로만 반영되므로 204만 응답한다.
 * 반환한 객체의 count가 요청 횟수다.
 */
export async function mockTimerAction(page: Page, action: string) {
  const calls = { count: 0 };
  await page.route(
    `**/api/pomodoro/room/*/participant/pomodoro-${action}`,
    async (route) => {
      calls.count += 1;
      await route.fulfill({ status: 204 });
    },
  );
  return calls;
}

/**
 * 채팅 전송 요청(POST)을 가로채 본문을 모은다. 201이면 저장된 메시지로 응답하고, 그 밖의 상태 코드는 빈 본문으로 응답한다.
 * 상태 코드는 반환한 객체의 status를 바꿔 단계마다 정한다.
 */
export async function mockChatMessage(page: Page) {
  const calls = {
    status: 201,
    contents: [] as string[],
  };
  await page.route('**/api/pomodoro/room/*/chat-message', async (route) => {
    const { content } = route
      .request()
      .postDataJSON() as SendChatMessageRequest;
    calls.contents.push(content);
    if (calls.status !== 201) {
      await route.fulfill({ status: calls.status });
      return;
    }
    const message: ChatMessage = {
      id: 100 + calls.contents.length,
      senderId: 'self-p1',
      nickname: '토마토1',
      content,
      sentAt: new Date(2026, 0, 1, 14, 4).toISOString(),
    };
    await route.fulfill({ status: 201, json: message });
  });
  return calls;
}

/**
 * 선물 열기 요청(POST)을 가로채 정해 둔 옷으로 응답하고 요청 횟수를 센다. 옷 그림은 SSE로만 바뀌므로 화면은 바꾸지 않는다.
 * 응답은 늦게 보내 여는 중인 상태를 확인할 수 있게 한다.
 */
export async function mockGiftBoxOpen(
  page: Page,
  response: OpenGiftBoxResponse,
) {
  const RESPONSE_DELAY_MS = 300;
  const calls = { count: 0 };
  await page.route(
    '**/api/pomodoro/room/*/participant/gift-box-open',
    async (route) => {
      calls.count += 1;
      await new Promise((resolve) => setTimeout(resolve, RESPONSE_DELAY_MS));
      await route.fulfill({ status: 200, json: response });
    },
  );
  return calls;
}
