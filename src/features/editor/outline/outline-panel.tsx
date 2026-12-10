import { useTranslation } from 'react-i18next';
import { NavigationScroll, stickyAncestor } from '../../../ui/navigation';
import { Button, IconButton } from '../../../ui/primitives';
import type { OutlineEntry } from './entries';

import './outline.css';

interface OutlinePanelProps {
  entries: OutlineEntry[];
  activePosition: number | null;
  loading: boolean;
  current: boolean;
  collapsed: ReadonlySet<string>;
  onToggle(id: string): void;
  collapseAll(): void;
  onNavigate(position: number): void;
}

export function OutlinePanel({
  entries,
  activePosition,
  loading,
  current,
  collapsed,
  onToggle,
  collapseAll,
  onNavigate,
}: OutlinePanelProps) {
  const { t } = useTranslation();
  function renderEntries(items: OutlineEntry[], depth = 0) {
    return (
      <ul className="document-outline__list">
        {items.map((entry) => {
          const expanded = !collapsed.has(entry.id);
          return (
            <li key={entry.id}>
              <div
                className="document-outline__row"
                {...stickyAncestor(depth, expanded && entry.children.length > 0)}
              >
                {entry.children.length > 0 && (
                  <IconButton
                    className="document-outline__disclosure"
                    label={t(expanded ? 'editor.collapseHeading' : 'editor.expandHeading', {
                      title: entry.title,
                    })}
                    icon={expanded ? 'chevron-down' : 'chevron-right'}
                    aria-expanded={expanded}
                    onClick={() => onToggle(entry.id)}
                  />
                )}
                <Button
                  className="document-outline__heading"
                  disabled={!current}
                  aria-current={entry.position === activePosition ? 'location' : undefined}
                  onClick={() => onNavigate(entry.position)}
                  title={entry.title}
                >
                  {entry.title}
                </Button>
              </div>
              {expanded && entry.children.length > 0 && renderEntries(entry.children, depth + 1)}
            </li>
          );
        })}
      </ul>
    );
  }

  return entries.length ? (
    <nav className="document-outline" aria-label={t('editor.headings')}>
      {entries.some((entry) => entry.children.length > 0) && (
        <div className="document-outline__actions">
          <IconButton icon="collapse" label={t('editor.collapseHeadings')} onClick={collapseAll} />
        </div>
      )}
      <NavigationScroll edge="left">{renderEntries(entries)}</NavigationScroll>
    </nav>
  ) : (
    <p>{loading ? t('editor.loadingHeadings') : t('editor.noHeadings')}</p>
  );
}
