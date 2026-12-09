import { useState, useRef, useEffect } from 'react';
import { fetchMusicPlaylist } from '@/api/music';

type MusicPlayerState = 'idle' | 'loading' | 'playing';

export function useMusicPlayer() {
  const [playState, setPlayState] = useState<MusicPlayerState>('idle');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<string[]>([]);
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
      queueRef.current = urls;
      // 곡이 끝나거나 불러오지 못하면 다음 곡으로 넘어간다
      audio.onended = playNextTrack;
      audio.onerror = playNextTrack;
      // 목록이 비어 있으면 playNextTrack이 바로 idle로 되돌린다
      setPlayState('playing');
      playNextTrack();
    } catch (error) {
      console.error(error);
      if (session === sessionRef.current) stopMusic();
    }
  };

  const playNextTrack = () => {
    const audio = audioRef.current;
    const url = queueRef.current.shift();
    // 한 바퀴를 다 돌면 멈춘다
    if (!audio || url === undefined) {
      stopMusic();
      return;
    }
    audio.src = url;
    audio.play().catch((error: unknown) => {
      // 브라우저가 자동 재생을 막으면 멈춘다. 그 밖의 실패는 onerror가 다음 곡으로 넘긴다
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        stopMusic();
      }
    });
  };

  const stopMusic = () => {
    sessionRef.current++;
    queueRef.current = [];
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
