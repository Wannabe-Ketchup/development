import * as amplitude from '@amplitude/analytics-browser';
import { initAnalytics, maskRoomPath } from './analytics';

vi.mock('@amplitude/analytics-browser');

describe('initAnalytics', () => {
  const nav = (globalPrivacyControl?: boolean) =>
    ({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      maxTouchPoints: 0,
      globalPrivacyControl,
    }) as unknown as Navigator;

  afterEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it('운영 빌드가 아니면 키가 있어도 앰플리튜드를 초기화하지 않는다', () => {
    // given
    const apiKey = 'dummy-key';
    const isProductionBuild = false;

    // when
    initAnalytics(apiKey, isProductionBuild);

    // then
    expect(amplitude.init).not.toHaveBeenCalled();
    expect(amplitude.add).not.toHaveBeenCalled();
  });

  it('키가 없거나 공백이면 앰플리튜드를 초기화하지 않는다', () => {
    // given
    vi.stubEnv('VITE_AMPLITUDE_API_KEY', '');
    const apiKeys = [undefined, '', '   '];

    // when
    apiKeys.forEach((apiKey) => initAnalytics(apiKey, true));

    // then
    expect(amplitude.init).not.toHaveBeenCalled();
  });

  it('브라우저가 GPC를 보내면 분석을 켜지 않고 기기 ID도 없다', () => {
    // given
    const gpcNavigator = nav(true);

    // when
    initAnalytics('dummy-key', true, gpcNavigator, localStorage);

    // then
    expect(amplitude.init).not.toHaveBeenCalled();
    expect(localStorage.getItem('pomodoro-analytics-device-id')).toBeNull();
  });

  it('저장된 기기 ID가 UUID면 그 값으로 중계 경로를 거쳐 켠다', () => {
    // given
    const savedId = '0f8fad5b-d9cb-469f-a165-70867728950e';
    localStorage.setItem('pomodoro-analytics-device-id', savedId);

    // when
    initAnalytics('dummy-key', true, nav(), localStorage);

    // then
    expect(vi.mocked(amplitude.init).mock.calls[0][1]).toMatchObject({
      deviceId: savedId,
      serverUrl: '/relay',
    });
  });

  it.each([
    { situation: '없으면', saved: null },
    { situation: 'UUID가 아니면', saved: 'broken-id' },
  ])(
    '저장된 기기 ID가 $situation 새로 만들어 저장하고 그 값으로 켠다',
    ({ saved }) => {
      // given
      if (saved) localStorage.setItem('pomodoro-analytics-device-id', saved);

      // when
      initAnalytics('dummy-key', true, nav(), localStorage);

      // then
      const createdId = localStorage.getItem('pomodoro-analytics-device-id');
      expect(createdId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      );
      expect(vi.mocked(amplitude.init).mock.calls[0][1]).toMatchObject({
        deviceId: createdId,
      });
    },
  );

  it('운영 빌드에 키가 있으면 IP와 입력·클릭 수집을 끈 채 초기화한다', () => {
    // given
    const apiKey = 'dummy-key';

    // when
    initAnalytics(apiKey, true);

    // then
    expect(amplitude.init).toHaveBeenCalledWith(
      apiKey,
      expect.objectContaining({
        identityStorage: 'localStorage',
        trackingOptions: { ipAddress: false },
        autocapture: expect.objectContaining({
          pageViews: true,
          sessions: true,
          attribution: true,
          formInteractions: false,
          elementInteractions: false,
          fileDownloads: false,
          pageUrlEnrichment: false,
        }),
      }),
    );
  });

  it('운영 빌드에 키가 있으면 보내는 이벤트의 방 경로를 가리는 플러그인을 등록한다', async () => {
    // given
    initAnalytics('dummy-key', true);
    const plugin = vi.mocked(amplitude.add).mock.calls[0][0];
    const event = {
      event_type: '[Amplitude] Page Viewed',
      event_properties: { '[Amplitude] Page Path': '/pomodoro/abc123' },
      user_properties: {
        $set: { referrer: 'https://example.com/pomodoro/ZZ9' },
      },
    };

    // when
    const result = await plugin.execute?.(event);

    // then
    const expected = {
      event_properties: { '[Amplitude] Page Path': '/pomodoro/:id' },
      user_properties: {
        $set: { referrer: 'https://example.com/pomodoro/:id' },
      },
    };
    expect(plugin.type).toBe('enrichment');
    expect(result).toMatchObject(expected);
  });
});

describe('maskRoomPath', () => {
  it('문자열·중첩 객체 안의 방 경로를 /pomodoro/:id로 바꾸고 나머지 값은 그대로 둔다', () => {
    // given
    const input = {
      page: 'https://example.com/pomodoro/abc123?x=1',
      nested: { referrer: ['/pomodoro/ZZ9#top', '/'], count: 3, ok: true },
      lowercaseS: '/pomodoro/sess-id',
      withSpace: '/pomodoro/AB12 next',
      empty: null,
    };

    // when
    const result = maskRoomPath(input);

    // then
    const expected = {
      page: 'https://example.com/pomodoro/:id?x=1',
      nested: { referrer: ['/pomodoro/:id#top', '/'], count: 3, ok: true },
      lowercaseS: '/pomodoro/:id',
      withSpace: '/pomodoro/:id next',
      empty: null,
    };
    expect(result).toEqual(expected);
  });
});
