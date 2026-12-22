import { act, renderHook } from '@testing-library/react';
import { fetchMusicPlaylist } from '@/api/music';
import { useMusicPlayer } from './useMusicPlayer';

vi.mock('@/api/music');

class FakeAudio {
  static instances: FakeAudio[] = [];

  src = '';
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  playedSrcs: string[] = [];

  constructor() {
    FakeAudio.instances.push(this);
  }

  play() {
    this.playedSrcs.push(this.src);
    return Promise.resolve();
  }

  pause() {}

  removeAttribute() {
    this.src = '';
  }
}

describe('useMusicPlayer', () => {
  beforeEach(() => {
    FakeAudio.instances = [];
    vi.stubGlobal('Audio', FakeAudio);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('곡이 끝나면 재생목록의 다음 곡을 재생한다', async () => {
    // given
    vi.mocked(fetchMusicPlaylist).mockResolvedValue(['a.mp3', 'b.mp3']);
    const { result } = renderHook(() => useMusicPlayer());
    await act(async () => result.current.toggleMusic());

    // when
    act(() => FakeAudio.instances[0].onended?.());

    // then
    expect(FakeAudio.instances[0].playedSrcs).toEqual(['a.mp3', 'b.mp3']);
    expect(result.current.playState).toBe('playing');
  });

  it('마지막 곡이 끝나면 처음 순서 그대로 첫 곡부터 다시 재생한다', async () => {
    // given
    vi.mocked(fetchMusicPlaylist).mockResolvedValue(['a.mp3', 'b.mp3']);
    const { result } = renderHook(() => useMusicPlayer());
    await act(async () => result.current.toggleMusic());

    // when
    act(() => FakeAudio.instances[0].onended?.());
    act(() => FakeAudio.instances[0].onended?.());
    act(() => FakeAudio.instances[0].onended?.());

    // then
    const expectedSrcs = ['a.mp3', 'b.mp3', 'a.mp3', 'b.mp3'];
    expect(FakeAudio.instances[0].playedSrcs).toEqual(expectedSrcs);
    expect(fetchMusicPlaylist).toHaveBeenCalledTimes(1);
    expect(result.current.playState).toBe('playing');
  });

  it('곡이 하나뿐이면 그 곡을 반복 재생한다', async () => {
    // given
    vi.mocked(fetchMusicPlaylist).mockResolvedValue(['a.mp3']);
    const { result } = renderHook(() => useMusicPlayer());
    await act(async () => result.current.toggleMusic());

    // when
    act(() => FakeAudio.instances[0].onended?.());
    act(() => FakeAudio.instances[0].onended?.());

    // then
    const expectedSrcs = ['a.mp3', 'a.mp3', 'a.mp3'];
    expect(FakeAudio.instances[0].playedSrcs).toEqual(expectedSrcs);
    expect(result.current.playState).toBe('playing');
  });

  it('모든 곡을 연달아 불러오지 못하면 재생을 멈춘다', async () => {
    // given
    vi.mocked(fetchMusicPlaylist).mockResolvedValue(['a.mp3', 'b.mp3']);
    const { result } = renderHook(() => useMusicPlayer());
    await act(async () => result.current.toggleMusic());
    const audio = FakeAudio.instances[0];

    // when
    act(() => audio.onerror?.());
    act(() => audio.onerror?.());

    // then
    const expectedSrcs = ['a.mp3', 'b.mp3'];
    expect(audio.playedSrcs).toEqual(expectedSrcs);
    expect(result.current.playState).toBe('idle');
  });

  it('곡이 하나뿐인데 불러오지 못하면 재생을 멈춘다', async () => {
    // given
    vi.mocked(fetchMusicPlaylist).mockResolvedValue(['a.mp3']);
    const { result } = renderHook(() => useMusicPlayer());
    await act(async () => result.current.toggleMusic());
    const audio = FakeAudio.instances[0];

    // when
    act(() => audio.onerror?.());

    // then
    const expectedSrcs = ['a.mp3'];
    expect(audio.playedSrcs).toEqual(expectedSrcs);
    expect(result.current.playState).toBe('idle');
  });

  it('중간에 한 곡이라도 끝까지 재생되면 연속 실패를 처음부터 센다', async () => {
    // given
    vi.mocked(fetchMusicPlaylist).mockResolvedValue([
      'a.mp3',
      'b.mp3',
      'c.mp3',
    ]);
    const { result } = renderHook(() => useMusicPlayer());
    await act(async () => result.current.toggleMusic());
    const audio = FakeAudio.instances[0];

    // when
    act(() => audio.onerror?.());
    act(() => audio.onended?.());
    act(() => audio.onerror?.());

    // then
    const expectedSrcs = ['a.mp3', 'b.mp3', 'c.mp3', 'a.mp3'];
    expect(audio.playedSrcs).toEqual(expectedSrcs);
    expect(result.current.playState).toBe('playing');
  });

  it('곡을 불러오지 못하면 건너뛰고 다음 곡을 재생한다', async () => {
    // given
    vi.mocked(fetchMusicPlaylist).mockResolvedValue(['a.mp3', 'b.mp3']);
    const { result } = renderHook(() => useMusicPlayer());
    await act(async () => result.current.toggleMusic());

    // when
    act(() => FakeAudio.instances[0].onerror?.());

    // then
    expect(FakeAudio.instances[0].playedSrcs).toEqual(['a.mp3', 'b.mp3']);
    expect(result.current.playState).toBe('playing');
  });

  it('중지했다가 다시 켜면 재생목록을 새로 받아 처음부터 재생한다', async () => {
    // given
    vi.mocked(fetchMusicPlaylist)
      .mockResolvedValueOnce(['a.mp3', 'b.mp3'])
      .mockResolvedValueOnce(['c.mp3', 'd.mp3']);
    const { result } = renderHook(() => useMusicPlayer());
    await act(async () => result.current.toggleMusic());

    // when
    act(() => result.current.toggleMusic());
    await act(async () => result.current.toggleMusic());

    // then
    expect(fetchMusicPlaylist).toHaveBeenCalledTimes(2);
    expect(FakeAudio.instances).toHaveLength(1);
    expect(FakeAudio.instances[0].playedSrcs).toEqual(['a.mp3', 'c.mp3']);
  });

  it('브라우저가 자동 재생을 막으면 재생을 멈춘다', async () => {
    // given
    vi.mocked(fetchMusicPlaylist).mockResolvedValue(['a.mp3', 'b.mp3']);
    vi.spyOn(FakeAudio.prototype, 'play').mockRejectedValueOnce(
      new DOMException('자동 재생 차단', 'NotAllowedError'),
    );
    const { result } = renderHook(() => useMusicPlayer());

    // when
    await act(async () => result.current.toggleMusic());

    // then
    expect(result.current.playState).toBe('idle');
  });

  it('재생목록을 받지 못하면 재생하지 않고 멈춘다', async () => {
    // given
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetchMusicPlaylist).mockRejectedValue(new Error('요청 실패'));
    const { result } = renderHook(() => useMusicPlayer());

    // when
    await act(async () => result.current.toggleMusic());

    // then
    expect(result.current.playState).toBe('idle');
    expect(FakeAudio.instances).toHaveLength(0);
  });

  it('재생목록이 비어 있으면 재생 중으로 바뀌지 않는다', async () => {
    // given
    vi.mocked(fetchMusicPlaylist).mockResolvedValue([]);
    const { result } = renderHook(() => useMusicPlayer());

    // when
    await act(async () => result.current.toggleMusic());

    // then
    expect(result.current.playState).toBe('idle');
  });

  it('재생목록을 받기 전에 방을 나가면 받은 목록을 재생하지 않는다', async () => {
    // given
    let resolvePlaylist: (urls: string[]) => void = () => {};
    vi.mocked(fetchMusicPlaylist).mockReturnValue(
      new Promise<string[]>((resolve) => {
        resolvePlaylist = resolve;
      }),
    );
    const { result, unmount } = renderHook(() => useMusicPlayer());
    act(() => result.current.toggleMusic());

    // when
    unmount();
    await act(async () => resolvePlaylist(['a.mp3']));

    // then
    expect(FakeAudio.instances).toHaveLength(0);
  });
});
