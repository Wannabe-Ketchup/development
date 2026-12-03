import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { fetchNotice, type Notice } from '@/api/notice';
import { NoticeModal } from './NoticeModal';

vi.mock('@/api/notice');

const NOTICE: Notice = {
  title: '점검 안내',
  body: '12월 10일 02:00~04:00에 점검해요.\n점검 중에는 방에 들어갈 수 없어요.',
};

// 공지를 띄우지 않는 경우는 "닫은 기록을 읽은 뒤"까지 기다려야 판단이 끝난 것이다
async function waitForDismissCheck() {
  const getItem = vi.mocked(Storage.prototype.getItem);
  await waitFor(() => expect(getItem).toHaveBeenCalled());
}

async function closeNotice({
  shouldNeverShowAgain,
}: {
  shouldNeverShowAgain: boolean;
}) {
  await screen.findByRole('dialog', { name: NOTICE.title });
  if (shouldNeverShowAgain) {
    fireEvent.click(screen.getByRole('checkbox', { name: '다시 보지 않기' }));
  }
  fireEvent.click(screen.getByRole('button', { name: '확인' }));
}

describe('NoticeModal', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(Storage.prototype, 'getItem');
    vi.mocked(fetchNotice).mockResolvedValue(NOTICE);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('공지가 있으면 제목·본문과 체크되지 않은 "다시 보지 않기"를 담은 dialog를 띄운다', async () => {
    // given
    // when
    render(<NoticeModal />);

    // then
    const expectedBody = NOTICE.body;
    const dialog = await screen.findByRole('dialog', { name: NOTICE.title });
    expect(dialog.textContent).toContain(expectedBody);
    const checkbox = screen.getByRole('checkbox', { name: '다시 보지 않기' });
    expect((checkbox as HTMLInputElement).checked).toBe(false);
  });

  it('공지가 없으면 dialog를 띄우지 않는다', async () => {
    // given
    vi.mocked(fetchNotice).mockResolvedValue(null);

    // when
    render(<NoticeModal />);

    // then
    await waitFor(() => expect(fetchNotice).toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('다시 보지 않기를 체크하고 확인을 누르면 새로고침해도 같은 공지를 띄우지 않는다', async () => {
    // given
    const { unmount } = render(<NoticeModal />);
    await closeNotice({ shouldNeverShowAgain: true });
    unmount();
    vi.mocked(Storage.prototype.getItem).mockClear();

    // when
    render(<NoticeModal />);

    // then
    await waitForDismissCheck();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('체크하지 않고 닫으면 새로고침했을 때 다시 띄운다', async () => {
    // given
    const { unmount } = render(<NoticeModal />);
    await closeNotice({ shouldNeverShowAgain: false });
    unmount();

    // when
    render(<NoticeModal />);

    // then
    const expectedName = NOTICE.title;
    expect(
      await screen.findByRole('dialog', { name: expectedName }),
    ).toBeTruthy();
  });

  it('다시 보지 않기로 닫은 공지라도 본문이 바뀌면 다시 띄운다', async () => {
    // given
    const { unmount } = render(<NoticeModal />);
    await closeNotice({ shouldNeverShowAgain: true });
    unmount();
    const changedNotice = { ...NOTICE, body: `${NOTICE.body} (시간 변경)` };
    vi.mocked(fetchNotice).mockResolvedValue(changedNotice);

    // when
    render(<NoticeModal />);

    // then
    const expectedBody = changedNotice.body;
    const dialog = await screen.findByRole('dialog', { name: NOTICE.title });
    expect(dialog.textContent).toContain(expectedBody);
  });
});
