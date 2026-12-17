import { useRef, useState } from 'react';
import {
  FEEDBACK_ALLOWED_EXTENSIONS,
  FEEDBACK_ATTACHMENT_MAX_TOTAL_BYTES,
} from '@pomodoro/shared';
import ClipSvg from '@/assets/clip.svg?react';
import CloseSvg from '@/assets/close.svg?react';
import { IconButton } from '@/components/IconButton';
import { cn } from '@/lib/cn';
import {
  BYTES_PER_MB,
  checkFeedbackAttachments,
  formatFileSize,
} from '../lib/feedback-attachment';

const ACCEPT = FEEDBACK_ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(',');
const MAX_TOTAL_MB = FEEDBACK_ATTACHMENT_MAX_TOTAL_BYTES / BYTES_PER_MB;

interface FeedbackAttachmentFieldProps {
  files: File[];
  disabled: boolean;
  boxClassName: string;
  onFilesChange: (files: File[]) => void;
}

export function FeedbackAttachmentField({
  files,
  disabled,
  boxClassName,
  onFilesChange,
}: FeedbackAttachmentFieldProps) {
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFilesSelected = (selected: File[]) => {
    const next = [...files, ...selected];
    const result = checkFeedbackAttachments(next);
    if (result.ok) {
      onFilesChange(next);
      setAttachmentError(null);
    } else {
      setAttachmentError(result.reason);
    }
  };

  const handleRemoveFile = (index: number) => {
    onFilesChange(files.filter((_, i) => i !== index));
    setAttachmentError(null);
  };

  return (
    <>
      {/* 첨부 버튼은 상자 안 한 줄이지만, 키보드 포커스 링은 회색 상자 전체에 그리고 상자 어디를 눌러도 첨부 창을 연다.
          키보드로는 첨부 버튼으로 연다 */}
      <div
        className={cn(
          'flex flex-col gap-3 p-4 has-[>button:focus-visible]:focus-ring',
          !disabled && 'cursor-pointer',
          boxClassName,
          isDragOver && 'border-black',
        )}
        onClick={(e) => {
          // 첨부 버튼·숨긴 파일 입력은 스스로 처리하고, 첨부 칩(빼기 버튼 포함)을 누를 때는 열지 않는다
          const isOwnControl =
            e.target instanceof Element &&
            e.target.closest('button, input, li') !== null;
          if (disabled || isOwnControl) return;
          fileInputRef.current?.click();
        }}
        onDragOver={(e) => {
          if (disabled) return;
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={(e) => {
          // 상자 안의 자식 요소로 옮겨 갈 때도 dragleave가 오므로 상자를 벗어날 때만 끈다
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setIsDragOver(false);
        }}
        onDrop={(e) => {
          if (disabled) return;
          e.preventDefault();
          setIsDragOver(false);
          handleFilesSelected(Array.from(e.dataTransfer.files));
        }}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-between gap-2 focus-visible:outline-none in-[.compact-safe-area]:min-h-12"
        >
          <span className="flex items-center gap-2 text-body-sm">
            <ClipSvg aria-hidden="true" className="size-6" />
            사진, 동영상 첨부
          </span>
          <span className="text-caption text-gray">최대 {MAX_TOTAL_MB}MB</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          hidden
          accept={ACCEPT}
          data-testid="feedback-file-input"
          onChange={(e) => {
            handleFilesSelected(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
        {files.length > 0 && (
          <ul
            aria-label="첨부 파일"
            className="flex scroll-area max-h-28 flex-wrap gap-2 overflow-y-auto"
          >
            {files.map((file, index) => (
              <li
                key={`${file.name}-${index}`}
                // 칩은 눌러도 첨부 창을 열지 않으므로 상자의 손가락 커서를 기본 커서로 되돌린다(빼기 버튼은 손가락 커서)
                className="flex max-w-full cursor-default items-center gap-2 rounded-2xl border-2 border-gray bg-white px-3 py-1"
              >
                <span className="truncate text-body-sm">{file.name}</span>
                <span className="shrink-0 text-caption text-gray">
                  {formatFileSize(file.size)}
                </span>
                <IconButton
                  label={`${file.name} 빼기`}
                  icon={CloseSvg}
                  disabled={disabled}
                  onClick={() => handleRemoveFile(index)}
                  className="flex size-2.5 shrink-0 items-center justify-center in-[.compact-safe-area]:-m-4 in-[.compact-safe-area]:size-12"
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      {attachmentError && (
        <p role="alert" className="text-body-sm text-error">
          {attachmentError}
        </p>
      )}
    </>
  );
}
