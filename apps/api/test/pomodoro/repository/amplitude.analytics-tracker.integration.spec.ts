import { ConfigService } from '@nestjs/config';
import { ENTRY_PATH } from '@pomodoro/shared';
import type { ServerAnalyticsEvent } from '../../../src/pomodoro/domain/analytics-event';
import { AmplitudeAnalyticsTracker } from '../../../src/pomodoro/repository/amplitude.analytics-tracker';

const API_KEY = 'dummy-amplitude-key';
const DEVICE_ID = '0b8f2f7e-5d36-4a3c-9d6e-6f3f3a2d1c10';

function roomJoinedEvent(deviceId: string | null): ServerAnalyticsEvent {
  return {
    name: 'room_joined',
    deviceId,
    time: new Date('2026-12-16T09:00:00.000Z'),
    insertId: 'room_joined:participant-1:1',
    properties: {
      room_key: 'hashed-room-key',
      participant_id: 'participant-1',
      entry_path: ENTRY_PATH.LINK,
      timer_status: 'idle',
      participant_count: 1,
      is_restored: false,
    },
  };
}

function trackerWith(apiKey: string | undefined): AmplitudeAnalyticsTracker {
  return new AmplitudeAnalyticsTracker(
    new ConfigService(apiKey ? { AMPLITUDE_API_KEY: apiKey } : {}),
  );
}

describe('AmplitudeAnalyticsTracker', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('track', () => {
    it.each([
      { situation: '키가 없으면', apiKey: undefined, deviceId: DEVICE_ID },
      { situation: '기기 ID가 없으면', apiKey: API_KEY, deviceId: null },
    ])('$situation Amplitude로 보내지 않는다', ({ apiKey, deviceId }) => {
      // given
      const fetchSpy = jest.spyOn(globalThis, 'fetch');
      const tracker = trackerWith(apiKey);

      // when
      tracker.track(roomJoinedEvent(deviceId));

      // then
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('보내는 본문에는 ip와 사용자 속성이 없고 이벤트 속성만 담긴다', () => {
      // given
      const fetchSpy = jest
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(new Response(null, { status: 200 }));
      const tracker = trackerWith(API_KEY);

      // when
      tracker.track(roomJoinedEvent(DEVICE_ID));

      // then
      const init = fetchSpy.mock.calls[0][1];
      const body = JSON.parse(init?.body as string) as {
        api_key: string;
        events: Record<string, unknown>[];
      };
      expect(Object.keys(body)).toEqual(['api_key', 'events']);
      expect(Object.keys(body.events[0])).toEqual([
        'device_id',
        'event_type',
        'time',
        'insert_id',
        'event_properties',
      ]);
      expect(body.events[0].event_properties).toEqual(
        roomJoinedEvent(DEVICE_ID).properties,
      );
    });

    it.each([
      {
        failure: '응답이 거부되어',
        fail: () => Promise.reject(new Error('network')),
      },
      {
        failure: '호출 중 동기로 예외가 나',
        fail: () => {
          throw new TypeError('invalid');
        },
      },
    ])('전송이 $failure 실패해도 예외를 던지지 않는다', async ({ fail }) => {
      // given
      jest.spyOn(globalThis, 'fetch').mockImplementation(fail);
      const tracker = trackerWith(API_KEY);

      // when & then
      expect(() => tracker.track(roomJoinedEvent(DEVICE_ID))).not.toThrow();
      await new Promise((resolve) => setImmediate(resolve));
    });
  });
});
