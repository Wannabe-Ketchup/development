import { Module } from '@nestjs/common';
import { Random } from '../common/random/random';
import { CryptoRandom } from '../common/random/crypto.random';
import { MusicController } from './controller/music.controller';
import { ShuffleMusicPlaylistService } from './service/shuffle-music-playlist.service';
import { MusicRepository } from './repository/music.repository';
import { InMemoryMusicRepository } from './repository/in-memory.music.repository';
import { S3ClientProvider } from './config/s3-client.provider';
import { LoadS3MusicService } from './service/load-s3-music.service';

@Module({
  controllers: [MusicController],
  providers: [
    S3ClientProvider,
    LoadS3MusicService,
    ShuffleMusicPlaylistService,
    { provide: MusicRepository, useClass: InMemoryMusicRepository },
    { provide: Random, useClass: CryptoRandom },
  ],
})
export class MusicModule {}
