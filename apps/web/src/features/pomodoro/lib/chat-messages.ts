import type { ChatMessage } from '@pomodoro/shared';

// 같은 메시지가 chat_message, chat_history, 전송 응답으로 여러 번 올 수 있어 id로 합친다.
// 서버에서 지워진 오래된 메시지도 화면에 받은 것은 남긴다.
// 새 메시지가 없으면 받은 배열을 그대로 돌려줘 다시 그리지 않게 한다
export function mergeChatMessages(
  current: ChatMessage[],
  incoming: ChatMessage[],
): ChatMessage[] {
  const messageById = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) messageById.set(message.id, message);

  const hasNewMessage = messageById.size > current.length;
  if (!hasNewMessage) return current;
  return [...messageById.values()].sort((a, b) => a.id - b.id);
}

// 메시지가 없으면 0. id는 1부터라 어떤 메시지보다 작다
export function getLastMessageId(messages: ChatMessage[]): number {
  return messages.at(-1)?.id ?? 0;
}

const MS_PER_MINUTE = 60_000;

// 바로 앞 메시지와 보낸 사람·닉네임이 같고 같은 분에 보냈으면 이어 보낸 메시지로 보고 이름·시간을 다시 보여 주지 않는다.
// 그사이 닉네임을 바꿨으면 보낸 당시의 닉네임이 보이도록 이어 보낸 것으로 보지 않는다.
// 시간대는 15분 단위로만 차이 나서, UTC로 분을 잘라 비교해도 보는 사람의 시계로 같은 분인지와 같다
export function isContinuedMessage(
  previous: ChatMessage | undefined,
  message: ChatMessage,
): boolean {
  if (!previous) return false;
  const isSameSenderAndNickname =
    previous.senderId === message.senderId &&
    previous.nickname === message.nickname;
  if (!isSameSenderAndNickname) return false;
  const toMinute = (sentAt: string) =>
    Math.floor(Date.parse(sentAt) / MS_PER_MINUTE);
  return toMinute(previous.sentAt) === toMinute(message.sentAt);
}

// 내가 보낸 메시지는 다른 탭에서 보냈어도 안 읽은 메시지로 보지 않는다
export function hasUnreadMessage(
  messages: ChatMessage[],
  lastReadId: number,
  selfParticipantId: string,
): boolean {
  return messages.some(
    (message) =>
      message.id > lastReadId && message.senderId !== selfParticipantId,
  );
}
