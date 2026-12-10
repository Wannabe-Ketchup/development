import type { MusicPlaylistResponse as MusicPlaylistResponseShape } from '@pomodoro/shared';
import type { MusicPlaylist } from '../domain/music-playlist';

export class MusicPlaylistResponse implements MusicPlaylistResponseShape {
  private constructor(public readonly urls: string[]) {}

  static from(playlist: MusicPlaylist): MusicPlaylistResponse {
    return new MusicPlaylistResponse([...playlist.urls]);
  }
}
