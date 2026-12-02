import { CHAT_MESSAGE_MAX_LENGTH } from '@pomodoro/shared';
import { cn } from '@/lib/cn';

// 이 글자 수부터 글자 수를 보여 준다
const COUNTER_VISIBLE_FROM_LENGTH = 90;

interface ChatLengthCounterProps {
  length: number;
  className?: string;
}

// 쓰는 메시지가 길어지면 입력창 위 오른쪽에 "95/100"처럼 토마토색으로 보여 줘, 한도에서 더 써지지 않는 이유를 알 수 있게 한다.
// 글자 수는 칠 때마다 바뀌어 스크린 리더에는 읽히지 않게 하고, 한도에 닿았을 때만 한 번 알린다.
// 알림 영역은 내용이 바뀌기 전부터 있어야 읽히므로 늘 둔다
export function ChatLengthCounter({
  length,
  className,
}: ChatLengthCounterProps) {
  const isVisible = COUNTER_VISIBLE_FROM_LENGTH <= length;
  const isFull = CHAT_MESSAGE_MAX_LENGTH <= length;

  return (
    <>
      {isVisible && (
        <p
          aria-hidden="true"
          className={cn(
            'text-right text-caption leading-none text-tomato-text',
            className,
          )}
        >
          {length}/{CHAT_MESSAGE_MAX_LENGTH}
        </p>
      )}
      <output className="sr-only">
        {isFull ? `${CHAT_MESSAGE_MAX_LENGTH}자까지 쓸 수 있어요` : ''}
      </output>
    </>
  );
}
