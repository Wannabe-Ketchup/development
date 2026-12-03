import { Controller, Get } from '@nestjs/common';
import { MusicPlaylistResponse } from '../dto/music-playlist-response.dto';
import { ShuffleMusicPlaylistService } from '../service/shuffle-music-playlist.service';

@Controller('music')
export class MusicController {
  constructor(
    private readonly shuffleMusicPlaylistService: ShuffleMusicPlaylistService,
  ) {}

  @Get('/playlist')
  getPlaylist(): MusicPlaylistResponse {
    return MusicPlaylistResponse.from(
      this.shuffleMusicPlaylistService.shuffleMusicPlaylist(),
    );
  }
}
