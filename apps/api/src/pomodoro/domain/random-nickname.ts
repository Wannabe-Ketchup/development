import { ServiceUnavailableException } from '@nestjs/common';

const NICKNAME_ADJECTIVES = ['졸린', '배고픈', '느긋한', '즐거운', '멋진'];
const RANDOM_NICKNAMES = NICKNAME_ADJECTIVES.map(
  (adjective) => `${adjective}토마토`,
);

export class RandomNickname {
  private constructor() {}

  // 피할 닉네임을 뺀 후보에서 하나를 고른다. 다시 뽑는 반복이 없어 후보가 모자라도 멈추지 않는다.
  // 참여 중·기억된 닉네임을 모두 피할 수 없으면 참여 중인 닉네임만 피한다.
  // 정원(4) < 후보(5)라 참여 중인 닉네임만 피하면 항상 남는다. 그래도 없으면 503
  static pick(
    pickIndex: (bound: number) => number,
    isUsedByParticipant: (nickname: string) => boolean,
    isUsedByLeftParticipant: (nickname: string) => boolean,
  ): string {
    const unusedByParticipant = RANDOM_NICKNAMES.filter(
      (nickname) => !isUsedByParticipant(nickname),
    );
    const candidates = unusedByParticipant.filter(
      (nickname) => !isUsedByLeftParticipant(nickname),
    );
    const pool = candidates.length > 0 ? candidates : unusedByParticipant;
    if (pool.length === 0) {
      throw new ServiceUnavailableException(
        '닉네임을 정하지 못했습니다. 잠시 후 다시 시도해 주세요.',
      );
    }
    return pool[pickIndex(pool.length)];
  }
}
