// 메시지가 하나도 없을 때 목록 가운데에 보인다.
// 목록(log) 안에 두어 스크린 리더가 빈 목록을 읽을 때 함께 읽는다. 메시지가 오면 사라지고, 사라지는 것은 읽지 않는다
export function ChatEmptyNotice() {
  return (
    <p className="flex h-full flex-col items-center justify-center gap-1.5 text-center text-body-sm leading-none text-warm-gray-dark">
      <span>아직 대화가 없어요</span>
      <span>첫 인사를 건네 보세요</span>
    </p>
  );
}
