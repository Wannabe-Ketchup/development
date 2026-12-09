import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WEARABLE } from '@pomodoro/shared';
import { openGiftBox } from '@/api/room';
import { GiftBox } from './GiftBox';

vi.mock('@/api/room');

describe('GiftBox', () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it('선물 상자를 누르면 선물을 열고 입은 옷을 알린다', async () => {
    // given
    vi.mocked(openGiftBox).mockResolvedValue({ wearable: WEARABLE.SANTA });
    render(<GiftBox roomId="r1" />);

    // when
    fireEvent.click(screen.getByRole('button', { name: '선물 상자 열기' }));

    // then
    expect(await screen.findByText('산타 옷을 입었어요')).toBeTruthy();
    expect(openGiftBox).toHaveBeenCalledWith('r1');
  });

  it('여는 중에 다시 누르면 선물을 다시 열지 않는다', async () => {
    // given
    vi.mocked(openGiftBox).mockResolvedValue({ wearable: WEARABLE.TREE });
    render(<GiftBox roomId="r1" />);
    const giftBox = screen.getByRole('button', { name: '선물 상자 열기' });

    // when
    fireEvent.click(giftBox);
    fireEvent.click(giftBox);

    // then
    await screen.findByText('트리 옷을 입었어요');
    expect(openGiftBox).toHaveBeenCalledTimes(1);
  });

  it('선물을 열지 못하면 다시 눌러 달라고 알리고, 연출이 끝나면 다시 열 수 있다', async () => {
    // given
    vi.mocked(openGiftBox).mockRejectedValue(new Error('fail'));
    render(<GiftBox roomId="r1" />);
    const giftBox = screen.getByRole('button', { name: '선물 상자 열기' });

    // when
    fireEvent.click(giftBox);

    // then
    expect(
      await screen.findByText('선물을 열지 못했어요. 다시 눌러 주세요.'),
    ).toBeTruthy();
    await waitFor(() =>
      expect(giftBox.getAttribute('aria-busy')).toBe('false'),
    );
  });
});
