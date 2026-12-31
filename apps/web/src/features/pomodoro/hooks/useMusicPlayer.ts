import { useState, useRef, useEffect } from 'react';
import { fetchMusicPlaylist } from '@/api/music';

type MusicPlayerState = 'idle' | 'loading' | 'playing';

export function useMusicPlayer() {
  const [playState, setPlayState] = useState<MusicPlayerState>('idle');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // 처음 받은 순서를 그대로 두고 인덱스로 돈다
  const playlistRef = useRef<string[]>([]);
  const nextIndexRef = useRef(0);
  const failureCountRef = useRef(0);
  // 재생할 때마다 올린다. 중지·언마운트 뒤에 도착한 재생목록을 버리는 데 쓴다
  const sessionRef = useRef(0);

  useEffect(() => {
    return () => stopMusic();
  }, []);

  const toggleMusic = () => {
    if (playState === 'idle') {
      playMusic();
    } else if (playState === 'playing') {
      stopMusic();
    }
  };

  const playMusic = async () => {
    const session = ++sessionRef.current;
    setPlayState('loading');
    try {
      const urls = await fetchMusicPlaylist();
      if (session !== sessionRef.current) return;

      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      playlistRef.current = urls;
      nextIndexRef.current = 0;
      failureCountRef.current = 0;
      audio.onended = handleTrackEnded;
      audio.onerror = handleTrackError;
      // 목록이 비어 있으면 playNextTrack이 바로 idle로 되돌린다
      setPlayState('playing');
      playNextTrack();
    } catch (error) {
      console.error(error);
      if (session === sessionRef.current) stopMusic();
    }
  };

  const handleTrackEnded = () => {
    failureCountRef.current = 0;
    playNextTrack();
  };

  // 모든 곡을 연달아 불러오지 못하면 끝없이 건너뛰지 않게 멈춘다
  const handleTrackError = () => {
    failureCountRef.current++;
    const hasFailedEveryTrack =
      failureCountRef.current >= playlistRef.current.length;
    if (hasFailedEveryTrack) {
      stopMusic();
      return;
    }
    playNextTrack();
  };

  const playNextTrack = () => {
    const audio = audioRef.current;
    const playlist = playlistRef.current;
    if (!audio || playlist.length === 0) {
      stopMusic();
      return;
    }
    // 마지막 곡 다음은 첫 곡이다
    audio.src = playlist[nextIndexRef.current];
    nextIndexRef.current = (nextIndexRef.current + 1) % playlist.length;
    audio.play().catch((error: unknown) => {
      // 브라우저가 자동 재생을 막으면 멈춘다. 그 밖의 실패는 onerror가 다음 곡으로 넘긴다
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        stopMusic();
      }
    });
  };

  const stopMusic = () => {
    sessionRef.current++;
    playlistRef.current = [];
    nextIndexRef.current = 0;
    failureCountRef.current = 0;
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
    }
    setPlayState('idle');
  };

  return { playState, toggleMusic };
}
