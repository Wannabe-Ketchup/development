import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { MusicPlaylistResponse } from '@pomodoro/shared';
import { Random } from '../../../src/common/random/random';
import { MusicController } from '../../../src/music/controller/music.controller';
import { InMemoryMusicRepository } from '../../../src/music/repository/in-memory.music.repository';
import { MusicRepository } from '../../../src/music/repository/music.repository';
import { ShuffleMusicPlaylistService } from '../../../src/music/service/shuffle-music-playlist.service';

class FixedRandom extends Random {
  nextInt(): number {
    return 0;
  }
}

describe('MusicController', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MusicController],
      providers: [
        ShuffleMusicPlaylistService,
        { provide: MusicRepository, useClass: InMemoryMusicRepository },
        { provide: Random, useClass: FixedRandom },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /music/playlist', () => {
    it('GET /music/playlist는 200과 urls 배열을 응답한다', async () => {
      // given
      app.get<MusicRepository>(MusicRepository).save(['a.mp3', 'b.mp3']);

      // when
      const response = await request(app.getHttpServer())
        .get('/music/playlist')
        .expect(200);

      // then
      const body = response.body as MusicPlaylistResponse;
      expect(body.urls).toEqual(['b.mp3', 'a.mp3']);
    });

    it('저장된 음악이 없으면 404를 응답한다', async () => {
      // given
      app.get<MusicRepository>(MusicRepository).save([]);

      // when & then
      await request(app.getHttpServer()).get('/music/playlist').expect(404);
    });
  });
});
