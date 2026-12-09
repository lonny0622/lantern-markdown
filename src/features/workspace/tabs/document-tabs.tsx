import type { KeyboardEvent } from 'react';

import { Button } from '../../../ui/primitives';

import './tabs.css';

interface TabLabel {
  tabId: string;
  title: string;
  displayPath: string | null;
  dirty: boolean;
}

interface DocumentTabsProps {
  tabs: TabLabel[];
  activeTabId: string | null;
  disabled: boolean;
  activate(tabId: string): void;
  close(tabId: string): void;
}

export function DocumentTabs({ tabs, activeTabId, disabled, activate, close }: DocumentTabsProps) {
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled || tabs.length === 0) return;
    const index = tabs.findIndex((tab) => tab.tabId === activeTabId);
    const targets: Record<string, number> = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = targets[event.key];
    if (next === undefined || !tabs[next]) return;
    const tab = tabs[next];
    event.preventDefault();
    const button = document.getElementById(`tab-${tab.tabId}`);
    activate(tab.tabId);
    button?.focus();
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  if (!tabs.length) return null;
  return (
    <div role="tablist" aria-label="打开的文档" className="document-tabs" onKeyDown={navigate}>
      {tabs.map((tab) => {
        const active = tab.tabId === activeTabId;
        return (
          <div key={tab.tabId} className="document-tabs__item" role="presentation">
            <Button
              role="tab"
              id={`tab-${tab.tabId}`}
              className="document-tabs__tab"
              aria-selected={active}
              aria-controls={active ? 'active-document' : undefined}
              aria-label={tab.dirty ? `${tab.title}，未保存` : tab.title}
              title={tab.displayPath ?? tab.title}
              tabIndex={active ? 0 : -1}
              disabled={disabled}
              onClick={() => activate(tab.tabId)}
            >
              {tab.dirty && <span aria-hidden="true">● </span>}
              {tab.title}
            </Button>
            <Button
              className="document-tabs__close"
              disabled={disabled}
              aria-label={`关闭 ${tab.title}`}
              onClick={() => close(tab.tabId)}
            >
              ×
            </Button>
          </div>
        );
      })}
    </div>
  );
}
