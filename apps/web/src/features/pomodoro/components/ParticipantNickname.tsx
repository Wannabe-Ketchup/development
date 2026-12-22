import { type KeyboardEvent, type MouseEvent } from 'react';
import EditSvg from '@/assets/edit.svg?react';
import OkSvg from '@/assets/ok.svg?react';
import { IconButton } from '@/components/IconButton';
import { cn } from '@/lib/cn';
import { useNicknameEditor } from '../hooks/useNicknameEditor';

// 좁은 화면(compact-safe-area 안)에서는 누르는 영역만 48px로 넓힌다. 모양과 배치는 그대로다
const COMPACT_TOUCH_CLASS_NAME =
  'in-[.compact-safe-area]:-m-4 in-[.compact-safe-area]:p-4';

interface ParticipantNicknameProps {
  roomId: string;
  nickname: string;
}

export function ParticipantNickname({
  roomId,
  nickname,
}: ParticipantNicknameProps) {
  const {
    value: displayedNickname,
    draft,
    error,
    startEditing,
    changeDraft,
    cancelEditing,
    confirmEditing,
  } = useNicknameEditor({ roomId, nickname });

  const isEditing = draft !== null;

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      confirmEditing();
    }

    if (event.key === 'Escape') {
      cancelEditing();
    }
  };

  const handleBlur = () => {
    if (!document.hasFocus()) return;

    cancelEditing();
  };

  // 고치는 중 이름표 안을 눌러도 입력창 포커스가 빠지지 않게 한다. 바깥을 누르면 그대로 취소된다
  const keepInputFocus = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLInputElement) return;
    event.preventDefault();
  };

  return (
    <div
      data-tour-id="self-nickname"
      className="relative inline-flex flex-col items-center"
    >
      <div
        onClick={isEditing ? undefined : startEditing}
        onMouseDown={isEditing ? keepInputFocus : undefined}
        className={cn(
          'inline-flex h-9 items-center justify-center gap-2 rounded-[10px] border border-transparent bg-white/60 px-3.5 font-ongleipryudung',
          !isEditing && 'cursor-pointer',
          error && 'animate-shake border-error',
        )}
      >
        {!isEditing ? (
          <>
            <span className="text-title leading-[normal] whitespace-pre in-[.compact-safe-area]:text-title-sm">
              {displayedNickname}
            </span>
            <IconButton
              label="닉네임 수정"
              icon={EditSvg}
              iconClassName="size-4"
              onClick={startEditing}
              className={cn('-m-2 p-2', COMPACT_TOUCH_CLASS_NAME)}
            />
          </>
        ) : (
          <>
            <input
              autoFocus
              aria-label="닉네임 입력"
              value={draft}
              onChange={(event) => changeDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={handleBlur}
              className="field-sizing-content min-w-0 bg-transparent text-title leading-[normal] outline-none in-[.compact-safe-area]:text-title-sm"
            />
            <IconButton
              label="닉네임 확인"
              icon={OkSvg}
              iconClassName="size-4"
              onMouseDown={(event) => event.preventDefault()}
              onClick={confirmEditing}
              className={cn('-m-2 p-2', COMPACT_TOUCH_CLASS_NAME)}
            />
          </>
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="absolute top-full left-1/2 -translate-x-1/2 text-caption whitespace-nowrap text-error"
        >
          {error}
        </p>
      )}
    </div>
  );
}
