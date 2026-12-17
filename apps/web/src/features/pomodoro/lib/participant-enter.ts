import type { Participant } from '@pomodoro/shared';

// 직전 목록에 없던 다른 참여자가 다음 목록에 있는지. 나는 빼고 본다.
// 유예 안에 다시 연결된 참여자는 목록에서 빠진 적이 없어 새로 생긴 것이 아니다
export function hasNewOtherParticipant(
  prevIds: ReadonlySet<string>,
  nextParticipants: readonly Participant[],
  selfId: string,
): boolean {
  return nextParticipants.some(({ id }) => id !== selfId && !prevIds.has(id));
}
