import * as amplitude from '@amplitude/analytics-browser';
import { initAnalytics, maskRoomPath } from './analytics';

vi.mock('@amplitude/analytics-browser');

describe('initAnalytics', () => {
  afterEach(() => {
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
