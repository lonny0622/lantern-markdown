import { useTranslation } from 'react-i18next';
import { useLayoutEffect, type KeyboardEvent } from 'react';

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
  pendingTabId: string | null;
  disabled: boolean;
  activate(tabId: string): void;
  close(tabId: string): void;
  create(): void;
}

function revealTab(tabId: string) {
  const item = document.getElementById(`tab-${tabId}`)?.parentElement;
  const track = item?.parentElement;
  if (!item || !track) return;
  const left = item.offsetLeft;
  const right = left + item.offsetWidth;
  if (left < track.scrollLeft) track.scrollLeft = left;
  else if (right > track.scrollLeft + track.clientWidth) {
    track.scrollLeft = right - track.clientWidth;
  }
}

export function DocumentTabs({
  tabs,
  activeTabId,
  pendingTabId,
  disabled,
  activate,
  close,
  create,
}: DocumentTabsProps) {
  const { t } = useTranslation();
  const visibleTab = pendingTabId ?? activeTabId;

  useLayoutEffect(() => {
    if (!visibleTab) return;
    const frame = requestAnimationFrame(() => revealTab(visibleTab));
    return () => cancelAnimationFrame(frame);
  }, [visibleTab]);

  function select(tabId: string) {
    const button = document.getElementById(`tab-${tabId}`);
    button?.focus({ preventScroll: true });
    activate(tabId);
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target;
    if (disabled || event.nativeEvent.isComposing || !(target instanceof HTMLElement)) return;
    const index = tabs.findIndex((tab) => `tab-${tab.tabId}` === target.id);
    if (index === -1) return;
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
    // 方向键浏览标签，按 Enter 或空格才打开，避免首次加载时抢走标签栏焦点。
    const button = document.getElementById(`tab-${tab.tabId}`);
    button?.focus({ preventScroll: true });
    revealTab(tab.tabId);
  }

  if (!tabs.length) return null;
  return (
    <div className="tab-strip">
      <div
        role="tablist"
        aria-label={t('workspace.tabs')}
        className="document-tabs"
        onKeyDown={navigate}
      >
        {tabs.map((tab) => {
          const active = tab.tabId === activeTabId;
          const pending = tab.tabId === pendingTabId;
          return (
            <div key={tab.tabId} className="document-tabs__item" role="presentation">
              <Button
                role="tab"
                id={`tab-${tab.tabId}`}
                className="document-tabs__tab"
                aria-selected={active}
                aria-busy={pending || undefined}
                aria-disabled={disabled || undefined}
                aria-controls={active ? 'active-document' : undefined}
                aria-label={tab.dirty ? t('workspace.unsavedTab', { title: tab.title }) : tab.title}
                title={tab.displayPath ?? tab.title}
                tabIndex={active ? 0 : -1}
                onClick={() => {
                  if (!disabled) activate(tab.tabId);
                }}
              >
                <Icon name="file" />
                <span>{tab.title}</span>
                {pending ? (
                  <span className="document-tabs__pending" aria-hidden="true" />
                ) : tab.dirty ? (
                  <span className="document-tabs__dirty" aria-hidden="true" />
                ) : null}
              </Button>
              <IconButton
                className="document-tabs__close"
                disabled={disabled}
                tabIndex={active ? 0 : -1}
                icon="close"
                label={t('common.closeNamed', { name: tab.title })}
                onClick={() => close(tab.tabId)}
              />
            </div>
          );
        })}
      </div>
      <div className="tab-strip__actions" role="group" aria-label={t('workspace.tabActions')}>
        {tabs.length > 1 && (
          <Disclosure icon="chevron-down" label={t('workspace.allTabs')}>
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
                  {tab.dirty ? t('workspace.unsavedSuffix') : ''}
                </Button>
              ))
            }
          </Disclosure>
        )}
        <IconButton
          icon="plus"
          label={t('common.newDocument')}
          disabled={disabled}
          onClick={create}
        />
      </div>
    </div>
  );
}
