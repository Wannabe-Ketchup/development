import { describe, it, expect, vi } from 'vitest';
import { createAlarmPlayer, toGain } from './alarm-player';

interface FakeSource {
  buffer: unknown;
  started: boolean;
  stopped: boolean;
  onended: (() => void) | null;
  connect: () => void;
  disconnect: () => void;
  start: () => void;
  stop: () => void;
}

interface FakeGain {
  gain: { value: number };
  connect: () => void;
}

function createFakeContext(options?: { state?: AudioContextState }) {
  const sources: FakeSource[] = [];
  const gains: FakeGain[] = [];
  const resume = vi.fn(() => Promise.resolve());
  const fake = {
    state: options?.state ?? 'running',
    destination: {},
    resume,
    decodeAudioData: vi.fn((data: ArrayBuffer) =>
      Promise.resolve({ decoded: data }),
    ),
    createBufferSource: () => {
      const source: FakeSource = {
        buffer: null,
        started: false,
        stopped: false,
        onended: null,
        connect: () => {},
        disconnect: () => {},
        start: () => {
          source.started = true;
        },
        stop: () => {
          source.stopped = true;
        },
      };
      sources.push(source);
      return source;
    },
    sampleRate: 48000,
    createBuffer: () => ({}),
    createGain: () => {
      const gain: FakeGain = { gain: { value: 1 }, connect: () => {} };
      gains.push(gain);
      return gain;
    },
    createDynamicsCompressor: () => ({
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 0 },
      attack: { value: 0 },
      release: { value: 0 },
      connect: () => {},
    }),
  };
  return { fake, sources, gains, resume };
}

function createPlayer(options?: {
  state?: AudioContextState;
  fetchArrayBuffer?: (url: string) => Promise<ArrayBuffer>;
}) {
  const context = createFakeContext({ state: options?.state });
  const fetchArrayBuffer = vi.fn(
    options?.fetchArrayBuffer ?? (() => Promise.resolve(new ArrayBuffer(8))),
  );
  const player = createAlarmPlayer({
    createContext: () => context.fake as unknown as AudioContext,
    fetchArrayBuffer,
  });
  return { player, fetchArrayBuffer, ...context };
}

describe('toGain', () => {
  it('음량 50%는 원래 크기로, 100%는 2배로 재생한다', () => {
    // then
    expect(toGain(50)).toBe(1);
    expect(toGain(100)).toBe(2);
    expect(toGain(25)).toBe(0.5);
  });
});

describe('alarm-player', () => {
  it('음량 50%는 원래 크기로, 100%는 2배로 재생한다', async () => {
    // given
    const { player, gains } = createPlayer();

    // when
    await player.play('alarm-2', 50, 'preview');
    await player.play('alarm-2', 100, 'preview');

    // then
    expect(gains.map((gain) => gain.gain.value)).toEqual([1, 2]);
  });

  it('음량이 0이면 재생하지 않는다', async () => {
    // given
    const { player, sources, fetchArrayBuffer } = createPlayer();

    // when
    await player.play('alarm-2', 0, 'session');

    // then
    expect(sources).toHaveLength(0);
    expect(fetchArrayBuffer).not.toHaveBeenCalled();
  });

  it('재생 중에 다른 소리를 재생하면 이전 소리를 멈춘다', async () => {
    // given
    const { player, sources } = createPlayer();
    await player.play('alarm-2', 50, 'preview');

    // when
    await player.play('alarm-3', 50, 'preview');

    // then
    expect(sources).toHaveLength(2);
    expect(sources[0].stopped).toBe(true);
    expect(sources[1].started).toBe(true);
    expect(sources[1].stopped).toBe(false);
  });

  it('미리 듣기 멈추기는 세션 알림을 멈추지 않는다', async () => {
    // given
    const { player, sources } = createPlayer();
    await player.play('alarm-2', 50, 'session');

    // when
    player.stopPreview();

    // then
    expect(sources[0].stopped).toBe(false);
  });

  it('세션 알림을 받는 중에 누른 미리 듣기는 세션 알림을 취소하지 못한다', async () => {
    // given
    let finishFetch: (data: ArrayBuffer) => void = () => {};
    const { player, sources } = createPlayer({
      fetchArrayBuffer: () =>
        new Promise<ArrayBuffer>((resolve) => {
          finishFetch = resolve;
        }),
    });
    const session = player.play('alarm-2', 50, 'session');

    // when
    await player.play('alarm-3', 50, 'preview');
    finishFetch(new ArrayBuffer(8));
    await session;

    // then
    expect(sources).toHaveLength(1);
    expect(sources[0].started).toBe(true);
  });

  it('미리 듣기 멈추기는 재생 중인 미리 듣기를 멈춘다', async () => {
    // given
    const { player, sources } = createPlayer();
    await player.play('alarm-2', 50, 'preview');

    // when
    player.stopPreview();

    // then
    expect(sources[0].stopped).toBe(true);
  });

  it('세션 알림 소리를 받지 못하면 기본 알림음으로 재생한다', async () => {
    // given
    const fetchedUrls: string[] = [];
    const { player, sources } = createPlayer({
      fetchArrayBuffer: (url) => {
        fetchedUrls.push(url);
        // 기본 알림음이 아닌 소리만 실패한다
        return fetchedUrls.length === 1
          ? Promise.reject(new Error('network'))
          : Promise.resolve(new ArrayBuffer(8));
      },
    });

    // when
    await player.play('alarm-4', 50, 'session');

    // then
    expect(fetchedUrls).toHaveLength(2);
    expect(sources).toHaveLength(1);
    expect(sources[0].started).toBe(true);
  });

  it('미리 듣기 소리를 받지 못하면 조용히 넘어간다', async () => {
    // given
    const { player, sources } = createPlayer({
      fetchArrayBuffer: () => Promise.reject(new Error('network')),
    });

    // when
    const result = player.play('alarm-4', 50, 'preview');

    // then
    await expect(result).resolves.toBeUndefined();
    expect(sources).toHaveLength(0);
  });

  it('받은 소리는 다시 받지 않는다', async () => {
    // given
    const { player, fetchArrayBuffer } = createPlayer();
    player.preload('alarm-2');

    // when
    await player.play('alarm-2', 50, 'preview');
    await player.play('alarm-2', 50, 'preview');

    // then
    expect(fetchArrayBuffer).toHaveBeenCalledTimes(1);
  });

  it('재생이 막혀도 오류 없이 넘어간다', async () => {
    // given
    const { player, sources, resume } = createPlayer({ state: 'suspended' });
    resume.mockRejectedValue(new Error('NotAllowedError'));

    // when
    const result = player.play('alarm-2', 50, 'session');

    // then
    await expect(result).resolves.toBeUndefined();
    expect(sources).toHaveLength(0);
  });

  it('멈춰 있을 때 잠금을 풀면 재개를 요청하고 빈 소리를 한 번 낸다', () => {
    // given
    const { player, resume, sources } = createPlayer({ state: 'suspended' });

    // when
    player.unlock();

    // then
    expect(resume).toHaveBeenCalledTimes(1);
    expect(sources).toHaveLength(1);
    expect(sources[0].started).toBe(true);
  });

  it('이미 깨어 있으면 잠금 풀기는 아무것도 하지 않는다', () => {
    // given
    const { player, resume } = createPlayer();

    // when
    player.unlock();

    // then
    expect(resume).not.toHaveBeenCalled();
  });

  it('세션 알림은 깨어나는 데 미리 듣기 대기 시간보다 오래 걸려도 울린다', async () => {
    // given
    vi.useFakeTimers();
    const { player, sources, resume, fake } = createPlayer({
      state: 'suspended',
    });
    const SLOW_RESUME_MS = 1000;
    resume.mockImplementation(
      () =>
        new Promise<void>((resolve) =>
          setTimeout(() => {
            fake.state = 'running';
            resolve();
          }, SLOW_RESUME_MS),
        ),
    );

    // when
    const result = player.play('alarm-2', 50, 'session');
    await vi.advanceTimersByTimeAsync(SLOW_RESUME_MS);
    await result;

    // then
    expect(sources).toHaveLength(1);
    expect(sources[0].started).toBe(true);
    vi.useRealTimers();
  });
});
