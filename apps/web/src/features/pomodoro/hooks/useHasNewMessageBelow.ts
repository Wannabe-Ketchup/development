import { useState } from 'react';
import type { ChatMessage } from '@pomodoro/shared';
import { getLastMessageId, hasUnreadMessage } from '../lib/chat-messages';

interface UseHasNewMessageBelowParams {
  messages: ChatMessage[];
  selfParticipantId: string;
  // 목록이 맨 아래를 따라가는 중인지(useStickToBottom)
  isStuck: boolean;
}

// 위로 올려 지난 대화를 보는 동안 다른 사람의 새 메시지가 아래에 왔는지. 맨 아래로 돌아오면 사라진다
export function useHasNewMessageBelow({
  messages,
  selfParticipantId,
  isStuck,
}: UseHasNewMessageBelowParams): boolean {
  const lastId = getLastMessageId(messages);
  // 맨 아래를 따라가던 마지막 순간까지 받은 메시지 번호. 그 뒤에 온 메시지가 새 메시지다
  const [seenLastId, setSeenLastId] = useState(lastId);
  if (isStuck && seenLastId !== lastId) setSeenLastId(lastId);

  return !isStuck && hasUnreadMessage(messages, seenLastId, selfParticipantId);
}
