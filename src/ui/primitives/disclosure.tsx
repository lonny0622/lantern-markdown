import { useEffect, useRef, useState, type ReactNode } from 'react';

import { Icon, type IconName } from './icon';

interface DisclosureProps {
  icon: IconName;
  label: string;
  children(close: () => void): ReactNode;
}

export function Disclosure({ icon, label, children }: DisclosureProps) {
  const root = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);

  function close() {
    if (root.current) root.current.open = false;
  }

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close();
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  return (
    <details
      ref={root}
      className="disclosure"
      onToggle={(event) => setOpen(event.currentTarget.open)}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return;
        event.preventDefault();
        event.stopPropagation();
        close();
        trigger.current?.focus();
      }}
    >
      <summary
        ref={trigger}
        className="button button--plain icon-button"
        aria-label={label}
        title={label}
      >
        <Icon name={icon} />
      </summary>
      <div className="disclosure__items">{open && children(close)}</div>
    </details>
  );
}
