import type { KeyboardEvent } from 'react';

import { Button, Disclosure, Icon, IconButton } from '../../../ui/primitives';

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
  create(): void;
}

export function DocumentTabs({
  tabs,
  activeTabId,
  disabled,
  activate,
  close,
  create,
}: DocumentTabsProps) {
  function select(tabId: string) {
    const button = document.getElementById(`tab-${tabId}`);
    activate(tabId);
    button?.focus();
    button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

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
    select(tab.tabId);
  }

  if (!tabs.length) return null;
  return (
    <div className="tab-strip">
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
                <Icon name="file" />
                <span>{tab.title}</span>
                {tab.dirty && <span className="document-tabs__dirty" aria-hidden="true" />}
              </Button>
              <IconButton
                className="document-tabs__close"
                disabled={disabled}
                icon="close"
                label={`关闭 ${tab.title}`}
                onClick={() => close(tab.tabId)}
              />
            </div>
          );
        })}
      </div>
      <div className="tab-strip__actions" role="group" aria-label="标签操作">
        {tabs.length > 1 && (
          <Disclosure icon="chevron-down" label="查看所有标签">
            {(dismiss) =>
              tabs.map((tab) => (
                <Button
                  key={tab.tabId}
                  disabled={disabled}
                  aria-current={tab.tabId === activeTabId || undefined}
                  onClick={() => {
                    dismiss();
                    select(tab.tabId);
                  }}
                >
                  {tab.title}
                  {tab.dirty ? ' · 未保存' : ''}
                </Button>
              ))
            }
          </Disclosure>
        )}
        <IconButton icon="plus" label="新建文档" disabled={disabled} onClick={create} />
      </div>
    </div>
  );
}
