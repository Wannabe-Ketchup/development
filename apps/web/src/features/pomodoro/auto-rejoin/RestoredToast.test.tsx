import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { RESTORED_TOAST_DURATION_MS, RestoredToast } from './RestoredToast';

const RESTORED_MESSAGE = '잠시 연결이 끊겼다가 다시 들어왔어요';

describe('RestoredToast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('알림이 오면 status에 "잠시 연결이 끊겼다가 다시 들어왔어요"를 보인다', () => {
    // given
    const notice = { id: 1, nickname: '토마토', isNicknameChanged: false };

    // when
    render(<RestoredToast notice={notice} onDismiss={vi.fn()} />);

    // then
    expect(screen.getByRole('status').textContent).toContain(RESTORED_MESSAGE);
    expect(screen.getByRole('status').textContent).not.toContain('닉네임');
  });

  it('닉네임이 바뀌었으면 새 닉네임 안내를 함께 보인다', () => {
    // given
    const notice = { id: 1, nickname: '토마토2', isNicknameChanged: true };

    // when
    render(<RestoredToast notice={notice} onDismiss={vi.fn()} />);

    // then
    expect(screen.getByRole('status').textContent).toContain(
      '닉네임이 겹쳐 새 닉네임을 받았어요: 토마토2',
    );
  });

  it('6초 뒤 onDismiss를 부른다', () => {
    // given
    const onDismiss = vi.fn();
    const notice = { id: 1, nickname: '토마토', isNicknameChanged: false };
    render(<RestoredToast notice={notice} onDismiss={onDismiss} />);

    // when
    act(() => {
      vi.advanceTimersByTime(RESTORED_TOAST_DURATION_MS);
    });

    // then
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
