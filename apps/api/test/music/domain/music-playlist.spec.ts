import { NotFoundException } from '@nestjs/common';
import { MusicPlaylist } from '../../../src/music/domain/music-playlist';

describe('MusicPlaylist', () => {
  it('주입한 난수에 따라 곡 순서를 섞는다', () => {
    // given
    const urls = ['a.mp3', 'b.mp3', 'c.mp3'];
    const alwaysZero = () => 0;

    // when
    const playlist = MusicPlaylist.create(urls, alwaysZero);

    // then
    expect(playlist.urls).toEqual(['b.mp3', 'c.mp3', 'a.mp3']);
  });

  it.each([
    { name: '항상 0', urls: ['a.mp3', 'b.mp3', 'c.mp3', 'd.mp3'], pick: 0 },
    {
      name: '항상 마지막',
      urls: ['a.mp3', 'b.mp3', 'c.mp3', 'd.mp3'],
      pick: -1,
    },
    { name: '곡 1개', urls: ['a.mp3'], pick: 0 },
  ])('모든 곡을 빠짐없이 한 번씩 담는다 ($name)', ({ urls, pick }) => {
    // given
    const nextInt = (bound: number) => (pick < 0 ? bound - 1 : pick);

    // when
    const playlist = MusicPlaylist.create(urls, nextInt);

    // then
    expect([...playlist.urls].sort()).toEqual([...urls].sort());
  });

  it('저장된 음악이 없으면 NotFoundException을 던진다', () => {
    // given
    const urls: string[] = [];

    // when & then
    expect(() => MusicPlaylist.create(urls, () => 0)).toThrow(
      NotFoundException,
    );
  });
});
