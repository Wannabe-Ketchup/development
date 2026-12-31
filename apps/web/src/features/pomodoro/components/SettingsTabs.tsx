import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface SettingsTabsProps<TId extends string> {
  // tablist의 이름
  label: string;
  tabs: { id: TId; label: string; panel: ReactNode }[];
  activeId: TId;
  onChange: (id: TId) => void;
  panelClassName?: string;
}

// 두 탭의 내용을 모두 그려 두고 보이지 않는 탭만 숨긴다(hidden). 타이머 탭에서 저장 전 값이 탭을 오가도 남게 하려는 것이다.
// Tab 키로는 선택된 탭 하나에만 들어가고, 탭 사이는 방향키로 옮긴다. 옮기면 바로 선택된다
export function SettingsTabs<TId extends string>({
  label,
  tabs,
  activeId,
  onChange,
  panelClassName,
}: SettingsTabsProps<TId>) {
  const idPrefix = useId();
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const getTabId = (id: string) => `${idPrefix}-tab-${id}`;
  const getPanelId = (id: string) => `${idPrefix}-panel-${id}`;

  const moveTo = (index: number) => {
    const next = tabs[(index + tabs.length) % tabs.length];
    onChange(next.id);
    tabRefs.current[next.id]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent, index: number) => {
    const nextIndex = (() => {
      if (event.key === 'ArrowRight') return index + 1;
      if (event.key === 'ArrowLeft') return index - 1;
      if (event.key === 'Home') return 0;
      if (event.key === 'End') return tabs.length - 1;
      return null;
    })();
    if (nextIndex === null) return;
    event.preventDefault();
    moveTo(nextIndex);
  };

  return (
    <>
      <div
        role="tablist"
        aria-label={label}
        className="flex w-full gap-6 border-b-2 border-dashed border-gray/40"
      >
        {tabs.map((tab, index) => {
          const isActive = tab.id === activeId;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                tabRefs.current[tab.id] = element;
              }}
              id={getTabId(tab.id)}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={getPanelId(tab.id)}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                'relative px-0.5 pt-1 pb-2.5 text-body-lg in-[.compact-safe-area]:px-1 in-[.compact-safe-area]:pt-2.5 in-[.compact-safe-area]:pb-3',
                isActive ? 'text-black' : 'text-gray',
              )}
            >
              {tab.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute right-0 -bottom-0.5 left-0 h-1 rounded-full bg-tomato-body-4"
                />
              )}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={getPanelId(tab.id)}
          role="tabpanel"
          aria-labelledby={getTabId(tab.id)}
          hidden={tab.id !== activeId}
          className={cn('flex flex-col gap-4', panelClassName)}
        >
          {tab.panel}
        </div>
      ))}
    </>
  );
}
