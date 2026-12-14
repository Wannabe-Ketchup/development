import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SettingsTabs } from './SettingsTabs';

type TabId = 'first' | 'second' | 'third';

function TestTabs() {
  const [activeId, setActiveId] = useState<TabId>('first');
  return (
    <SettingsTabs
      label="설정 종류"
      activeId={activeId}
      onChange={setActiveId}
      tabs={[
        { id: 'first', label: '첫째', panel: <p>첫째 내용</p> },
        { id: 'second', label: '둘째', panel: <p>둘째 내용</p> },
        { id: 'third', label: '셋째', panel: <p>셋째 내용</p> },
      ]}
    />
  );
}

describe('SettingsTabs', () => {
  it('방향키와 Home·End로 탭을 옮기면 그 탭의 패널이 보인다', () => {
    // given
    render(<TestTabs />);
    const first = screen.getByRole('tab', { name: '첫째' });
    first.focus();

    // when: →
    fireEvent.keyDown(first, { key: 'ArrowRight' });

    // then
    const second = screen.getByRole('tab', { name: '둘째' });
    expect(document.activeElement).toBe(second);
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel', { name: '둘째' })).toBeTruthy();
    expect(screen.queryByRole('tabpanel', { name: '첫째' })).toBeNull();

    // when: End
    fireEvent.keyDown(second, { key: 'End' });

    // then
    expect(document.activeElement).toBe(
      screen.getByRole('tab', { name: '셋째' }),
    );

    // when: → 끝에서는 처음으로 돌아간다
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowRight' });

    // then
    expect(document.activeElement).toBe(first);

    // when: ← 처음에서는 끝으로 간다
    fireEvent.keyDown(first, { key: 'ArrowLeft' });

    // then
    expect(document.activeElement).toBe(
      screen.getByRole('tab', { name: '셋째' }),
    );

    // when: Home
    fireEvent.keyDown(document.activeElement as Element, { key: 'Home' });

    // then
    expect(document.activeElement).toBe(first);
  });

  it('선택된 탭만 Tab 키로 들어갈 수 있다', () => {
    // given
    render(<TestTabs />);

    // then
    expect(screen.getByRole('tab', { name: '첫째' }).tabIndex).toBe(0);
    expect(screen.getByRole('tab', { name: '둘째' }).tabIndex).toBe(-1);
  });

  it('보이지 않는 탭의 내용도 그려 둔다', () => {
    // given
    render(<TestTabs />);

    // then
    const hiddenPanel = screen
      .getByText('둘째 내용')
      .closest('[role="tabpanel"]');
    expect(hiddenPanel?.hasAttribute('hidden')).toBe(true);
  });
});
