// 출처: Pixabay "New Notification 040" (Universfield)
import participantEnterAlarmUrl from '@/assets/participant-enter-alarm.mp3';
import {
  DEFAULT_SESSION_ALARM_ID,
  findSessionAlarm,
  type SessionAlarmId,
} from './session-alarms';

// Web Audio로 알림음을 낸다. iOS Safari가 <audio>의 volume을 무시해서 GainNode로 음량을 맞춘다.
// 페이지에 하나만 두고 세션 알림, 미리 듣기, 참여자 입장음이 함께 쓴다. 새 소리를 내면 이전 소리를 멈춘다.
// 소리 길: 파일 → GainNode(배율) → DynamicsCompressorNode(크게 키워도 찢어지지 않게 눌러 줌) → 스피커
// 세션 알림과 미리 듣기. 입장음은 따로 부른다(playParticipantEnter)
export type AlarmPlayKind = 'session' | 'preview';
type SoundKind = AlarmPlayKind | 'participant-enter';

// 배율을 키워도 소리가 찢어지지 않게 눌러 주는 설정(리미터)
const LIMITER = {
  thresholdDb: -3,
  knee: 0,
  ratio: 20,
  attackSec: 0.003,
  releaseSec: 0.1,
};
// 멈춰 있는 AudioContext를 깨운 뒤 재생을 시작하기까지 기다리는 최대 시간.
// 세션 알림은 놓치면 안 되니 느린 기기도 기다리고, 미리 듣기는 누른 직후 들려야 하니 짧게 기다린다.
// 입장음은 놓쳐도 되고 늦게 울리면 헷갈리므로 미리 듣기처럼 짧게 기다린다
const RESUME_WAIT_MS: Record<SoundKind, number> = {
  session: 3000,
  preview: 300,
  'participant-enter': 300,
};
const FULL_VOLUME_PERCENT = 50;

// 50%가 원래 크기(1배), 100%가 2배다
export function toGain(volumePercent: number): number {
  return volumePercent / FULL_VOLUME_PERCENT;
}

export interface AlarmPlayer {
  // 파일을 미리 받아 두기만 한다(방 입장·선택 변경 시). 한 번 받은 소리는 다시 받지 않는다
  preload(alarmId: SessionAlarmId): void;
  // 음량 0이면 아무것도 하지 않는다. 받지 못했으면 세션 알림은 기본음으로, 미리 듣기는 조용히 넘어간다.
  // 자동재생이 막혀 있으면 오류 없이 넘어간다
  play(
    alarmId: SessionAlarmId,
    volumePercent: number,
    kind: AlarmPlayKind,
  ): Promise<void>;
  // 입장음 파일을 미리 받아 둔다(방 입장 시)
  preloadParticipantEnter(): void;
  // 입장음을 한 번 낸다. 우선순위가 가장 낮다: 세션 알림·미리 듣기가 나거나 받는 중이면 건너뛰고,
  // 입장음이 나는 중에 세션 알림·미리 듣기가 오면 입장음이 끊긴다. 받지 못하면 대체음 없이 넘어간다
  playParticipantEnter(volumePercent: number): Promise<void>;
  // 재생 중인 소리가 미리 듣기일 때만 멈춘다(모달 닫기)
  stopPreview(): void;
  // 사용자 입력마다 부른다. 멈춰 있으면 AudioContext.resume()으로 깨운다
  unlock(): void;
}

interface PlayerDeps {
  createContext: () => AudioContext;
  fetchArrayBuffer: (url: string) => Promise<ArrayBuffer>;
}

interface PlayingSound {
  kind: SoundKind;
  source: AudioBufferSourceNode;
}

// 테스트에서 AudioContext와 파일 받기를 바꿔 끼운다
export function createAlarmPlayer({
  createContext,
  fetchArrayBuffer,
}: PlayerDeps): AlarmPlayer {
  let context: AudioContext | null = null;
  // 키는 소리 파일의 url
  const loadedBuffers = new Map<string, AudioBuffer>();
  const loadingBuffers = new Map<string, Promise<AudioBuffer | null>>();
  let playing: PlayingSound | null = null;
  // 가장 최근 재생 요청. 받는 동안 더 새로운 요청이 오면 먼저 온 요청은 소리를 내지 않는다.
  // 세션 알림이 미리 듣기보다 우선이라 둘을 따로 센다: 세션 요청은 기다리는 미리 듣기를 취소하지만,
  // 미리 듣기는 아직 받는 중인 세션 요청을 취소하지 못한다
  let latestSessionRequestId = 0;
  let latestPreviewRequestId = 0;
  let isSessionPending = false;
  // 받는 중인 입장음을 취소하는 데 쓴다. 세션 알림과 미리 듣기가 시작되면 올라간다
  let latestEnterRequestId = 0;

  // 지원하지 않는 브라우저에서는 null이라 소리 없이 넘어간다
  function getContext(): AudioContext | null {
    if (context) return context;
    try {
      context = createContext();
    } catch {
      return null;
    }
    return context;
  }

  // 실패한 소리는 기억하지 않아 다음에 다시 받는다
  function loadBuffer(
    audioContext: AudioContext,
    url: string,
  ): Promise<AudioBuffer | null> {
    const loaded = loadedBuffers.get(url);
    if (loaded) return Promise.resolve(loaded);
    const loading = loadingBuffers.get(url);
    if (loading) return loading;

    const request = (async () => {
      try {
        const data = await fetchArrayBuffer(url);
        const buffer = await audioContext.decodeAudioData(data);
        loadedBuffers.set(url, buffer);
        return buffer;
      } catch {
        return null;
      } finally {
        loadingBuffers.delete(url);
      }
    })();
    loadingBuffers.set(url, request);
    return request;
  }

  function stopPlaying() {
    if (!playing) return;
    const { source } = playing;
    playing = null;
    try {
      source.stop();
      source.disconnect();
    } catch {
      // 이미 끝난 소리다
    }
  }

  // 자동재생이 막혀 있으면 깨우지 못해 false를 돌려준다
  async function ensureRunning(
    audioContext: AudioContext,
    waitMs: number,
  ): Promise<boolean> {
    if (audioContext.state !== 'running') {
      // 막힌 환경에서는 resume()이 끝나지 않을 수 있어 정해진 시간까지만 기다린다
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, waitMs);
      });
      await Promise.race([audioContext.resume().catch(() => {}), timeout]);
      clearTimeout(timer);
    }
    return audioContext.state === 'running';
  }

  function start(
    audioContext: AudioContext,
    buffer: AudioBuffer,
    volumePercent: number,
    kind: SoundKind,
  ) {
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    const gain = audioContext.createGain();
    gain.gain.value = toGain(volumePercent);
    const limiter = audioContext.createDynamicsCompressor();
    limiter.threshold.value = LIMITER.thresholdDb;
    limiter.knee.value = LIMITER.knee;
    limiter.ratio.value = LIMITER.ratio;
    limiter.attack.value = LIMITER.attackSec;
    limiter.release.value = LIMITER.releaseSec;

    source.connect(gain);
    gain.connect(limiter);
    limiter.connect(audioContext.destination);

    const sound = { kind, source };
    source.onended = () => {
      if (playing === sound) playing = null;
    };
    playing = sound;
    source.start(0);
  }

  return {
    preload(alarmId) {
      const audioContext = getContext();
      if (!audioContext) return;
      void loadBuffer(audioContext, findSessionAlarm(alarmId).url);
    },

    async play(alarmId, volumePercent, kind) {
      if (volumePercent <= 0) return;
      const audioContext = getContext();
      if (!audioContext) return;
      if (kind === 'preview' && isSessionPending) return;

      const isSession = kind === 'session';
      // 세션 요청은 기다리는 미리 듣기도 취소한다
      latestPreviewRequestId += 1;
      // 받는 중인 입장음도 취소한다
      latestEnterRequestId += 1;
      const requestId = isSession
        ? ++latestSessionRequestId
        : latestPreviewRequestId;
      const isLatest = () =>
        isSession
          ? requestId === latestSessionRequestId
          : requestId === latestPreviewRequestId;
      if (isSession) isSessionPending = true;
      stopPlaying();

      try {
        let buffer = await loadBuffer(
          audioContext,
          findSessionAlarm(alarmId).url,
        );
        if (!buffer && isSession) {
          buffer = await loadBuffer(
            audioContext,
            findSessionAlarm(DEFAULT_SESSION_ALARM_ID).url,
          );
        }
        if (!buffer || !isLatest()) return;

        const isRunning = await ensureRunning(
          audioContext,
          RESUME_WAIT_MS[kind],
        );
        if (!isRunning || !isLatest()) return;

        start(audioContext, buffer, volumePercent, kind);
      } catch {
        // 자동재생이 막히면 화면 표시로만 알린다
      } finally {
        if (isSession && isLatest()) isSessionPending = false;
      }
    },

    preloadParticipantEnter() {
      const audioContext = getContext();
      if (!audioContext) return;
      void loadBuffer(audioContext, participantEnterAlarmUrl);
    },

    async playParticipantEnter(volumePercent) {
      if (volumePercent <= 0) return;
      const audioContext = getContext();
      if (!audioContext) return;
      // 입장음은 다른 소리에 양보한다. 나는 중이거나 받는 중이면 건너뛴다
      const isOtherSoundBusy = () =>
        isSessionPending ||
        (playing !== null && playing.kind !== 'participant-enter');
      if (isOtherSoundBusy()) return;

      const requestId = ++latestEnterRequestId;
      const isCancelled = () =>
        requestId !== latestEnterRequestId || isOtherSoundBusy();

      try {
        // 받지 못하면 기본 알림음으로 대신하지 않는다. 세션이 바뀐 것으로 오해한다
        const buffer = await loadBuffer(audioContext, participantEnterAlarmUrl);
        if (!buffer || isCancelled()) return;

        const isRunning = await ensureRunning(
          audioContext,
          RESUME_WAIT_MS['participant-enter'],
        );
        if (!isRunning || isCancelled()) return;

        stopPlaying();
        start(audioContext, buffer, volumePercent, 'participant-enter');
      } catch {
        // 자동재생이 막히면 소리 없이 넘어간다
      }
    },

    stopPreview() {
      // 아직 받는 중인 미리 듣기도 소리를 내지 않게 한다
      latestPreviewRequestId += 1;
      if (playing?.kind === 'preview') stopPlaying();
    },

    unlock() {
      const audioContext = getContext();
      // 이미 깨어 있으면 할 일이 없다. 사용자 입력마다 불려도 부담이 없게 한다
      if (!audioContext || audioContext.state === 'running') return;
      void audioContext.resume().catch(() => {});
      // iOS Safari는 resume()만으로는 소리가 풀리지 않을 때가 있어, 입력 안에서 빈 소리를 한 번 재생한다
      try {
        const silence = audioContext.createBufferSource();
        silence.buffer = audioContext.createBuffer(
          1,
          1,
          audioContext.sampleRate,
        );
        silence.connect(audioContext.destination);
        silence.start(0);
      } catch {
        // 빈 소리를 내지 못해도 resume()으로 풀리는 브라우저가 많다
      }
    },
  };
}

// Safari 16.4+의 오디오 세션. 표준 타입에 아직 없어 필요한 만큼만 적는다
interface NavigatorWithAudioSession extends Navigator {
  audioSession?: { type: string };
}

export const alarmPlayer: AlarmPlayer = createAlarmPlayer({
  createContext: () => {
    // iOS는 Web Audio를 효과음으로 다뤄 무음 스위치를 따르고 소리가 막히기도 한다.
    // <audio>로 내던 지금 알림음처럼 미디어 재생으로 다루게 한다
    const { audioSession } = navigator as NavigatorWithAudioSession;
    if (audioSession) audioSession.type = 'playback';
    return new AudioContext();
  },
  fetchArrayBuffer: async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`알림음을 받지 못했다: ${res.status}`);
    return res.arrayBuffer();
  },
});
