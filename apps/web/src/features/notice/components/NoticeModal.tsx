import { useId, useState } from 'react';
import { WobblyBox } from '@squiggle-line/react';
import type { Notice } from '@/api/notice';
import OkSvg from '@/assets/ok.svg?react';
import { Modal, MODAL_SCROLL_BODY_CLASS_NAME } from '@/components/Modal';
import { cn } from '@/lib/cn';
import { useNotice } from '../hooks/useNotice';

const CHECKBOX_WOBBLY = {
  wiggle: 3,
  frequency: 120,
  smoothen: 10,
  strokeWidth: 3,
  borderRadius: 6,
  pathClassName: 'fill-none stroke-gray',
};

const CONFIRM_BUTTON_WOBBLY = {
  wiggle: 8,
  frequency: 360,
  smoothen: 10,
  strokeWidth: 4,
  borderRadius: 30,
  pathClassName: 'fill-none stroke-black',
};

// Modal은 마운트되면 바로 열리므로 띄울 공지가 있을 때만 마운트한다
export function NoticeModal() {
  const { notice, dismissNotice } = useNotice();
  if (notice === null) return null;
  return <NoticeDialog notice={notice} onDismiss={dismissNotice} />;
}

interface NoticeDialogProps {
  notice: Notice;
  onDismiss: (shouldNeverShowAgain: boolean) => void;
}

function NoticeDialog({ notice, onDismiss }: NoticeDialogProps) {
  const titleId = useId();
  const [shouldNeverShowAgain, setShouldNeverShowAgain] = useState(false);
  // 확인·Esc·바깥 클릭 모두 같은 닫기다. 체크 여부만 함께 넘긴다
  const handleClose = () => onDismiss(shouldNeverShowAgain);

  return (
    <Modal labelledBy={titleId} onClose={handleClose} className="w-125 gap-4">
      <h2 id={titleId} className="text-title leading-[normal]">
        {notice.title}
      </h2>
      {/* 본문이 길면 제목과 아래 버튼은 두고 본문만 스크롤한다 */}
      <p
        className={cn(
          'text-body-sm leading-normal whitespace-pre-line',
          MODAL_SCROLL_BODY_CLASS_NAME,
        )}
      >
        {notice.body}
      </p>
      {/* 모달 안쪽 폭이 24rem(@sm) 이상이면(데스크톱) 나란히, 그보다 좁으면(폰) 체크 아래에 버튼을 꽉 채워 쌓는다 */}
      <div className="@container">
        <div className="flex flex-col gap-4 @sm:flex-row @sm:items-center @sm:justify-between">
          {/* 접근성은 기본 체크박스가 맡고(화면에서는 숨김), 보이는 칸은 손그림 테두리로 그린다 */}
          <label className="flex cursor-pointer items-center gap-2 self-start text-body-sm whitespace-nowrap text-gray @sm:self-auto">
            <input
              type="checkbox"
              checked={shouldNeverShowAgain}
              onChange={(e) => setShouldNeverShowAgain(e.target.checked)}
              className="peer sr-only"
            />
            <WobblyBox
              {...CHECKBOX_WOBBLY}
              className="shrink-0 rounded-md peer-focus-visible:focus-ring"
            >
              <span className="flex size-6 items-center justify-center rounded-md bg-white text-gray">
                {shouldNeverShowAgain && (
                  <OkSvg aria-hidden="true" className="size-4" />
                )}
              </span>
            </WobblyBox>
            다시 보지 않기
          </label>
          <WobblyBox
            {...CONFIRM_BUTTON_WOBBLY}
            className="w-full shrink-0 @sm:w-32"
          >
            <button
              type="button"
              onClick={handleClose}
              className="flex h-12 w-full items-center justify-center rounded-[30px] bg-tomato-body-4 text-title text-white"
            >
              확인
            </button>
          </WobblyBox>
        </div>
      </div>
    </Modal>
  );
}
