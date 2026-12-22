import { useCallback, useEffect, useState } from 'react';
import type { ChatMessage, JoinRoomResponse, Room } from '@pomodoro/shared';
import { enterRoom } from '@/api/room';
import { takeEntryPath } from '@/lib/entry-path';
import { useRoomId } from '@/lib/room-id';
import { saveLastEnteredRoomId } from '../auto-rejoin/last-entered-room';
import { useAutoRejoin } from '../auto-rejoin/useAutoRejoin';
import {
  useRestoredNotice,
  type RestoredNotice,
} from '../auto-rejoin/useRestoredNotice';
import { useChatMessageForm, type ChatMessageForm } from './useChatMessageForm';
import { useChatMessages } from './useChatMessages';
import { useNotificationPermission } from './useNotificationPermission';
import { useNewParticipantTracker } from './useNewParticipantTracker';
import { useParticipantEnterAlarm } from './useParticipantEnterAlarm';
import { useParticipantEnterNotification } from './useParticipantEnterNotification';
import { useRoomSSE, type RoomStateChange, type SSEStatus } from './useRoomSSE';
import { useScreenWakeLock } from './useScreenWakeLock';
import { useSessionChangeAlarm } from './useSessionChangeAlarm';
import { useSessionChangeNotification } from './useSessionChangeNotification';
import { useTabTitle } from './useTabTitle';

export interface RoomSession {
  roomId: string | null;
  room: Room | null;
  selfParticipantId: string | null;
  isConfirmed: boolean;
  hasEnterRoomFailed: boolean;
  // 다른 방에 입장해 서버가 이 방에서 퇴장시킨 상태
  hasMovedToAnotherRoom: boolean;
  // 화면용. 자동 재입장 중에는 'connecting'
  sseStatus: SSEStatus;
  // 임시(#274)
  restoredNotice: RestoredNotice | null;
  // 임시(#274)
  dismissRestoredNotice: () => void;
  canShowTour: boolean;
  chat: RoomChat;
}

// 채팅 상태. 화면(데스크톱·좁은 화면)이 바뀌어도 메시지·쓰던 내용·보내는 중인 상태·읽은 위치가 남도록 세션이 들고 있다
export interface RoomChat {
  messages: ChatMessage[];
  // 첫 chat_history의 마지막 번호. 아직 못 받았으면 null
  firstHistoryLastId: number | null;
  addChatMessage: (message: ChatMessage) => void;
  // 쓰던 내용과 전송 상태. 보내는 중이거나 보내지 못한 메시지의 clientMessageId도 여기 있어, 화면이 바뀌어도 같은 메시지를 두 번 보내지 않는다
  form: ChatMessageForm;
  // 채팅창을 닫을 때까지 본 마지막 번호
  lastClosedId: number;
  changeLastClosedId: (id: number) => void;
}

// 데스크톱·좁은 화면이 같이 쓰는 방 상태. 입장, 실시간 연결, 세션 변경 알림, 탭 제목, 채팅 상태를 한곳에서 관리한다.
// 화면이 바뀌어도 다시 입장하지 않도록 화면 분기 위(RoomPage)에서 한 번만 부른다.
export function useRoomSession(): RoomSession {
  const roomId = useRoomId();

  const [room, setRoom] = useState<Room | null>(null);
  const [selfParticipantId, setSelfParticipantId] = useState<string | null>(
    null,
  );
  // 마지막으로 받은 방 상태가 리셋으로 바뀐 것인지. 세션 변경 알림을 건너뛰는 데 쓴다
  const [isLastChangeReset, setIsLastChangeReset] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [hasEnterRoomFailed, setHasEnterRoomFailed] = useState(false);
  // 다른 방에 입장해 서버가 이 방에서 퇴장시킨 상태. 방 이동은 전체 페이지 이동이라 초기화하지 않는다
  const [hasMovedToAnotherRoom, setHasMovedToAnotherRoom] = useState(false);

  // 다시 들어간 뒤 SSE를 새로 열 때 올린다
  const [reconnectKey, setReconnectKey] = useState(0);
  const restoredNotice = useRestoredNotice(); // 임시(#274)
  const { showIfRestored } = restoredNotice;

  useEffect(() => {
    if (!roomId) return;

    let cancelled = false;

    enterRoom(roomId, takeEntryPath(roomId))
      .then((response) => {
        if (cancelled) return;
        saveLastEnteredRoomId(roomId); // 임시(#274)
        setSelfParticipantId(response.participant.id);
        setRoom(response.room);
        showIfRestored(response); // 임시(#274)
      })
      .catch(() => {
        if (!cancelled) setHasEnterRoomFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [roomId, showIfRestored]);

  const trackNewParticipants = useNewParticipantTracker();
  const playParticipantEnterAlarm = useParticipantEnterAlarm();
  const showParticipantEnterNotification = useParticipantEnterNotification();

  // 방 상태와 리셋 여부를 같은 렌더에 반영해야 세션 변경 훅이 둘을 맞춰 본다
  const handleRoomState = useCallback(
    (nextRoom: Room, change: RoomStateChange) => {
      const isSelfInRoom = nextRoom.participants.some(
        (participant) => participant.id === selfParticipantId,
      );
      // selfParticipantId가 null이면 SSE가 열리지 않아 실제로는 도달하지 않는다. 타입을 좁히려고 함께 본다
      if (!isSelfInRoom || selfParticipantId === null) {
        setHasMovedToAnotherRoom(true);
        return;
      }
      const enteredParticipants = trackNewParticipants(
        nextRoom.participants,
        selfParticipantId,
        change.isSnapshot,
      );
      if (enteredParticipants.length > 0) {
        playParticipantEnterAlarm();
        showParticipantEnterNotification(nextRoom.roomId, enteredParticipants);
      }
      setRoom(nextRoom);
      setIsLastChangeReset(change.isReset);
      setIsConfirmed(true);
    },
    [
      selfParticipantId,
      trackNewParticipants,
      playParticipantEnterAlarm,
      showParticipantEnterNotification,
    ],
  );

  const {
    messages: chatMessages,
    firstHistoryLastId,
    addChatMessage,
    addChatHistory,
  } = useChatMessages();

  const chatForm = useChatMessageForm({ roomId, onSent: addChatMessage });
  const [lastClosedId, setLastClosedId] = useState(0);

  const isSseEnabled =
    selfParticipantId !== null && !hasMovedToAnotherRoom && !hasEnterRoomFailed;

  const { status: connectionStatus } = useRoomSSE(
    roomId ?? undefined,
    isSseEnabled, // false가 되면 effect cleanup이 SSE를 닫는다
    reconnectKey,
    handleRoomState,
    addChatMessage,
    addChatHistory,
  );

  // 임시(#274)
  const handleRejoined = useCallback(
    (response: JoinRoomResponse) => {
      setSelfParticipantId(response.participant.id);
      setRoom(response.room);
      setReconnectKey((key) => key + 1);
      showIfRestored(response);
    },
    [showIfRestored],
  );
  const handleMovedAway = useCallback(() => setHasMovedToAnotherRoom(true), []);
  const handleRejected = useCallback(() => setHasEnterRoomFailed(true), []);

  // 임시(#274)
  const autoRejoin = useAutoRejoin({
    roomId,
    sseStatus: connectionStatus,
    isEnabled: isSseEnabled,
    onRejoined: handleRejoined,
    onMovedAway: handleMovedAway,
    onRejected: handleRejected,
  });

  // 다시 들어가는 동안 "실시간 연결에 실패했습니다."가 깜빡이지 않게 화면에는 연결 중으로 보인다
  const sseStatus: SSEStatus = autoRejoin.isRejoining
    ? 'connecting'
    : connectionStatus;

  useSessionChangeAlarm(room?.mode, room?.currentCycle, isLastChangeReset);

  // 방 상태를 믿을 수 있을 때만 탭 제목과 브라우저 알림에 쓴다
  const isRoomLive =
    !!roomId &&
    !!room &&
    !hasEnterRoomFailed &&
    !hasMovedToAnotherRoom &&
    // 화면용 sseStatus가 아니라 실제 연결 상태로 본다. 다시 들어가는 동안에는 끊기기 전 방 상태를 쓰지 않는다
    connectionStatus !== 'error';
  const liveRoom = isRoomLive ? room : null;

  useNotificationPermission();
  useSessionChangeNotification(
    liveRoom?.roomId,
    liveRoom?.mode,
    liveRoom?.currentCycle,
    isLastChangeReset,
    liveRoom?.timer.timerStartedAt,
  );
  useTabTitle(liveRoom);
  useScreenWakeLock(liveRoom?.timer.status === 'RUNNING');

  const canShowTour =
    !!roomId &&
    !!room &&
    !!selfParticipantId &&
    isConfirmed &&
    !hasEnterRoomFailed &&
    !hasMovedToAnotherRoom &&
    // 화면용 sseStatus로 본다. 다시 들어가는 동안에는 열린 투어를 닫지 않는다
    sseStatus !== 'error';

  return {
    roomId,
    room,
    selfParticipantId,
    isConfirmed,
    hasEnterRoomFailed,
    hasMovedToAnotherRoom,
    sseStatus,
    restoredNotice: restoredNotice.notice,
    dismissRestoredNotice: restoredNotice.dismiss,
    canShowTour,
    chat: {
      messages: chatMessages,
      firstHistoryLastId,
      addChatMessage,
      form: chatForm,
      lastClosedId,
      changeLastClosedId: setLastClosedId,
    },
  };
}
