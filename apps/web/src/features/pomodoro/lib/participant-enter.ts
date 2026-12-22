import type { Participant } from '@pomodoro/shared';

// 직전 목록에 없던 다른 참여자를 다음 목록 순서대로 돌려준다. 나는 빼고 본다.
// 유예 안에 다시 연결된 참여자는 목록에서 빠진 적이 없어 새로 생긴 것이 아니다
export function findNewOtherParticipants(
  prevIds: ReadonlySet<string>,
  nextParticipants: readonly Participant[],
  selfId: string,
): Participant[] {
  return nextParticipants.filter(({ id }) => id !== selfId && !prevIds.has(id));
}
