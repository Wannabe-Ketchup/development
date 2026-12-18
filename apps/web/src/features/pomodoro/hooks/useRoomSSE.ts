import { useEffect, useState } from 'react';
import { createRoomSseConnection } from '../../../api/sse';
import type { ChatMessage, Room, SseEventPayload } from '@pomodoro/shared';

export interface RoomStateChange {
  // 리셋으로 바뀐 방 상태인지. 리셋은 세션이 바뀌어도 알리지 않는다
  isReset: boolean;
  // 연결이 열린 뒤 처음 받은 방 상태인지. 서버는 연결이 열릴 때마다 방 상태를 먼저 보낸다.
  // 다시 연결되면 다시 true다
  isSnapshot: boolean;
}

export type SSEStatus = 'connecting' | 'connected' | 'error';

// 방 입장이 끝난 뒤에만 연결한다. 입장 전에 연결하면 서버가 참가자를 찾지 못해 거절한다.
export function useRoomSSE(
  roomId: string | undefined,
  isEntered: boolean,
  // 바뀌면 이전 연결을 닫고 새로 연다(다시 들어간 뒤 연결을 새로 맺을 때)
  reconnectKey: number,
  onRoomState: (room: Room, change: RoomStateChange) => void,
  onChatMessage: (message: ChatMessage) => void,
  onChatHistory: (messages: ChatMessage[]) => void,
) {
  const [status, setStatus] = useState<SSEStatus>('connecting');

  useEffect(() => {
    if (!roomId || !isEntered) return;

    setStatus('connecting');

    let isSnapshotPending = true;

    const connection = createRoomSseConnection(roomId, {
      onOpen: () => {
        isSnapshotPending = true;
        setStatus('connected');
      },
      onMessage: (event: SseEventPayload) => {
        switch (event.type) {
          case 'room_state':
          case 'pomodoro_reset': {
            const isSnapshot = isSnapshotPending;
            isSnapshotPending = false;
            onRoomState(event.data, {
              isReset: event.type === 'pomodoro_reset',
              isSnapshot,
            });
            break;
          }
          case 'chat_message':
            onChatMessage(event.data);
            break;
          case 'chat_history':
            onChatHistory(event.data.messages);
            break;
          default:
            break;
        }
      },
      onError: () => {
        setStatus('error');
      },
    });

    return () => {
      connection.close();
    };
  }, [
    roomId,
    isEntered,
    reconnectKey,
    onRoomState,
    onChatMessage,
    onChatHistory,
  ]);

  return { status };
}
