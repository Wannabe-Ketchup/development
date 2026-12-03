import { Injectable } from '@nestjs/common';
import { Random } from '../../common/random/random';
import { MusicPlaylist } from '../domain/music-playlist';
import { MusicRepository } from '../repository/music.repository';

@Injectable()
export class ShuffleMusicPlaylistService {
  constructor(
    private readonly musicRepository: MusicRepository,
    private readonly random: Random,
  ) {}

  shuffleMusicPlaylist(): MusicPlaylist {
    return MusicPlaylist.create(this.musicRepository.findAll(), (bound) =>
      this.random.nextInt(bound),
    );
  }
}
