import { useEffect, useRef, useState } from 'react';
import { ROOM_MODE } from '@pomodoro/shared';
import DeskSvg from '@/assets/desk.svg?react';
import ShelfSvg from '@/assets/shelf.svg?react';
import { LPPlayer } from './components/LPPlayer';
import { RoomBackground } from './components/RoomBackground';
import { useTheme } from './hooks/useTheme';
import type { RoomSession } from './hooks/useRoomSession';
import { isAndroidApp } from '@/lib/viewport-mode';
import { useViewportSize } from '@/hooks/useViewportSize';
import './room-scene.css';
import { cn } from '@/lib/cn';
import {
  getSeatsWidthPx,
  getSeatTranslateX,
  SEAT_SPACING_PX,
  SEAT_WIDTH_PX,
  SEATS_HEIGHT_PX,
} from './lib/seat-layout';
import { Participant } from './components/Participant';
import { RoomTimer } from './components/RoomTimer';
import { Lamp } from './components/Lamp';
import { DeskProps } from './components/DeskProps';
import { InviteCodeButton } from './components/InviteCodeButton';
import { SettingsButton } from './components/SettingsButton';
import { HowToUseButton } from './components/HowToUseButton';
import { FeedbackButton } from './components/FeedbackButton';
import { GiftBox } from './components/GiftBox';
import { ChristmasOrnaments } from './components/ChristmasOrnaments';
import { CoachMarkTour } from './components/CoachMarkTour';
import { useCoachMarkTour } from './hooks/useCoachMarkTour';
import { TimerElementContext } from './hooks/useCoversTimer';
import { DESKTOP_COACH_MARK_STEPS } from './lib/coach-mark-steps';
import { Chat, type ChatHandle } from './components/Chat';
import { PomodoroSession } from './components/PomodoroSession';

interface PomodoroProps {
  session: RoomSession;
}

function Pomodoro({ session }: PomodoroProps) {
  const { width, height } = useViewportSize();
  // 선반 끝(중앙 + 595)과 책상 다리(바닥선 + 278)를 함께 담는다.
  // 키보드가 올라와도 장면 높이는 최소 300px을 유지한다.
  const sceneHeight = Math.max(300, height);
  const sceneScale = Math.min(1, width / 1200, sceneHeight / 840);

  // 앱의 가로 휴대폰에서만 좌우 여백을 활용한다. 키보드가 열려도 기기 분류는 유지한다.
  const isLandscapePhone =
    isAndroidApp() &&
    width > height &&
    Math.min(screen.width, screen.height) < 600;
  // 16:9에서 확장을 시작해 20:9부터 최대 폭을 유지한다.
  const spread = isLandscapePhone
    ? Math.min(
        1,
        Math.max(0, (width / sceneHeight - 16 / 9) / (20 / 9 - 16 / 9)),
      )
    : 0;

  const deskScale = 1 + 0.25 * spread;
  const seatSpacing = SEAT_SPACING_PX * deskScale;

  const { theme, toggleTheme } = useTheme();
  const isDarkMode = theme === 'dark';
  const {
    roomId,
    room,
    selfParticipantId,
    isConfirmed,
    hasEnterRoomFailed,
    hasMovedToAnotherRoom,
    sseStatus,
    canShowTour,
    chat,
  } = session;

  const seatOffset = (index: number) =>
    getSeatTranslateX(index, room?.participants.length ?? 0, seatSpacing);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const chatRef = useRef<ChatHandle>(null);
  // 상태 메시지가 타이머와 겹치는지 재는 데 쓴다
  const [timerElement, setTimerElement] = useState<HTMLDivElement | null>(null);
  const tour = useCoachMarkTour({
    totalSteps: DESKTOP_COACH_MARK_STEPS.length,
  });

  // 투어 열린 상태에서 에러로 전환되면 자동 닫기
  useEffect(() => {
    if (tour.isOpen && !canShowTour) tour.closeTour();
  }, [tour, canShowTour]);

  // 열린 채팅창이 코치마크를 가리므로 닫고 시작한다. 좁은 화면의 채팅 시트는 모달이라 열린 채로 투어를 열 수 없다
  const handleOpenTour = () => {
    chatRef.current?.close();
    tour.openTour();
  };

  return (
    <TimerElementContext value={timerElement}>
      <div className="relative h-full w-full overflow-hidden">
        {/* 배경 레이어 */}
        <RoomBackground isDarkMode={isDarkMode} />
        {/* 배경에 붙은 꾸밈이라 콘텐츠 레이어보다 먼저 그려 모든 요소 아래에 둔다 */}
        <div
          className="pointer-events-none absolute top-0 left-1/2 origin-top -translate-x-1/2"
          style={{
            // 가로 폰에서는 장식을 타이머와 선반 사이로 모아 화분과 겹치지 않게 한다.
            width: isLandscapePhone ? 1080 + 180 * spread : width / sceneScale,
            top: isLandscapePhone ? -35 * sceneScale : 0,
            height: sceneHeight / sceneScale,
            scale: sceneScale,
          }}
        >
          <ChristmasOrnaments className={cn(isDarkMode && 'dark-mode-dim')} />
        </div>

        {/* 콘텐츠 레이어. 쌓는 순서: 장면(참여자 z-0 < 책상 z-10) < 타이머·회차 라벨 줄(z-15) < 떠 있는 버튼(z-20) < 오류 안내(z-30). 좁은 화면(compact-page)도 같은 순서다 */}
        <div
          className={cn('absolute inset-0', isLandscapePhone && 'room-phone')}
          style={
            {
              '--scene-scale': sceneScale,
              '--room-spread': spread,
            } as React.CSSProperties
          }
        >
          {/* roomId가 유효하고 방 정보를 받아온 뒤에만 타이머를 보여준다 */}
          {roomId && room && (
            <RoomTimer
              ref={setTimerElement}
              timer={room.timer}
              className="room-countdown absolute left-1/2 z-15 -translate-x-1/2 text-timer"
            />
          )}

          {/* 방 입장이 끝난 뒤에만 시작 버튼/회차 라벨을 보여준다. 타이머와 같은 60% 기준선과 장면 배율을 쓴다 */}
          {roomId && room && selfParticipantId && (
            <div
              data-tour-id="timer-controls"
              className={cn(
                'room-session absolute left-1/2 z-15 -translate-x-1/2',
                isDarkMode && 'dark-mode-dim',
              )}
            >
              <PomodoroSession
                roomId={roomId}
                mode={room.mode}
                currentCycle={room.currentCycle}
                timerStatus={room.timer.status}
              />
            </div>
          )}

          {/* 넓은 WebView에서 축소 장면이 화면 가장자리에 반복되어 그려지지 않도록 별도 레이어로 합성한다. */}
          <div
            className="room-scene absolute top-0 left-0 w-full origin-[50%_60%] transform-gpu"
            style={{
              height: sceneHeight,
              scale: sceneScale,
            }}
          >
            {/* 소품은 책상 래퍼(z-10) 안에서 책상 다음에 그려 책상 위에 보이게 한다. 참여자 목록(z-0) 안에 두면 책상에 가려진다 */}
            <div className="absolute top-[calc(60%+57px)] left-1/2 z-10 -translate-x-1/2">
              {/* 램프는 어둡게 하지 않으므로 래퍼 밖에 둔다. 래퍼 크기가 책상 SVG와 같아서 소품 위치는 바뀌지 않는다 */}
              <div className={cn('relative', isDarkMode && 'dark-mode-dim')}>
                <DeskSvg
                  aria-hidden="true"
                  className="h-auto w-210 max-w-none"
                  style={spread > 0 ? { scale: `${deskScale} 1` } : undefined}
                />
                {room && (
                  <DeskProps
                    mode={room.mode}
                    getTranslateX={seatOffset}
                    participantIds={room.participants.map(
                      (participant) => participant.id,
                    )}
                  />
                )}
              </div>
              <Lamp theme={theme} onToggle={toggleTheme} />
            </div>
            {/* 선반과 LP 플레이어를 함께 낮춘다 */}
            <div
              className={cn(
                'room-shelf absolute bottom-[40%] left-[calc(50%+393px)]',
                isDarkMode && 'dark-mode-dim',
              )}
            >
              <ShelfSvg aria-hidden="true" className="h-auto w-50.5" />
              <LPPlayer />
            </div>

            {/* 참여자마다 의자+캐릭터를 함께 렌더링한다. 책상(z-10)보다 아래(z-0)에 둬도, 캐릭터는 디자인상 책상과 겹치지 않아 의자 다리만 책상 뒤로 가려진다 */}
            {roomId && room && (
              <ul
                aria-label="참가자 목록"
                data-tour-id="participants"
                // li는 너비 0으로 박스 아래 중앙(기존 앵커 지점)에 모이므로 자식 배치는 그대로다. 박스는 코치마크 타겟의 실제 크기를 위한 것이다.
                className={cn(
                  'absolute top-[calc(60%+214px)] left-1/2 z-0 flex -translate-x-1/2 -translate-y-full items-end justify-center',
                  isDarkMode && 'dark-mode-dim',
                )}
                style={{
                  width: getSeatsWidthPx(
                    room.participants.length,
                    seatSpacing,
                    SEAT_WIDTH_PX,
                  ),
                  height: SEATS_HEIGHT_PX,
                }}
              >
                {room.participants.map((participant, index) => (
                  <Participant
                    key={participant.id}
                    roomId={roomId}
                    participant={participant}
                    translateX={seatOffset(index)}
                    isPending={
                      participant.id === selfParticipantId && !isConfirmed
                    }
                    isSelf={participant.id === selfParticipantId}
                    isBreak={room.mode === ROOM_MODE.BREAK}
                  />
                ))}
              </ul>
            )}
            {/* 선물 상자는 책상 오른쪽 바닥에 둔다 */}
            {roomId && selfParticipantId && isConfirmed && (
              <GiftBox
                roomId={roomId}
                className={cn(
                  'absolute top-[calc(60%+150px)] z-10 w-[90.5663px]',
                  isLandscapePhone
                    ? 'left-[calc(50%+450px+var(--prop-offset))]'
                    : 'left-[calc(50%+450px)]',
                  isDarkMode && 'dark-mode-dim',
                )}
              />
            )}
          </div>

          {/* roomId는 있지만 입장 API 호출이 실패한 경우 */}
          {roomId && hasEnterRoomFailed && (
            <div
              data-testid="enter-room-error"
              className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 text-white"
            >
              방에 입장할 수 없습니다.
            </div>
          )}

          {/* 다른 방에 입장해 이 방에서 퇴장된 경우. SSE 실패 안내보다 우선한다 */}
          {roomId && hasMovedToAnotherRoom && (
            <div
              data-testid="moved-room-notice"
              className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 text-white"
            >
              다른 방에 입장해서 이 방에서 퇴장되었습니다.
            </div>
          )}

          {/* 입장은 됐지만 실시간 연결(SSE)이 끊긴 경우 */}
          {roomId &&
            sseStatus === 'error' &&
            !hasMovedToAnotherRoom &&
            !hasEnterRoomFailed && (
              <div
                data-testid="sse-error"
                className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 text-white"
              >
                실시간 연결에 실패했습니다.
              </div>
            )}

          {canShowTour && roomId && room && (
            <div className="room-tools absolute z-20 flex items-center gap-5.5">
              {/* dim은 버튼 요소에 건다. 모달은 버튼의 형제로 렌더링되어 영향을 받지 않는다 */}
              <SettingsButton
                roomId={roomId}
                timer={room.timer}
                isEditable={room.mode === ROOM_MODE.IDLE}
                onOpen={tour.closeTour}
                className={cn(isDarkMode && 'dark-mode-dim')}
              />
              <InviteCodeButton
                roomId={roomId}
                onOpen={tour.closeTour}
                className={cn(isDarkMode && 'dark-mode-dim')}
              />
              <FeedbackButton
                onOpen={tour.closeTour}
                className={cn(isDarkMode && 'dark-mode-dim')}
              />
            </div>
          )}

          {/* 연결이 잠깐 끊겨도(sseStatus error) 쓰던 내용이 사라지지 않게 마운트를 유지한다. 그동안은 위 안내가 덮는다 */}
          {roomId && selfParticipantId && isConfirmed && (
            <div
              className={cn(
                'room-chat absolute z-25',
                isDarkMode && 'dark-mode-dim',
              )}
            >
              <Chat
                ref={chatRef}
                selfParticipantId={selfParticipantId}
                chat={chat}
                onOpen={tour.closeTour}
              />
            </div>
          )}

          {canShowTour && (
            <HowToUseButton
              ref={triggerRef}
              isOpen={tour.isOpen}
              onClick={handleOpenTour}
              className={cn('room-help', isDarkMode && 'dark-mode-dim')}
            />
          )}
        </div>

        {tour.isOpen && (
          <CoachMarkTour
            steps={DESKTOP_COACH_MARK_STEPS}
            isOpen={tour.isOpen}
            stepIndex={tour.stepIndex}
            canGoPrev={tour.canGoPrev}
            canGoNext={tour.canGoNext}
            onClose={tour.closeTour}
            onNext={tour.goNext}
            onPrev={tour.goPrev}
            triggerRef={triggerRef}
          />
        )}
      </div>
    </TimerElementContext>
  );
}

export default Pomodoro;
