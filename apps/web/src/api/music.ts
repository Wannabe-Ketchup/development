import type { MusicPlaylistResponse } from '@pomodoro/shared';
import { api } from './http';

export async function fetchMusicPlaylist(): Promise<string[]> {
  const response = await api('/api/music/playlist');
  if (!response.ok) {
    throw new Error('서버로부터 음악을 불러오는데 실패했습니다.');
  }
  const data: MusicPlaylistResponse = await response.json();
  return data.urls;
}
