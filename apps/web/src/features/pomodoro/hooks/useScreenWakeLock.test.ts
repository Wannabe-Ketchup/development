import { act, renderHook } from '@testing-library/react';
import type { Mock } from 'vitest';
import { useScreenWakeLock } from './useScreenWakeLock';

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

function mockWakeLock(implementation: () => Promise<unknown>) {
  const request = vi.fn(implementation);
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: { request },
  });
  return request;
}

async function flushPromises() {
  await act(async () => {});
}

describe('useScreenWakeLock', () => {
  let release: Mock;
  let request: Mock;

  beforeEach(() => {
    setVisibility('visible');
    release = vi.fn().mockResolvedValue(undefined);
    request = mockWakeLock(() => Promise.resolve({ release }));
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'wakeLock');
  });

  it('타이머가 진행 중이면 화면 켜짐을 유지한다', async () => {
    // given
    const isEnabled = true;

    // when
    renderHook(() => useScreenWakeLock(isEnabled));
    await flushPromises();

    // then
    const expectedType = 'screen';
    expect(request).toHaveBeenCalledWith(expectedType);
  });

  it('진행 중이 아니게 되면 화면 켜짐을 해제한다', async () => {
    // given
    const { rerender } = renderHook(
      ({ isEnabled }) => useScreenWakeLock(isEnabled),
      { initialProps: { isEnabled: true } },
    );
    await flushPromises();

    // when
    rerender({ isEnabled: false });

    // then
    const expectedReleaseCount = 1;
    expect(release).toHaveBeenCalledTimes(expectedReleaseCount);
  });

  it('화면이 숨겨졌다가 다시 보이면 화면 켜짐을 다시 유지한다', async () => {
    // given
    renderHook(() => useScreenWakeLock(true));
    await flushPromises();

    // when
    setVisibility('hidden');
    setVisibility('visible');
    await flushPromises();

    // then
    const expectedRequestCount = 2;
    expect(request).toHaveBeenCalledTimes(expectedRequestCount);
  });

  it('언마운트하면 화면 켜짐을 해제한다', async () => {
    // given
    const { unmount } = renderHook(() => useScreenWakeLock(true));
    await flushPromises();

    // when
    unmount();

    // then
    const expectedReleaseCount = 1;
    expect(release).toHaveBeenCalledTimes(expectedReleaseCount);
  });

  it('유지 요청이 끝나기 전에 진행 중이 아니게 되면 받은 잠금을 바로 해제한다', async () => {
    // given
    const { rerender } = renderHook(
      ({ isEnabled }) => useScreenWakeLock(isEnabled),
      { initialProps: { isEnabled: true } },
    );

    // when
    rerender({ isEnabled: false });
    await flushPromises();

    // then
    const expectedReleaseCount = 1;
    expect(release).toHaveBeenCalledTimes(expectedReleaseCount);
  });

  it('브라우저가 거절해도 오류 없이 넘어간다', async () => {
    // given
    mockWakeLock(() => Promise.reject(new DOMException('', 'NotAllowedError')));

    // when
    const render = async () => {
      renderHook(() => useScreenWakeLock(true));
      await flushPromises();
    };

    // then
    await expect(render()).resolves.toBeUndefined();
  });

  it('브라우저가 지원하지 않아도 오류 없이 넘어간다', () => {
    // given
    Reflect.deleteProperty(navigator, 'wakeLock');

    // when
    const render = () => renderHook(() => useScreenWakeLock(true));

    // then
    expect(render).not.toThrow();
  });
});
