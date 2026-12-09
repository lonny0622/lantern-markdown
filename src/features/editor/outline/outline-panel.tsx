import { Button } from '../../../ui/primitives';
import type { OutlineEntry } from './entries';

import './outline.css';

interface OutlinePanelProps {
  entries: OutlineEntry[];
  activePosition: number | null;
  loading: boolean;
  current: boolean;
  collapsed: ReadonlySet<string>;
  onToggle(id: string): void;
  onNavigate(position: number): void;
}

export function OutlinePanel({
  entries,
  activePosition,
  loading,
  current,
  collapsed,
  onToggle,
  onNavigate,
}: OutlinePanelProps) {
  function renderEntries(items: OutlineEntry[]) {
    return (
      <ul className="document-outline__list">
        {items.map((entry) => {
          const expanded = !collapsed.has(entry.id);
          return (
            <li key={entry.id}>
              <div className="document-outline__row">
                {entry.children.length > 0 && (
                  <Button
                    className="document-outline__disclosure"
                    aria-label={`${expanded ? '收起' : '展开'} ${entry.title}`}
                    aria-expanded={expanded}
                    onClick={() => onToggle(entry.id)}
                  >
                    <span aria-hidden="true">{expanded ? '▾' : '▸'}</span>
                  </Button>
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
              {expanded && entry.children.length > 0 && renderEntries(entry.children)}
            </li>
          );
        })}
      </ul>
    );
  }

  return entries.length ? (
    <nav className="document-outline" aria-label="文档标题">
      {renderEntries(entries)}
    </nav>
  ) : (
    <p>{loading ? '正在读取标题…' : '当前文档没有标题'}</p>
  );
}
