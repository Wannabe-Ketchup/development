import { NotFoundException } from '@nestjs/common';

// 전체 곡을 한 번씩 담은 무작위 재생 순서
export class MusicPlaylist {
  private constructor(readonly urls: readonly string[]) {}

  // nextInt(bound): 0 이상 bound 미만 정수
  static create(
    urls: readonly string[],
    nextInt: (bound: number) => number,
  ): MusicPlaylist {
    if (urls.length === 0) {
      throw new NotFoundException('저장된 음악이 없습니다.');
    }

    const shuffled = [...urls];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = nextInt(i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return new MusicPlaylist(shuffled);
  }
}
