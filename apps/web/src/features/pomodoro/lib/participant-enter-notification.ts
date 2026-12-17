import type { Participant } from '@pomodoro/shared';

export interface ParticipantEnterNotification {
  title: string;
  options: NotificationOptions;
}

// [멋진토마토] → '멋진토마토님이 들어왔어요', [멋진토마토, 느긋한토마토] → '멋진토마토님 외 1명이 들어왔어요'
// tag에 들어온 참여자 ID를 넣어, 같은 방 여러 탭이 같은 입장을 알리면 하나로 합쳐진다.
// 소리는 입장 알림음이 맡으므로 알림은 조용히 띄운다
export function buildParticipantEnterNotification(
  roomId: string,
  [first, ...rest]: readonly [Participant, ...Participant[]],
): ParticipantEnterNotification {
  const title =
    rest.length === 0
      ? `${first.nickname}님이 들어왔어요`
      : `${first.nickname}님 외 ${rest.length}명이 들어왔어요`;
  const enteredIds = [first, ...rest].map(({ id }) => id).join(',');

  return {
    title,
    options: {
      tag: `pomodoro:${roomId}:enter:${enteredIds}`,
      silent: true,
    },
  };
}
