import { Test } from '@nestjs/testing';
import { Random } from '../../../src/common/random/random';
import { InMemoryMusicRepository } from '../../../src/music/repository/in-memory.music.repository';
import { MusicRepository } from '../../../src/music/repository/music.repository';
import { ShuffleMusicPlaylistService } from '../../../src/music/service/shuffle-music-playlist.service';

class FixedRandom extends Random {
  nextInt(): number {
    return 0;
  }
}

async function createService() {
  const moduleRef = await Test.createTestingModule({
    providers: [
      ShuffleMusicPlaylistService,
      { provide: MusicRepository, useClass: InMemoryMusicRepository },
      { provide: Random, useClass: FixedRandom },
    ],
  }).compile();

  return {
    service: moduleRef.get(ShuffleMusicPlaylistService),
    musicRepository: moduleRef.get(MusicRepository),
  };
}

describe('ShuffleMusicPlaylistService', () => {
  it('저장소에 저장된 음악으로 재생목록을 만든다', async () => {
    // given
    const { service, musicRepository } = await createService();
    musicRepository.save(['a.mp3', 'b.mp3', 'c.mp3']);

    // when
    const playlist = service.shuffleMusicPlaylist();

    // then
    expect(playlist.urls).toEqual(['b.mp3', 'c.mp3', 'a.mp3']);
  });
});
