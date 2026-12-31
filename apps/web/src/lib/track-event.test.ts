describe('trackEvent', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('분석이 켜지지 않았으면 이벤트를 보내지 않고 기기 ID도 없다', async () => {
    // given
    const { trackEvent, getAnalyticsDeviceId } = await import('./track-event');

    // when
    const send = () => trackEvent('home_viewed');

    // then
    expect(send).not.toThrow();
    expect(getAnalyticsDeviceId()).toBeUndefined();
  });

  it('분석이 켜진 뒤에는 등록된 전송 함수로 이벤트를 보낸다', async () => {
    // given
    const { trackEvent, registerAnalyticsSender } =
      await import('./track-event');
    const sender = vi.fn();
    registerAnalyticsSender(sender, 'device-1');

    // when
    trackEvent('lamp_toggled', { is_on: true });

    // then
    expect(sender).toHaveBeenCalledWith('lamp_toggled', { is_on: true });
  });
});
