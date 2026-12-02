interface NewMessageButtonProps {
  onClick: () => void;
}

// 위로 올려 지난 대화를 보는 동안 새 메시지가 오면 목록과 입력창 사이에 띠로 띄운다. 누르면 맨 아래로 내려간다.
// 말풍선 위에 떠 있으면 말풍선처럼 보여, 목록 밖에 테두리 없는 띠로 둔다.
// 새 메시지 내용은 목록(log)이 스크린 리더에 읽어 주므로 이 버튼은 따로 알리지 않는다
export function NewMessageButton({ onClick }: NewMessageButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-1 flex w-full shrink-0 items-center justify-center gap-1 rounded-lg bg-tomato-pale py-1.5 text-caption leading-none text-black"
    >
      새 메시지
      <span aria-hidden="true">↓</span>
    </button>
  );
}
